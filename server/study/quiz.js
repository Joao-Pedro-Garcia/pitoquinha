// QUESTÕES NO ESTILO ENEM — a IA cria questões novas (com texto-base, 5 alternativas e
// explicação), a dificuldade se adapta ao domínio do assunto e os erros vão para o
// CADERNO DE ERROS, que volta para revisão até ela acertar duas vezes seguidas.
import crypto from 'node:crypto';
import { load, save } from '../core/store.js';
import { log } from '../core/logger.js';
import { SUBJECTS, validSubject, subjectsOfArea, AREAS } from './catalog.js';
import { BANK } from './bank.js';
import { askJSON } from './ai.js';
import * as learner from './learner.js';
import { getProfile, courseName, mainTargetName } from './profile.js';

const FILE = 'questions';
const db = () => load(FILE, { items: [], errors: [] });
const commit = (d) => save(FILE, d);
const LETTERS = ['A', 'B', 'C', 'D', 'E'];
export const DIFFICULTIES = { facil: 'fácil', media: 'média', dificil: 'difícil' };

/** Dificuldade automática pelo domínio atual do assunto. */
export function autoDifficulty(subject, topic) {
  const t = learner.topicMastery().find((x) => x.subject === subject && (!topic || x.topic === topic));
  if (!t || t.mastery == null) return 'media';
  return t.mastery < 45 ? 'facil' : t.mastery < 75 ? 'media' : 'dificil';
}

/** Assunto a treinar quando ela não escolheu: o mais fraco já visto, ou o que mais cai e ela ainda não treinou. */
export function pickTopic(subject) {
  const s = SUBJECTS[subject];
  if (!s) return null;
  const seen = learner.topicMastery().filter((t) => t.subject === subject);
  const weak = seen.filter((t) => t.seen >= 2 && t.mastery < 60).sort((a, b) => a.mastery - b.mastery)[0];
  if (weak) return weak.topic;
  const unseen = s.topics.find((t) => !seen.some((x) => x.topic === t));
  return unseen || s.topics[Math.floor(Math.random() * Math.min(5, s.topics.length))];
}

/** Embaralha as alternativas (a IA tende a pôr a certa sempre na mesma letra). */
export function shuffleOptions(q, rand = Math.random) {
  const idx = LETTERS.indexOf(q.answer);
  const order = [0, 1, 2, 3, 4];
  for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  const options = order.map((o) => q.options[o]);
  const answer = LETTERS[order.indexOf(idx)];
  // Explicação que cita letras ("a alternativa C…") ficaria errada após embaralhar: troca pelas novas letras.
  const remap = Object.fromEntries(order.map((o, i) => [LETTERS[o], LETTERS[i]]));
  const explanation = String(q.explanation || '').replace(/\b(alternativa|letra|opção)\s+([A-E])\b/gi, (m, w, l) => `${w} ${remap[l.toUpperCase()]}`);
  return { ...q, options, answer, explanation };
}

/** Valida uma questão vinda da IA. Devolve null se estiver incompleta. */
export function validQuestion(q) {
  if (!q || typeof q !== 'object') return null;
  const options = Array.isArray(q.options) ? q.options.map((o) => String(o ?? '').replace(/^\s*\(?[A-Ea-e][).:-]\s+/, '').trim()).filter(Boolean) : [];
  const answer = String(q.answer || '').trim().toUpperCase().replace(/[^A-E]/g, '').slice(0, 1);
  const statement = String(q.statement || '').trim();
  if (statement.length < 20 || options.length !== 5 || !answer || new Set(options.map((o) => o.toLowerCase())).size !== 5) return null;
  return { statement: statement.slice(0, 3000), options: options.map((o) => o.slice(0, 600)), answer, explanation: String(q.explanation || '').trim().slice(0, 2500), topic: String(q.topic || '').trim().slice(0, 80) };
}

function store(questions, meta) {
  const d = db();
  const now = new Date().toISOString();
  const out = questions.map((q) => ({ id: crypto.randomUUID(), ...meta, ...q, topic: q.topic || meta.topic || null, createdAt: now }));
  d.items.push(...out);
  if (d.items.length > 3000) d.items.splice(0, d.items.length - 3000);
  commit(d);
  return out;
}

const publicQ = (q) => ({ id: q.id, subject: q.subject, subjectName: SUBJECTS[q.subject]?.name, topic: q.topic, difficulty: q.difficulty, statement: q.statement, options: q.options, source: q.source, verified: q.verified ?? null });

/** Questões do banco próprio (sem IA), sem repetir as já respondidas por último quando possível. */
function fromBank({ subject, area, n }) {
  let pool = BANK.filter((q) => (subject ? q.subject === subject : area ? SUBJECTS[q.subject]?.area === area : true));
  if (!pool.length) pool = BANK;
  const d = db();
  const answered = new Set(d.items.filter((x) => x.source === 'banco' && x.answeredAt).map((x) => x.statement));
  pool = [...pool].sort(() => Math.random() - 0.5).sort((a, b) => Number(answered.has(a.statement)) - Number(answered.has(b.statement)));
  return store(pool.slice(0, n).map((q) => shuffleOptions(q)), { source: 'banco' }).map((q) => ({ ...q }));
}

const SYSTEM = (p) => [
  'Você é uma professora experiente que elabora questões INÉDITAS no estilo do ENEM para uma estudante que quer passar em',
  `${courseName(p)} numa universidade pública (prova principal: ${mainTargetName(p)}).`,
  'Padrão ENEM: texto-base contextualizado (situação do cotidiano, notícia, experimento, gráfico descrito em palavras, trecho literário),',
  'comando claro e 5 alternativas plausíveis, só UMA correta. Distratores devem refletir erros comuns de raciocínio.',
  'NÃO copie questões reais nem diga que é de um ano específico do ENEM. Conteúdo correto e revisado: confira as contas antes de responder.',
  'A explicação deve mostrar o raciocínio passo a passo e por que as principais alternativas erradas estão erradas.',
  'Formato: {"questions":[{"statement":"texto-base + comando","options":["...","...","...","...","..."],"answer":"A".."E","explanation":"...","topic":"assunto curto"}]}',
  'As alternativas vão SEM a letra na frente.',
].join(' ');

/**
 * Gera n questões. Sem IA (ou se ela falhar), usa o banco próprio e avisa.
 * opts: { subject, area, topic, difficulty ('auto'|'facil'|'media'|'dificil'), n }
 */
export async function generate({ subject = null, area = null, topic = null, difficulty = 'auto', n = 5 } = {}) {
  n = Math.max(1, Math.min(10, Number(n) || 5));
  const p = getProfile();
  if (subject && !validSubject(subject)) subject = null;
  if (area && !AREAS[area]) area = null;
  if (!subject && area) { const ss = subjectsOfArea(area, p); subject = ss[Math.floor(Math.random() * ss.length)] || null; }
  if (!subject) subject = 'biologia';
  if (subject === 'redacao') throw Object.assign(new Error('Redação se treina na aba Redação (com correção pelas 5 competências).'), { status: 400 });
  const tp = topic ? String(topic).slice(0, 80) : pickTopic(subject);
  const diff = DIFFICULTIES[difficulty] ? difficulty : autoDifficulty(subject, tp);
  // pede uma ou duas a mais: as que não passarem na conferência são descartadas
  const spare = process.env.PITOQUINHA_VERIFY_QUESTIONS === '0' ? 0 : Math.min(10 - n, Math.max(1, Math.ceil(n / 4)));
  try {
    const { data, via } = await askJSON({
      system: SYSTEM(p),
      user: `Crie ${n + spare} questão(ões) de ${SUBJECTS[subject].name}, assunto: ${tp}. Dificuldade: ${DIFFICULTIES[diff]}${p.level === 'iniciante' ? ' (a estudante está começando: linguagem acessível)' : ''}. Varie os contextos.`,
      maxTokens: 900 * (n + spare) + 600,
      strong: ['matematica', 'fisica', 'quimica'].includes(subject),
    });
    let qs = (Array.isArray(data?.questions) ? data.questions : []).map(validQuestion).filter(Boolean).slice(0, n + spare).map((q) => shuffleOptions(q));
    if (!qs.length) throw new Error('a IA não criou questões válidas');
    // Conferência: outro "professor" resolve sem ver o gabarito; gabarito duvidoso → questão descartada.
    const check = await verifyQuestions(qs, subject);
    if (check.checked) {
      const kept = qs.filter((q, i) => check.ok[i]);
      if (kept.length) qs = kept; // se TODAS discordarem, algo deu errado na conferência: fica com as originais
    }
    qs = qs.slice(0, n);
    const saved = store(qs.map((q, i) => ({ ...q, verified: check.checked ? true : null, _i: i })).map(({ _i, ...q }) => q), { subject, topic: tp, difficulty: diff, source: via === 'local' ? 'ia-local' : 'ia' });
    return { questions: saved.map(publicQ), subject, topic: tp, difficulty: diff, source: 'ia', verified: check.checked ? { kept: qs.length, dropped: check.dropped } : null };
  } catch (err) {
    log.warn('estudo', `Gerar questões falhou: ${err.message}`);
    const bank = fromBank({ subject, area, n });
    return { questions: bank.map(publicQ), subject, topic: tp, difficulty: diff, source: 'banco', warning: `Não consegui criar questões novas agora (${err.message}). Separei questões do banco próprio da Pitoquinha.` };
  }
}

/**
 * CONFERÊNCIA DAS QUESTÕES: pede para a IA (modelo de raciocínio em exatas) resolver cada questão
 * SEM o gabarito. Fica só a questão em que a resposta dela bate com o gabarito. Se a conferência
 * falhar (sem internet, limite), as questões seguem sem a marca de conferidas.
 */
export async function verifyQuestions(qs, subject) {
  if (process.env.PITOQUINHA_VERIFY_QUESTIONS === '0' || !qs.length) return { checked: false, ok: qs.map(() => true), dropped: 0 };
  try {
    const { data } = await askJSON({
      system: 'Você é uma professora revisora de questões do ENEM. Resolva cada questão com cuidado (faça as contas), escolhendo UMA alternativa. Não explique.',
      user: `Resolva as questões abaixo. Formato: {"respostas":[{"i":0,"letra":"A"}, ...]}\n\n${qs.map((q, i) => `Questão ${i}:\n${q.statement}\n${q.options.map((o, k) => `${LETTERS[k]}) ${o}`).join('\n')}`).join('\n\n')}`,
      maxTokens: 400 + 120 * qs.length,
      strong: ['matematica', 'fisica', 'quimica'].includes(subject),
      timeoutMs: 60000,
    });
    const got = new Map((Array.isArray(data?.respostas) ? data.respostas : []).map((r) => [Number(r.i), String(r.letra || '').trim().toUpperCase().slice(0, 1)]));
    if (!got.size) return { checked: false, ok: qs.map(() => true), dropped: 0 };
    const ok = qs.map((q, i) => got.get(i) === q.answer);
    const dropped = ok.filter((x) => !x).length;
    if (dropped) log.info('estudo', `Conferência: ${dropped} de ${qs.length} questão(ões) descartada(s) por gabarito duvidoso`);
    return { checked: true, ok, dropped };
  } catch (err) {
    log.warn('estudo', `Conferência das questões não rodou: ${err.message}`);
    return { checked: false, ok: qs.map(() => true), dropped: 0 };
  }
}

/** Responde uma questão: corrige, atualiza o domínio do assunto e o caderno de erros. */
export function answer(id, choice, { now = new Date(), countForMastery = true } = {}) {
  const d = db();
  const q = d.items.find((x) => x.id === id);
  if (!q) return null;
  const c = String(choice || '').toUpperCase();
  if (!LETTERS.includes(c)) throw Object.assign(new Error('Escolha uma alternativa de A a E'), { status: 400 });
  const correct = c === q.answer;
  const first = !q.answeredAt;
  q.answeredAt = now.toISOString(); q.choice = c; q.correct = correct;
  // Caderno de erros: errou → entra; acertou 2 vezes seguidas uma questão do caderno → sai.
  let err = d.errors.find((e) => e.qid === id);
  if (!correct) {
    if (!err) { err = { qid: id, subject: q.subject, topic: q.topic, addedAt: now.toISOString(), streak: 0, attempts: 0 }; d.errors.push(err); }
    err.streak = 0; err.attempts += 1; err.lastAt = now.toISOString();
  } else if (err) {
    err.streak += 1; err.attempts += 1; err.lastAt = now.toISOString();
    if (err.streak >= 2) d.errors = d.errors.filter((e) => e !== err);
  }
  commit(d);
  // Só a primeira resposta conta para o domínio (refazer do caderno não "infla" a nota).
  const mastery = countForMastery && first ? learner.recordAnswer(q.subject, q.topic, correct, { now }) : null;
  return { correct, answer: q.answer, explanation: q.explanation, mastery: mastery?.mastery ?? null, inErrors: d.errors.some((e) => e.qid === id) };
}

export function errorNotebook() {
  const d = db();
  return d.errors.map((e) => { const q = d.items.find((x) => x.id === e.qid); return q ? { ...e, question: publicQ(q) } : null; }).filter(Boolean).reverse();
}

export const getQuestion = (id) => { const q = db().items.find((x) => x.id === id); return q ? publicQ(q) : null; };

/** Guarda no caderno uma questão que ela mandou por foto e errou (sem alternativas estruturadas). */
export function addPhotoError({ subject, topic, summary }) {
  const d = db();
  const q = { id: crypto.randomUUID(), subject: validSubject(subject) ? subject : 'biologia', topic: topic || null, difficulty: 'media', statement: String(summary || 'Questão enviada por foto').slice(0, 3000), options: [], answer: null, explanation: '', source: 'foto', createdAt: new Date().toISOString() };
  d.items.push(q);
  d.errors.push({ qid: q.id, subject: q.subject, topic: q.topic, addedAt: q.createdAt, streak: 0, attempts: 0, photo: true });
  commit(d);
  return q;
}

export function removeError(qid) {
  const d = db();
  const before = d.errors.length;
  d.errors = d.errors.filter((e) => e.qid !== qid);
  commit(d);
  return d.errors.length < before;
}
