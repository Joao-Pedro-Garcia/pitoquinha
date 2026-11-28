// PLANO DE ESTUDOS SEMANAL — monta a semana com base em:
//   • horas por dia e dias de estudo da estudante;
//   • ênfase da trilha (Medicina: Natureza e Redação pesam mais) e incidência no ENEM;
//   • domínio de cada assunto (os fracos aparecem mais);
//   • o método recomendado pelo motor adaptativo para cada bloco (fase de descoberta: testa todos).
// Toda semana há revisão espaçada diária, redação e (com tempo) um simulado.
import crypto from 'node:crypto';
import { load, save } from '../core/store.js';
import { localDate } from '../core/time.js';
import { SUBJECTS, subjectsOfArea, trackOf, AREAS } from './catalog.js';
import { getProfile } from './profile.js';
import * as learner from './learner.js';
import { METHODS } from './methods.js';

const FILE = 'plan';
export const WEEKDAYS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
// Quanto cada matéria costuma pesar dentro da sua área no ENEM (aproximado).
const INCIDENCE = { biologia: 1.3, quimica: 1.2, fisica: 1.1, matematica: 1, portugues: 1.3, literatura: 0.6, ingles: 0.45, espanhol: 0.45, artes: 0.3, historia: 1.1, geografia: 1.1, filosofia: 0.6, sociologia: 0.6 };
const REGULAR_METHODS_EXCLUDE = ['simulado', 'spaced'];

/** Segunda-feira da semana (data local AAAA-MM-DD). */
export function weekStart(now = new Date()) {
  const d = new Date(`${localDate(now)}T12:00:00Z`);
  const wd = d.getUTCDay();
  d.setUTCDate(d.getUTCDate() - ((wd + 6) % 7));
  return d.toISOString().slice(0, 10);
}

/** Peso de cada matéria (sem a redação, que tem blocos próprios). */
export function subjectWeights(profile = getProfile(), summary = learner.masterySummary()) {
  const track = trackOf(profile.track);
  const out = {};
  for (const area of Object.keys(AREAS)) {
    if (area === 'redacao') continue;
    const subs = subjectsOfArea(area, profile).filter((id) => id !== 'artes'); // Artes cai pouco: entra só nas questões
    const incSum = subs.reduce((s, id) => s + (INCIDENCE[id] || 0.5), 0);
    for (const id of subs) {
      const m = summary.subjects.find((x) => x.subject === id)?.mastery;
      const weakness = m == null ? 1.15 : Math.min(1.6, Math.max(0.7, 1 + (60 - m) / 100));
      out[id] = (track.emphasis[area] || 1) * ((INCIDENCE[id] || 0.5) / incSum) * weakness;
    }
  }
  return out;
}

function topicFor(subject, counter, summary) {
  const s = SUBJECTS[subject];
  const seen = learner.topicMastery().filter((t) => t.subject === subject);
  const weak = seen.filter((t) => t.seen >= 2 && t.mastery < 60).sort((a, b) => a.mastery - b.mastery).map((t) => t.topic);
  const unseen = s.topics.filter((t) => !seen.some((x) => x.topic === t));
  const order = [...weak, ...unseen, ...s.topics.filter((t) => !weak.includes(t) && !unseen.includes(t))];
  void summary;
  return order[counter % order.length];
}

/** Monta a semana (puro, a partir do perfil e do que o motor sabe). */
export function buildWeek({ profile = getProfile(), now = new Date() } = {}) {
  const summary = learner.masterySummary();
  const weights = subjectWeights(profile, summary);
  const totalW = Object.values(weights).reduce((a, b) => a + b, 0);
  const credit = Object.fromEntries(Object.keys(weights).map((k) => [k, 0]));
  const topicCounter = {};
  const dayMin = Math.round(profile.hoursPerDay * 60);
  const days = [...profile.studyDays].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)); // segunda primeiro
  const essayDays = profile.track === 'medicina' || profile.track === 'direito' ? 2 : 1;
  const essayAt = new Set(days.length >= 4 ? [days[1], days[Math.min(days.length - 2, 3)]].slice(0, essayDays) : days.slice(0, 1));
  const simuladoAt = dayMin >= 120 ? days[days.length - 1] : null;
  const blockLen = dayMin >= 150 ? 50 : dayMin >= 80 ? 40 : 25;

  // Quantos blocos "normais" na semana → métodos recomendados (descoberta primeiro).
  const plan = [];
  let regularCount = 0;
  const skeleton = days.map((wd) => {
    let left = dayMin;
    const blocks = [];
    if (dayMin >= 45) { blocks.push({ kind: 'review', minutes: 15 }); left -= 15; }
    if (simuladoAt === wd && left >= 90) { blocks.push({ kind: 'simulado', minutes: Math.min(90, left - (left >= 150 ? 60 : 0)) }); left -= blocks[blocks.length - 1].minutes; }
    if (essayAt.has(wd) && left >= 50) { blocks.push({ kind: 'essay', minutes: 60 > left ? left : 60 }); left -= blocks[blocks.length - 1].minutes; }
    while (left >= 20) { const m = Math.min(blockLen, left); blocks.push({ kind: 'study', minutes: m }); left -= m; regularCount++; }
    if (left > 0 && blocks.length) blocks[blocks.length - 1].minutes += left; // sobra de poucos minutos entra no último bloco
    return { wd, blocks };
  });
  const methods = learner.recommendMethods(Math.max(1, regularCount), { exclude: REGULAR_METHODS_EXCLUDE });
  let mi = 0;
  for (const day of skeleton) {
    let prev = null;
    const blocks = day.blocks.map((b) => {
      const base = { id: crypto.randomUUID(), minutes: b.minutes, done: false };
      if (b.kind === 'review') return { ...base, kind: 'review', method: 'spaced', subject: null, topic: 'Flashcards de hoje + caderno de erros', title: 'Revisão espaçada' };
      if (b.kind === 'simulado') return { ...base, kind: 'simulado', method: 'simulado', subject: null, topic: 'Simulado misto (3 min por questão)', title: 'Simulado' };
      if (b.kind === 'essay') return { ...base, kind: 'essay', method: 'pomodoro', subject: 'redacao', topic: 'Escrever uma redação completa e corrigir', title: 'Redação' };
      // matéria: maior "crédito" acumulado (rodízio ponderado), sem repetir a anterior no mesmo dia
      for (const k of Object.keys(credit)) credit[k] += weights[k];
      const sorted = Object.keys(credit).sort((a, c) => credit[c] - credit[a]);
      const subject = sorted[0] === prev && sorted[1] ? sorted[1] : sorted[0];
      credit[subject] -= totalW;
      prev = subject;
      topicCounter[subject] = (topicCounter[subject] || 0) + 1;
      const topic = topicFor(subject, topicCounter[subject] - 1, summary);
      const method = methods[mi++ % methods.length];
      return { ...base, kind: 'study', method, subject, topic, title: `${SUBJECTS[subject].name}` };
    });
    plan.push({ weekday: day.wd, name: WEEKDAYS[day.wd], minutes: dayMin, blocks });
  }
  return { id: crypto.randomUUID(), weekStart: weekStart(now), createdAt: now.toISOString(), track: profile.track, days: plan };
}

/** Plano da semana atual (cria se não existir ou se a semana virou). */
export function currentPlan({ now = new Date(), rebuild = false } = {}) {
  const saved = load(FILE, { plan: null }).plan;
  if (!rebuild && saved && saved.weekStart === weekStart(now)) return saved;
  const plan = buildWeek({ now });
  save(FILE, { plan });
  return plan;
}

export function markBlock(id, done = true) {
  const d = load(FILE, { plan: null });
  if (!d.plan) return null;
  for (const day of d.plan.days) for (const b of day.blocks) if (b.id === id) { b.done = !!done; b.doneAt = done ? new Date().toISOString() : null; save(FILE, d); return b; }
  return null;
}

/** Blocos de hoje (do plano) com o nome do método. */
export function todayBlocks(now = new Date()) {
  const plan = currentPlan({ now });
  const wd = new Date(`${localDate(now)}T12:00:00Z`).getUTCDay();
  const day = plan.days.find((d) => d.weekday === wd);
  return { weekday: wd, name: WEEKDAYS[wd], rest: !day, blocks: (day?.blocks || []).map((b) => ({ ...b, methodName: METHODS[b.method]?.name, methodEmoji: METHODS[b.method]?.emoji })) };
}
