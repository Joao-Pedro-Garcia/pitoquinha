// SIMULADO NO FORMATO ENEM — área completa (45 questões), dia 1 (Linguagens + Humanas), dia 2
// (Natureza + Matemática) ou mini-simulado. Tempo de prova (3 min por questão), questões criadas aos
// poucos pela IA enquanto ela já responde, progresso salvo a cada resposta (fechar o app não perde),
// e no fim um relatório: acertos por área/matéria/dificuldade, assuntos para estudar e uma NOTA
// ESTIMADA — deixando claro que não é a nota oficial (o ENEM usa TRI).
import crypto from 'node:crypto';
import { load, save } from '../core/store.js';
import { SUBJECTS, AREAS, subjectsOfArea } from './catalog.js';
import { getProfile } from './profile.js';
import * as quiz from './quiz.js';

const FILE = 'exams';
const db = () => load(FILE, { exams: [] });
const commit = (d) => save(FILE, d);
const LETTERS = ['A', 'B', 'C', 'D', 'E'];
const BATCH = 5;

/** Divisão aproximada das 45 questões de cada área no ENEM. */
function areaPlan(area, n, profile) {
  const lang = profile.language === 'espanhol' ? 'espanhol' : 'ingles';
  const base = {
    natureza: [['biologia', 15], ['quimica', 15], ['fisica', 15]],
    matematica: [['matematica', 45]],
    humanas: [['historia', 15], ['geografia', 15], ['filosofia', 8], ['sociologia', 7]],
    linguagens: [['portugues', 25], ['literatura', 8], [lang, 5], ['artes', 7]],
  }[area];
  // reduz proporcionalmente (mini-simulado), sem deixar matéria com 0 se couber
  const total = base.reduce((s, [, c]) => s + c, 0);
  const out = base.map(([subject, c]) => ({ subject, count: Math.floor((c * n) / total) }));
  let left = n - out.reduce((s, x) => s + x.count, 0);
  for (const x of [...out].sort((a, b) => b.count - a.count)) { if (left <= 0) break; x.count += 1; left--; }
  return out.filter((x) => x.count > 0);
}

export const EXAM_TYPES = {
  natureza: { title: 'Ciências da Natureza (45)', areas: [['natureza', 45]] },
  matematica: { title: 'Matemática (45)', areas: [['matematica', 45]] },
  linguagens: { title: 'Linguagens (45)', areas: [['linguagens', 45]] },
  humanas: { title: 'Ciências Humanas (45)', areas: [['humanas', 45]] },
  dia1: { title: '1º dia ENEM: Linguagens + Humanas (90)', areas: [['linguagens', 45], ['humanas', 45]], note: 'No ENEM real o 1º dia também tem a redação: treine-a na aba Redação.' },
  dia2: { title: '2º dia ENEM: Natureza + Matemática (90)', areas: [['natureza', 45], ['matematica', 45]] },
  mini: { title: 'Mini-simulado (20 questões, todas as áreas)', areas: [['natureza', 5], ['matematica', 5], ['linguagens', 5], ['humanas', 5]] },
};

export const MIN_PER_QUESTION = 3;

function publicExam(e) {
  const d = load('questions', { items: [] });
  const byId = new Map(d.items.map((q) => [q.id, q]));
  const questions = e.questions.map((id) => {
    const q = byId.get(id);
    if (!q) return null;
    const base = { id: q.id, subject: q.subject, subjectName: SUBJECTS[q.subject]?.name, area: SUBJECTS[q.subject]?.area, topic: q.topic, difficulty: q.difficulty, statement: q.statement, options: q.options };
    return e.finishedAt ? { ...base, answer: q.answer, explanation: q.explanation } : base;
  }).filter(Boolean);
  return { ...e, questions, ready: e.questions.length >= e.n, remaining: Math.max(0, e.n - e.questions.length), deadline: new Date(Date.parse(e.startedAt) + e.durationMin * 60000).toISOString() };
}

export function create(type) {
  const t = EXAM_TYPES[type];
  if (!t) throw Object.assign(new Error('Tipo de simulado inválido'), { status: 400 });
  const d = db();
  const open = d.exams.find((e) => !e.finishedAt && !e.abandoned);
  if (open) throw Object.assign(new Error('Você tem um simulado em andamento. Termine ou desista dele antes.'), { status: 409, examId: open.id });
  const profile = getProfile();
  const plan = t.areas.flatMap(([area, n]) => areaPlan(area, n, profile));
  const n = plan.reduce((s, x) => s + x.count, 0);
  const exam = { id: crypto.randomUUID(), type, title: t.title, note: t.note || null, n, plan: plan.map((x) => ({ ...x, made: 0 })), questions: [], answers: {}, flags: [], startedAt: new Date().toISOString(), durationMin: n * MIN_PER_QUESTION, finishedAt: null, result: null, sources: { ia: 0, banco: 0 } };
  d.exams.push(exam);
  if (d.exams.length > 60) d.exams.splice(0, d.exams.length - 60);
  commit(d);
  return exam;
}

const DIFFS = ['facil', 'media', 'media', 'dificil'];
/** Cria o próximo lote de questões (máx. 5) para a próxima matéria que ainda falta. */
export async function generateMore(id) {
  let d = db();
  let e = d.exams.find((x) => x.id === id);
  if (!e) return null;
  if (e.finishedAt || e.questions.length >= e.n) return publicExam(e);
  const slot = e.plan.find((p) => p.made < p.count);
  const n = Math.min(BATCH, slot.count - slot.made);
  const topics = SUBJECTS[slot.subject].topics;
  const topic = topics[(slot.made / BATCH + Math.floor(Math.random() * 3)) % Math.min(topics.length, 8) | 0];
  const r = await quiz.generate({ subject: slot.subject, topic, difficulty: DIFFS[(slot.made / BATCH) % DIFFS.length | 0], n });
  d = db(); e = d.exams.find((x) => x.id === id); // pode ter mudado enquanto a IA pensava
  if (!e || e.finishedAt) return e ? publicExam(e) : null;
  const known = new Set(load('questions', { items: [] }).items.filter((q) => e.questions.includes(q.id)).map((q) => q.statement));
  let added = 0;
  for (const q of r.questions) { if (added >= n || known.has(q.statement)) continue; e.questions.push(q.id); known.add(q.statement); added++; }
  const s = e.plan.find((p) => p.subject === slot.subject && p.made < p.count);
  // sem IA e sem questões novas no banco: conta como feito para não travar (o simulado fica menor)
  if (!added) { e.n -= (s.count - s.made); s.count = s.made; } else s.made += added;
  e.sources[r.source === 'banco' ? 'banco' : 'ia'] += added;
  if (r.warning) e.warning = r.warning;
  e.durationMin = e.n * MIN_PER_QUESTION;
  commit(d);
  return publicExam(e);
}

export function get(id) { const e = db().exams.find((x) => x.id === id); return e ? publicExam(e) : null; }
export function current() { const e = db().exams.find((x) => !x.finishedAt && !x.abandoned); return e ? publicExam(e) : null; }

/** Guarda a resposta (sem corrigir) — fechar o app não perde nada. */
export function saveAnswer(id, qid, choice, { flag } = {}) {
  const d = db();
  const e = d.exams.find((x) => x.id === id);
  if (!e || e.finishedAt) return null;
  if (!e.questions.includes(qid)) throw Object.assign(new Error('Questão não é deste simulado'), { status: 400 });
  if (choice === null || choice === '') delete e.answers[qid];
  else if (LETTERS.includes(String(choice).toUpperCase())) e.answers[qid] = String(choice).toUpperCase();
  else throw Object.assign(new Error('Escolha de A a E'), { status: 400 });
  if (flag === true && !e.flags.includes(qid)) e.flags.push(qid);
  if (flag === false) e.flags = e.flags.filter((x) => x !== qid);
  commit(d);
  return { answered: Object.keys(e.answers).length, flags: e.flags };
}

const WEIGHT = { facil: 1, media: 1.4, dificil: 1.9 };
/**
 * Nota ESTIMADA por área: 300 + 600 × acerto ponderado pela dificuldade (questão difícil vale mais).
 * É só um termômetro da evolução; o ENEM usa TRI (coerência das respostas) e a nota oficial é outra.
 */
export function estimate(items) {
  if (!items.length) return null;
  const tot = items.reduce((s, q) => s + (WEIGHT[q.difficulty] || 1.4), 0);
  const ok = items.reduce((s, q) => s + (q.correct ? WEIGHT[q.difficulty] || 1.4 : 0), 0);
  return Math.round(300 + 600 * (ok / tot));
}

/** Entrega: corrige tudo, atualiza o domínio dos assuntos e o caderno de erros, monta o relatório. */
export function finish(id, { now = new Date() } = {}) {
  const d = db();
  const e = d.exams.find((x) => x.id === id);
  if (!e) return null;
  if (e.finishedAt) return publicExam(e);
  const items = [];
  const qs = load('questions', { items: [] }).items;
  for (const qid of e.questions) {
    const q = qs.find((x) => x.id === qid);
    if (!q) continue;
    const choice = e.answers[qid] || null;
    let correct = false;
    if (choice) { try { correct = quiz.answer(qid, choice, { now }).correct; } catch { /* questão sem gabarito */ } }
    items.push({ qid, subject: q.subject, area: SUBJECTS[q.subject]?.area, topic: q.topic, difficulty: q.difficulty, choice, correct });
  }
  const group = (key) => {
    const m = {};
    for (const it of items) { const k = it[key] || '—'; const g = m[k] || (m[k] = { total: 0, correct: 0, blank: 0 }); g.total++; if (it.correct) g.correct++; if (!it.choice) g.blank++; }
    return m;
  };
  const byArea = group('area');
  for (const a of Object.keys(byArea)) byArea[a].estimate = estimate(items.filter((x) => x.area === a));
  const usedMin = Math.round((now.getTime() - Date.parse(e.startedAt)) / 60000);
  const wrongTopics = {};
  for (const it of items.filter((x) => !x.correct)) { const k = `${it.subject}|${it.topic || 'geral'}`; wrongTopics[k] = (wrongTopics[k] || 0) + 1; }
  e.result = {
    total: items.length, correct: items.filter((x) => x.correct).length, blank: items.filter((x) => !x.choice).length,
    byArea, bySubject: group('subject'), byDifficulty: group('difficulty'),
    usedMin, overtime: usedMin > e.durationMin, minPerQuestion: items.length ? Math.round((usedMin / items.length) * 10) / 10 : null,
    study: Object.entries(wrongTopics).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, n]) => { const [subject, topic] = k.split('|'); return { subject, topic, wrong: n }; }),
    estimateNote: 'Nota estimada só para acompanhar a sua evolução. O ENEM usa a TRI (Teoria de Resposta ao Item) e a nota oficial pode ser bem diferente.',
  };
  e.finishedAt = now.toISOString();
  commit(d);
  return publicExam(e);
}

export function abandon(id) {
  const d = db();
  const e = d.exams.find((x) => x.id === id && !x.finishedAt);
  if (!e) return false;
  e.abandoned = true; e.abandonedAt = new Date().toISOString();
  commit(d);
  return true;
}

export function history() {
  return db().exams.filter((e) => e.finishedAt).map((e) => ({ id: e.id, type: e.type, title: e.title, n: e.n, startedAt: e.startedAt, finishedAt: e.finishedAt, correct: e.result?.correct, total: e.result?.total, byArea: Object.fromEntries(Object.entries(e.result?.byArea || {}).map(([a, g]) => [a, { correct: g.correct, total: g.total, estimate: g.estimate }])) })).reverse();
}

/** Para metas e medalhas. */
export const all = () => db().exams;
export { AREAS, subjectsOfArea };
