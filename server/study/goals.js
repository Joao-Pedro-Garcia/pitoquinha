// METAS E CONQUISTAS — metas que a estudante escolhe (ex.: "100 questões de Biologia este mês")
// e medalhas que ela ganha sozinha (sequência de dias, questões, redações, métodos…).
// O progresso vem do que já fica salvo (learner.days, redações, simulados): nada é inventado.
import crypto from 'node:crypto';
import { load, save } from '../core/store.js';
import { localDate } from '../core/time.js';
import * as learner from './learner.js';
import { SUBJECTS, validSubject } from './catalog.js';

const FILE = 'goals';
const db = () => load(FILE, { goals: [], badges: {} });
const commit = (d) => save(FILE, d);

export const GOAL_TYPES = {
  questions: { label: 'questões', emoji: '✅', subject: true },
  correct: { label: 'questões certas', emoji: '🎯', subject: true },
  minutes: { label: 'minutos de sessão', emoji: '⏱️' },
  sessions: { label: 'sessões de estudo', emoji: '📚' },
  flashcards: { label: 'revisões de flashcards', emoji: '🃏' },
  essays: { label: 'redações corrigidas', emoji: '✍️' },
  simulados: { label: 'simulados terminados', emoji: '📝' },
};
export const PERIODS = { week: 'esta semana', month: 'este mês' };

/** Início do período (data local AAAA-MM-DD): semana começa na segunda. */
export function periodStart(period, now = new Date()) {
  const today = localDate(now);
  if (period === 'month') return `${today.slice(0, 8)}01`;
  const d = new Date(`${today}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

/** Quanto já foi feito de um tipo de meta entre duas datas. */
export function measure(type, { subject = null, from, to, extra = {} }) {
  const days = learner.daysBetweenDates(from, to);
  const sum = (f) => days.reduce((s, x) => s + (f(x) || 0), 0);
  switch (type) {
    case 'questions': return subject ? sum((x) => x.s?.[subject]?.[0]) : sum((x) => x.q);
    case 'correct': return subject ? sum((x) => x.s?.[subject]?.[1]) : sum((x) => x.ok);
    case 'minutes': return Math.round(sum((x) => x.min));
    case 'sessions': return sum((x) => x.ss);
    case 'flashcards': return sum((x) => x.fc);
    case 'essays': return (extra.essays || []).filter((e) => { const k = localDate(new Date(e.at)); return k >= from && k <= to; }).length;
    case 'simulados': return (extra.exams || []).filter((e) => e.finishedAt && localDate(new Date(e.finishedAt)) >= from && localDate(new Date(e.finishedAt)) <= to).length;
    default: return 0;
  }
}

export function addGoal({ type, target, period = 'week', subject = null }) {
  if (!GOAL_TYPES[type]) throw Object.assign(new Error('Tipo de meta inválido'), { status: 400 });
  if (!PERIODS[period]) throw Object.assign(new Error('Período inválido'), { status: 400 });
  const t = Math.round(Number(target));
  if (!(t >= 1 && t <= 100000)) throw Object.assign(new Error('Escolha um número de 1 a 100000'), { status: 400 });
  const d = db();
  if (d.goals.length >= 12) throw Object.assign(new Error('Você já tem 12 metas. Apague alguma antes.'), { status: 400 });
  const goal = { id: crypto.randomUUID(), type, target: t, period, subject: GOAL_TYPES[type].subject && validSubject(subject) ? subject : null, createdAt: new Date().toISOString() };
  d.goals.push(goal);
  commit(d);
  return goal;
}

export function removeGoal(id) {
  const d = db();
  const n = d.goals.length;
  d.goals = d.goals.filter((g) => g.id !== id);
  commit(d);
  return d.goals.length < n;
}

export function goalLabel(g) {
  const t = GOAL_TYPES[g.type];
  return `${g.target} ${t.label}${g.subject ? ` de ${SUBJECTS[g.subject]?.name}` : ''} ${PERIODS[g.period]}`;
}

/** Metas com o progresso atual. */
export function listGoals({ now = new Date(), extra = {} } = {}) {
  const to = localDate(now);
  return db().goals.map((g) => {
    const from = periodStart(g.period, now);
    const done = measure(g.type, { subject: g.subject, from, to, extra });
    return { ...g, label: goalLabel(g), emoji: GOAL_TYPES[g.type].emoji, done, pct: Math.min(100, Math.round((done / g.target) * 100)), complete: done >= g.target };
  });
}

// ---------------------------------------------------------------- medalhas
/** Cada medalha: como se ganha (só com dados reais). */
export const BADGES = [
  { id: 'primeira-sessao', emoji: '🌱', name: 'Primeiro passo', desc: 'Terminou a primeira sessão de estudo.', test: (s) => s.sessions >= 1 },
  { id: 'sequencia-3', emoji: '🔥', name: 'Pegando ritmo', desc: '3 dias seguidos estudando.', test: (s) => s.bestStreak >= 3 },
  { id: 'sequencia-7', emoji: '🔥', name: 'Uma semana firme', desc: '7 dias seguidos estudando.', test: (s) => s.bestStreak >= 7 },
  { id: 'sequencia-30', emoji: '🏅', name: 'Constância de aprovada', desc: '30 dias seguidos estudando.', test: (s) => s.bestStreak >= 30 },
  { id: 'questoes-100', emoji: '✅', name: '100 questões', desc: 'Resolveu 100 questões.', test: (s) => s.questions >= 100 },
  { id: 'questoes-500', emoji: '💯', name: '500 questões', desc: 'Resolveu 500 questões.', test: (s) => s.questions >= 500 },
  { id: 'questoes-1000', emoji: '🏆', name: '1000 questões', desc: 'Resolveu 1000 questões.', test: (s) => s.questions >= 1000 },
  { id: 'horas-10', emoji: '⏱️', name: '10 horas de foco', desc: '10 horas em sessões de estudo.', test: (s) => s.minutes >= 600 },
  { id: 'horas-50', emoji: '⏳', name: '50 horas de foco', desc: '50 horas em sessões de estudo.', test: (s) => s.minutes >= 3000 },
  { id: 'flash-100', emoji: '🃏', name: 'Memória afiada', desc: '100 revisões de flashcards.', test: (s) => s.reviews >= 100 },
  { id: 'redacao-1', emoji: '✍️', name: 'Primeira redação', desc: 'Corrigiu a primeira redação.', test: (s) => s.essays >= 1 },
  { id: 'redacao-10', emoji: '📜', name: 'Escritora', desc: '10 redações corrigidas.', test: (s) => s.essays >= 10 },
  { id: 'redacao-800', emoji: '🌟', name: 'Redação nota 800+', desc: 'Tirou 800 ou mais numa redação.', test: (s) => s.bestEssay >= 800 },
  { id: 'redacao-900', emoji: '👑', name: 'Redação nota 900+', desc: 'Tirou 900 ou mais numa redação.', test: (s) => s.bestEssay >= 900 },
  { id: 'metodos-10', emoji: '🔬', name: 'Cientista do estudo', desc: 'Testou os 10 métodos de estudo.', test: (s) => s.methodsTested >= 10 },
  { id: 'simulado-1', emoji: '📝', name: 'Primeiro simulado', desc: 'Terminou o primeiro simulado ENEM.', test: (s) => s.exams >= 1 },
  { id: 'simulado-area', emoji: '🎓', name: 'Prova de verdade', desc: 'Terminou um simulado de 45 questões.', test: (s) => s.fullExams >= 1 },
  { id: 'meta-1', emoji: '🎯', name: 'Meta batida', desc: 'Cumpriu uma meta.', test: (s) => s.goalsDone >= 1 },
];

/** Estatísticas para as medalhas. */
export function stats({ extra = {} } = {}) {
  const d = learner.raw();
  const days = Object.entries(d.days).sort(([a], [b]) => a.localeCompare(b));
  let best = 0; let cur = 0; let prev = null;
  for (const [k, x] of days) {
    const active = (x.min || 0) >= 10 || (x.q || 0) >= 5;
    if (!active) { cur = 0; prev = k; continue; }
    const consecutive = prev && Date.parse(`${k}T12:00:00Z`) - Date.parse(`${prev}T12:00:00Z`) === 86400000;
    cur = consecutive && cur > 0 ? cur + 1 : 1;
    best = Math.max(best, cur); prev = k;
  }
  const sum = (f) => days.reduce((s, [, x]) => s + (f(x) || 0), 0);
  const essays = extra.essays || [];
  const exams = (extra.exams || []).filter((e) => e.finishedAt);
  return {
    sessions: d.sessions.length, bestStreak: best, questions: sum((x) => x.q), minutes: Math.round(sum((x) => x.min)), reviews: sum((x) => x.fc),
    essays: essays.length, bestEssay: Math.max(0, ...essays.map((e) => e.total || 0)),
    methodsTested: Object.values(d.methods).filter((m) => m.n > 0).length,
    exams: exams.length, fullExams: exams.filter((e) => e.n >= 45).length,
    goalsDone: (extra.goals || []).filter((g) => g.complete).length,
  };
}

/** Confere as medalhas; guarda a data das novas (nunca tira uma já ganha). Devolve todas + as novas. */
export function checkBadges({ extra = {}, now = new Date() } = {}) {
  const d = db();
  const st = stats({ extra });
  const fresh = [];
  for (const b of BADGES) if (!d.badges[b.id] && b.test(st)) { d.badges[b.id] = now.toISOString(); fresh.push(b.id); }
  if (fresh.length) commit(d);
  return {
    stats: st,
    badges: BADGES.map(({ test, ...b }) => ({ ...b, earnedAt: d.badges[b.id] || null })),
    fresh: fresh.map((id) => { const { test, ...b } = BADGES.find((x) => x.id === id); return b; }),
  };
}
