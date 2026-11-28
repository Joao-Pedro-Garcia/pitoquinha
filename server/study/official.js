// PROVAS OFICIAIS DO ENEM — a estudante resolve a prova oficial (PDF do site do INEP), marca as
// respostas numa FOLHA DE RESPOSTAS digital e corrige com o GABARITO OFICIAL (digitado ou por foto).
// A Pitoquinha não guarda nem inventa gabaritos: quem traz o gabarito é a estudante, do site oficial.
// Numeração do ENEM (desde 2017): 1º dia 1–45 Linguagens (1–5 língua estrangeira) e 46–90 Humanas;
// 2º dia 91–135 Natureza e 136–180 Matemática.
import crypto from 'node:crypto';
import { load, save } from '../core/store.js';
import { see } from '../brain/vision.js';
import { parseJSON } from './ai.js';

const FILE = 'official';
const db = () => load(FILE, { sheets: [] });
const commit = (d) => save(FILE, d);
export const INEP_URL = 'https://www.gov.br/inep/pt-br/areas-de-atuacao/avaliacao-e-exames-educacionais/enem/provas-e-gabaritos';

export const DAYS = {
  1: { first: 1, last: 90, areas: [['linguagens', 1, 45], ['humanas', 46, 90]] },
  2: { first: 91, last: 180, areas: [['natureza', 91, 135], ['matematica', 136, 180]] },
};
const VALID = /^[A-E]$/;
const ANNULLED = /^(X|\*|ANULADA|N)$/;

/** "1 A 2 B…", "ABCDE…" ou { "91": "C" } → { número: letra }. */
export function parseAnswers(input, day) {
  const { first, last } = DAYS[day];
  const out = {};
  if (input && typeof input === 'object' && !Array.isArray(input)) {
    for (const [k, v] of Object.entries(input)) { const n = Number(k); const l = String(v || '').trim().toUpperCase(); if (n >= first && n <= last && (VALID.test(l) || ANNULLED.test(l))) out[n] = ANNULLED.test(l) ? 'X' : l; }
    return out;
  }
  const s = String(input || '').toUpperCase();
  const pairs = [...s.matchAll(/(\d{1,3})\s*[-:.)=]?\s*([A-E]|X|\*)(?![A-Z])/g)];
  if (pairs.length >= 3) {
    for (const [, n, l] of pairs) { const k = Number(n); if (k >= first && k <= last) out[k] = l === '*' ? 'X' : l; }
    return out;
  }
  const letters = s.replace(/[^A-EX*]/g, '');
  [...letters].slice(0, last - first + 1).forEach((l, i) => { out[first + i] = l === '*' ? 'X' : l; });
  return out;
}

export function create({ year, day, color = '', language = 'ingles' }) {
  const y = Number(year);
  if (!(y >= 2009 && y <= 2100)) throw Object.assign(new Error('Ano inválido'), { status: 400 });
  if (!DAYS[day]) throw Object.assign(new Error('Escolha o 1º ou o 2º dia'), { status: 400 });
  const d = db();
  const sheet = { id: crypto.randomUUID(), year: y, day: Number(day), color: String(color).slice(0, 20), language: language === 'espanhol' ? 'espanhol' : 'ingles', mine: {}, official: {}, createdAt: new Date().toISOString(), result: null };
  d.sheets.push(sheet);
  if (d.sheets.length > 100) d.sheets.splice(0, d.sheets.length - 100);
  commit(d);
  return sheet;
}

export const list = () => db().sheets.slice().reverse().map(({ mine, official, ...s }) => ({ ...s, answered: Object.keys(mine).length, hasKey: Object.keys(official).length > 0 }));
export const get = (id) => db().sheets.find((s) => s.id === id) || null;

export function update(id, { mine, official } = {}) {
  const d = db();
  const s = d.sheets.find((x) => x.id === id);
  if (!s) return null;
  if (mine !== undefined) s.mine = { ...s.mine, ...parseAnswers(mine, s.day) };
  if (official !== undefined) s.official = parseAnswers(official, s.day);
  s.result = Object.keys(s.official).length ? grade(s) : null;
  commit(d);
  return s;
}

export function clearAnswer(id, n) {
  const d = db();
  const s = d.sheets.find((x) => x.id === id);
  if (!s) return null;
  delete s.mine[Number(n)];
  s.result = Object.keys(s.official).length ? grade(s) : null;
  commit(d);
  return s;
}

/** Corrige: anuladas não contam; em branco conta como errada. */
export function grade(s) {
  const areas = DAYS[s.day].areas.map(([area, from, to]) => {
    let total = 0; let correct = 0; let blank = 0; let annulled = 0; const wrong = [];
    for (let n = from; n <= to; n++) {
      const key = s.official[n];
      if (!key) continue;
      if (key === 'X') { annulled++; continue; }
      total++;
      const mine = s.mine[n];
      if (!mine) { blank++; wrong.push(n); } else if (mine === key) correct++; else wrong.push(n);
    }
    return { area, total, correct, blank, annulled, wrong };
  });
  return { areas, total: areas.reduce((x, a) => x + a.total, 0), correct: areas.reduce((x, a) => x + a.correct, 0) };
}

/** Lê o gabarito (ou a folha de respostas dela) numa FOTO. Nunca inventa: o que não der para ler fica de fora. */
export async function readPhoto(images, day) {
  const { first, last } = DAYS[day];
  const out = await see({
    system: 'Você lê gabaritos e folhas de respostas de provas a partir de fotos. Transcreva SOMENTE o que estiver legível; não deduza nem complete números que não aparecem. Questão anulada: use "X".',
    text: `Leia os números das questões (de ${first} a ${last}) e a letra de cada uma. Se houver gabaritos de várias cores de caderno, use apenas a coluna que estiver indicada ou a primeira. Responda SOMENTE com JSON: {"respostas":{"${first}":"A", ...},"ilegiveis":[números]}`,
    images: images.slice(0, 3),
    maxTokens: 3000,
  });
  const data = parseJSON(out.text);
  const answers = parseAnswers(data.respostas || {}, day);
  return { answers, read: Object.keys(answers).length, unreadable: (Array.isArray(data.ilegiveis) ? data.ilegiveis : []).map(Number).filter((n) => n >= first && n <= last) };
}

export function remove(id) { const d = db(); const n = d.sheets.length; d.sheets = d.sheets.filter((s) => s.id !== id); commit(d); return d.sheets.length < n; }
