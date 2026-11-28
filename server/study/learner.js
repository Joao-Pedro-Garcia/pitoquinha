// MOTOR ADAPTATIVO — aprende com a estudante:
//   • qual dos 10 métodos funciona melhor PARA ELA (nota que ela dá à sessão + acertos no
//     teste rápido do fim), com uma fase de descoberta em que todos são testados;
//   • o domínio de cada assunto (acertos recentes pesam mais), para o plano focar nos fracos;
//   • minutos por dia e sequência de dias estudando (🔥).
import crypto from 'node:crypto';
import { load, save } from '../core/store.js';
import { localDate } from '../core/time.js';
import { METHODS, methodIds, validMethod, priorsFromQuiz } from './methods.js';
import { SUBJECTS, AREAS, validSubject } from './catalog.js';

const FILE = 'learner';
const EMPTY = { priors: {}, quizAnswers: [], methods: {}, topics: {}, sessions: [], days: {} };
const db = () => load(FILE, EMPTY);
const commit = (d) => save(FILE, d);
const today = (now = new Date()) => localDate(now);

// ---------------------------------------------------------------- métodos
const K = 2; // "peso" do palpite inicial (questionário) frente aos resultados reais
export const DISCOVERY_SESSIONS = 20; // até aqui, todo método ainda não testado tem prioridade

export function setStyleQuiz(answers) {
  const d = db();
  d.quizAnswers = (Array.isArray(answers) ? answers : []).map((x) => Number(x)).slice(0, 20);
  d.priors = priorsFromQuiz(d.quizAnswers);
  commit(d);
  return d.priors;
}

function methodStats(d, id) {
  const m = d.methods[id] || { n: 0, ratingSum: 0, accSum: 0, accN: 0, minutes: 0, last: null };
  const prior = Number(d.priors[id] ?? 0.5);
  const priorMean = 0.45 + 0.25 * prior; // 0.45..0.70
  const avgRating = m.n ? m.ratingSum / m.n : null; // 1..5
  const acc = m.accN ? m.accSum / m.accN : null; // 0..1
  const ratingNorm = avgRating == null ? null : (avgRating - 1) / 4;
  const observed = m.n ? (acc == null ? ratingNorm : 0.5 * ratingNorm + 0.5 * acc) : null;
  const mean = m.n ? (priorMean * K + observed * m.n) / (K + m.n) : priorMean;
  return { id, n: m.n, minutes: Math.round(m.minutes), last: m.last, prior, avgRating: avgRating == null ? null : Math.round(avgRating * 10) / 10, accuracy: acc == null ? null : Math.round(acc * 100), score: Math.round(mean * 100) };
}

/** Ranking dos métodos para ela, com o nível de confiança e se ainda está em descoberta. */
export function methodRanking() {
  const d = db();
  const list = methodIds().map((id) => methodStats(d, id));
  const total = list.reduce((s, m) => s + m.n, 0);
  for (const m of list) m.confidence = m.n >= 4 ? 'alta' : m.n >= 2 ? 'média' : m.n === 1 ? 'baixa' : 'não testado';
  list.sort((a, b) => b.score - a.score || b.prior - a.prior);
  const untested = list.filter((m) => m.n === 0).length;
  return { methods: list, totalSessions: total, discovery: untested > 0 && total < DISCOVERY_SESSIONS, untested, quizDone: d.quizAnswers.length > 0 };
}

/**
 * Próximos métodos a usar (n escolhas). Descoberta: primeiro os não testados (pelo palpite do
 * questionário). Depois: o melhor na maioria das vezes, com um pouco de exploração (UCB),
 * para não ficar presa num método se outro começar a render mais.
 */
export function recommendMethods(n = 1, { exclude = [] } = {}) {
  const r = methodRanking();
  const pool = r.methods.filter((m) => !exclude.includes(m.id));
  const out = [];
  if (r.discovery) {
    for (const m of pool.filter((x) => x.n === 0).sort((a, b) => b.prior - a.prior)) { if (out.length < n) out.push(m.id); }
  }
  const N = r.totalSessions + 1;
  const ucb = pool.map((m) => ({ id: m.id, v: m.score / 100 + 0.35 * Math.sqrt(Math.log(N + 1) / (m.n + 1)) })).sort((a, b) => b.v - a.v);
  let i = 0;
  while (out.length < n && ucb.length) { const id = ucb[i % ucb.length].id; out.push(id); i++; if (i > 50) break; }
  return out;
}

export const bestMethod = () => methodRanking().methods[0]?.id || 'questions';

// ---------------------------------------------------------------- domínio por assunto
const tkey = (subject, topic) => `${subject}|${String(topic || 'geral').slice(0, 80)}`;

export function recordAnswer(subject, topic, correct, { now = new Date(), save: doSave = true, d = db() } = {}) {
  if (!validSubject(subject)) return null;
  const k = tkey(subject, topic);
  const t = d.topics[k] || { seen: 0, correct: 0, ewma: null, last: null };
  t.seen += 1; if (correct) t.correct += 1;
  t.ewma = t.ewma == null ? (correct ? 0.75 : 0.25) : t.ewma * 0.65 + (correct ? 1 : 0) * 0.35;
  t.last = now.toISOString();
  d.topics[k] = t;
  const day = d.days[today(now)] || { min: 0, q: 0, ok: 0 };
  day.q += 1; if (correct) day.ok += 1;
  // por matéria (metas e relatório da semana): { biologia: [feitas, certas] }
  day.s = day.s || {};
  const ss = day.s[subject] || [0, 0]; ss[0] += 1; if (correct) ss[1] += 1; day.s[subject] = ss;
  d.days[today(now)] = day;
  if (doSave) commit(d);
  return { ...t, mastery: masteryOf(t) };
}

const masteryOf = (t) => (t && t.seen ? Math.round((t.ewma * 0.7 + ((t.correct + 1) / (t.seen + 2)) * 0.3) * 100) : null);

/** Domínio (0–100) de cada assunto já praticado. */
export function topicMastery() {
  const d = db();
  return Object.entries(d.topics).map(([k, t]) => { const [subject, topic] = k.split('|'); return { subject, topic, seen: t.seen, correct: t.correct, mastery: masteryOf(t), last: t.last }; });
}

/** Resumo por matéria e por área (média ponderada pelo número de questões). */
export function masterySummary() {
  const topics = topicMastery();
  const bySubject = {};
  for (const t of topics) {
    const s = bySubject[t.subject] || (bySubject[t.subject] = { subject: t.subject, name: SUBJECTS[t.subject]?.name || t.subject, area: SUBJECTS[t.subject]?.area, seen: 0, correct: 0, w: 0, sum: 0 });
    s.seen += t.seen; s.correct += t.correct; s.w += t.seen; s.sum += t.mastery * t.seen;
  }
  const subjects = Object.values(bySubject).map((s) => ({ subject: s.subject, name: s.name, area: s.area, seen: s.seen, correct: s.correct, mastery: Math.round(s.sum / s.w) }));
  const areas = Object.keys(AREAS).map((a) => {
    const ss = subjects.filter((s) => s.area === a);
    const w = ss.reduce((x, s) => x + s.seen, 0);
    return { area: a, name: AREAS[a].name, seen: w, mastery: w ? Math.round(ss.reduce((x, s) => x + s.mastery * s.seen, 0) / w) : null };
  });
  const weak = topics.filter((t) => t.seen >= 2).sort((a, b) => a.mastery - b.mastery).slice(0, 8);
  return { subjects, areas, weak };
}

// ---------------------------------------------------------------- sessões
/**
 * Registra uma sessão de estudo terminada. rating 1–5 (como ela se sentiu/quanto aprendeu),
 * quiz = { correct, total } do teste rápido do fim (opcional).
 */
export function recordSession({ method, subject = null, topic = null, minutes = 0, rating = null, quiz = null, now = new Date() } = {}) {
  if (!validMethod(method)) throw Object.assign(new Error('Método inválido'), { status: 400 });
  const d = db();
  const min = Math.max(0, Math.min(600, Number(minutes) || 0));
  const r = rating == null ? null : Math.max(1, Math.min(5, Math.round(Number(rating))));
  const q = quiz && Number(quiz.total) > 0 ? { correct: Math.max(0, Math.min(Number(quiz.total), Number(quiz.correct) || 0)), total: Math.min(50, Number(quiz.total)) } : null;
  const m = d.methods[method] || { n: 0, ratingSum: 0, accSum: 0, accN: 0, minutes: 0, last: null };
  // Sessão sem nota e sem teste não ensina nada sobre o método: só soma os minutos.
  if (r != null || q) {
    m.n += 1;
    m.ratingSum += r ?? 3;
    if (q) { m.accSum += q.correct / q.total; m.accN += 1; }
  }
  m.minutes += min; m.last = now.toISOString();
  d.methods[method] = m;
  const session = { id: crypto.randomUUID(), method, subject: validSubject(subject) ? subject : null, topic: topic ? String(topic).slice(0, 80) : null, minutes: min, rating: r, quiz: q, at: now.toISOString() };
  d.sessions.push(session);
  if (d.sessions.length > 500) d.sessions.splice(0, d.sessions.length - 500);
  const day = d.days[today(now)] || { min: 0, q: 0, ok: 0 };
  day.min += min;
  day.ss = (day.ss || 0) + 1; // sessões terminadas no dia
  d.days[today(now)] = day;
  commit(d);
  return { session, method: methodStats(d, method) };
}

export const recentSessions = (n = 20) => db().sessions.slice(-n).reverse();

/** Minutos de hoje, da semana, sequência de dias (🔥) e totais. */
export function streakInfo(now = new Date()) {
  const d = db();
  const active = (k) => { const x = d.days[k]; return !!x && (x.min >= 10 || x.q >= 5); };
  let streak = 0;
  const dayMs = 86400000;
  // Hoje ainda não estudou: a sequência não quebra até o fim do dia.
  let cursor = active(today(now)) ? now : new Date(now.getTime() - dayMs);
  while (active(today(cursor)) && streak < 3650) { streak++; cursor = new Date(cursor.getTime() - dayMs); }
  const week = [];
  for (let i = 6; i >= 0; i--) { const k = today(new Date(now.getTime() - i * dayMs)); week.push({ date: k, min: Math.round(d.days[k]?.min || 0), q: d.days[k]?.q || 0 }); }
  const t = d.days[today(now)] || { min: 0, q: 0, ok: 0 };
  const totalQ = Object.values(d.days).reduce((s, x) => s + (x.q || 0), 0);
  const totalOk = Object.values(d.days).reduce((s, x) => s + (x.ok || 0), 0);
  return { streak, today: { min: Math.round(t.min), q: t.q, ok: t.ok }, week, totalMinutes: Math.round(Object.values(d.days).reduce((s, x) => s + (x.min || 0), 0)), totalQuestions: totalQ, accuracy: totalQ ? Math.round((totalOk / totalQ) * 100) : null };
}

/** Frase curta para a IA saber como ela está (vai no contexto da conversa). */
export function contextForAI() {
  const r = methodRanking();
  const s = masterySummary();
  const best = r.methods.filter((m) => m.n > 0).slice(0, 2).map((m) => `${METHODS[m.id].name} (${m.score}/100)`);
  const weak = s.weak.slice(0, 4).map((t) => `${SUBJECTS[t.subject]?.name}: ${t.topic} (${t.mastery}%)`);
  return [
    best.length ? `Métodos que mais funcionam para ela até agora: ${best.join(', ')}.` : 'Ainda descobrindo qual método funciona melhor para ela.',
    weak.length ? `Assuntos mais fracos: ${weak.join('; ')}.` : '',
  ].filter(Boolean).join(' ');
}

/** Conta uma revisão de flashcard no dia (metas e relatório). */
export function recordReview({ now = new Date() } = {}) {
  const d = db();
  const day = d.days[today(now)] || { min: 0, q: 0, ok: 0 };
  day.fc = (day.fc || 0) + 1;
  d.days[today(now)] = day;
  commit(d);
}

/** Dias (AAAA-MM-DD → contadores) entre duas datas locais, inclusive. */
export function daysBetweenDates(from, to) {
  const d = db();
  return Object.entries(d.days).filter(([k]) => k >= from && k <= to).map(([date, x]) => ({ date, ...x }));
}

/** Tudo do aprendizado (para conquistas e relatório). */
export const raw = () => db();

/** Só para testes. */
export function _reset() { commit(structuredClone(EMPTY)); }
