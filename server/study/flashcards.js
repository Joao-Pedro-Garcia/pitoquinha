// FLASHCARDS com REPETIÇÃO ESPAÇADA (algoritmo SM-2, o mesmo princípio do Anki).
// Cada resposta ajusta quando o cartão volta: errou → volta amanhã; acertou fácil → demora mais.
import crypto from 'node:crypto';
import { load, save } from '../core/store.js';
import { validSubject } from './catalog.js';
import { recordReview } from './learner.js';

const FILE = 'flashcards';
const db = () => load(FILE, { cards: [] });
const commit = (d) => save(FILE, d);
const DAY = 86400000;
const clean = (s, max) => String(s ?? '').replace(/\s+\n/g, '\n').trim().slice(0, max);

export function list({ subject = null, dueOnly = false, now = new Date() } = {}) {
  let cards = db().cards;
  if (subject) cards = cards.filter((c) => c.subject === subject);
  if (dueOnly) cards = cards.filter((c) => Date.parse(c.due) <= now.getTime());
  return cards;
}

export function add({ front, back, subject = null, topic = null, source = 'manual' }, { now = new Date() } = {}) {
  const f = clean(front, 400); const b = clean(back, 1200);
  if (!f || !b) throw Object.assign(new Error('O cartão precisa de frente e verso'), { status: 400 });
  const d = db();
  if (d.cards.some((c) => c.front.toLowerCase() === f.toLowerCase())) throw Object.assign(new Error('Já existe um cartão com essa pergunta'), { status: 409 });
  const card = { id: crypto.randomUUID(), front: f, back: b, subject: validSubject(subject) ? subject : null, topic: topic ? clean(topic, 80) : null, source, ef: 2.5, interval: 0, reps: 0, lapses: 0, due: now.toISOString(), createdAt: now.toISOString(), lastGrade: null };
  d.cards.push(card);
  if (d.cards.length > 5000) d.cards.splice(0, d.cards.length - 5000);
  commit(d);
  return card;
}

/** Vários de uma vez (gerados pela IA): ignora repetidos. */
export function addMany(items = [], meta = {}) {
  const out = [];
  for (const it of items.slice(0, 30)) { try { out.push(add({ ...meta, ...it })); } catch { /* repetido ou vazio */ } }
  return out;
}

/** Botões da tela → nota SM-2 (0–5). */
export const GRADES = { errei: 1, dificil: 3, bom: 4, facil: 5 };

/** Aplica o SM-2 e devolve o cartão atualizado (puro: não grava). */
export function schedule(card, grade, now = new Date()) {
  const q = Math.max(0, Math.min(5, Number(grade)));
  const c = { ...card };
  if (q < 3) { c.reps = 0; c.interval = 1; c.lapses += 1; }
  else {
    c.reps += 1;
    c.interval = c.reps === 1 ? 1 : c.reps === 2 ? (q === 5 ? 4 : 3) : Math.round(c.interval * c.ef * (q === 3 ? 0.8 : 1));
  }
  c.ef = Math.max(1.3, c.ef + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02)));
  c.ef = Math.round(c.ef * 100) / 100;
  c.interval = Math.min(c.interval, 365);
  c.due = new Date(now.getTime() + c.interval * DAY).toISOString();
  c.lastGrade = q;
  return c;
}

export function review(id, gradeName, { now = new Date() } = {}) {
  const grade = typeof gradeName === 'number' ? gradeName : GRADES[gradeName];
  if (grade == null) throw Object.assign(new Error('Resposta inválida'), { status: 400 });
  const d = db();
  const i = d.cards.findIndex((c) => c.id === id);
  if (i < 0) return null;
  d.cards[i] = schedule(d.cards[i], grade, now);
  commit(d);
  recordReview({ now });
  return d.cards[i];
}

export function update(id, patch = {}) {
  const d = db();
  const c = d.cards.find((x) => x.id === id);
  if (!c) return null;
  if (patch.front != null && clean(patch.front, 400)) c.front = clean(patch.front, 400);
  if (patch.back != null && clean(patch.back, 1200)) c.back = clean(patch.back, 1200);
  commit(d);
  return c;
}

export function remove(id) {
  const d = db();
  const i = d.cards.findIndex((c) => c.id === id);
  if (i < 0) return null;
  const [c] = d.cards.splice(i, 1);
  commit(d);
  return c;
}

export function stats(now = new Date()) {
  const cards = db().cards;
  const due = cards.filter((c) => Date.parse(c.due) <= now.getTime()).length;
  const mature = cards.filter((c) => c.interval >= 21).length;
  return { total: cards.length, due, mature, learning: cards.length - mature };
}

// ---------------------------------------------------------------- criados pela IA
import { askJSON } from './ai.js';
import { SUBJECTS, guessSubject } from './catalog.js';
import { normalize } from '../core/text.js';

/**
 * A IA cria cartões curtos (pergunta objetiva → resposta curta) sobre um assunto ou a partir
 * de um texto (explicação, resumo, transcrição de foto). Guarda e devolve os cartões novos.
 */
export async function generate({ subject = null, topic = '', text = '', n = 8 } = {}) {
  n = Math.max(3, Math.min(20, Number(n) || 8));
  const subj = validSubject(subject) ? subject : guessSubject(normalize(`${topic} ${text}`));
  const about = text ? `a partir deste conteúdo:\n"""${String(text).slice(0, 5000)}"""` : `sobre: ${SUBJECTS[subj]?.name || ''} — ${topic || 'assuntos que mais caem no ENEM'}`;
  const { data } = await askJSON({
    system: 'Você cria flashcards excelentes para o ENEM: frente com UMA pergunta objetiva (não "explique tudo sobre"), verso com resposta curta e correta (até 2 frases, pode ter um exemplo). Sem cartões repetidos. Conteúdo revisado e correto.',
    user: `Crie ${n} flashcards ${about}\nFormato: {"cards":[{"front":"...","back":"..."}],"topic":"assunto curto"}`,
    maxTokens: 160 * n + 400,
  });
  const items = (Array.isArray(data?.cards) ? data.cards : []).filter((c) => c && c.front && c.back);
  if (!items.length) throw Object.assign(new Error('a IA não criou cartões válidos (tente de novo)'), { status: 502 });
  return addMany(items, { subject: subj, topic: topic || data.topic || null, source: 'ia' });
}
