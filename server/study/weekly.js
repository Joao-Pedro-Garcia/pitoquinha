// RELATÓRIO DA SEMANA — compara a semana (segunda a domingo) com a anterior: tempo, sessões,
// questões e acertos (no geral e por matéria), flashcards, redações, simulados, método que mais
// funcionou, assuntos para reforçar e as metas. A IA escreve um resumo curto e carinhoso a partir
// DOS NÚMEROS (sem inventar nada); sem IA, um resumo pronto. Fica guardado por semana.
import { load, save } from '../core/store.js';
import { localDate } from '../core/time.js';
import * as learner from './learner.js';
import * as llm from '../brain/llm.js';
import { SUBJECTS } from './catalog.js';
import { METHODS } from './methods.js';
import { getProfile } from './profile.js';
import { weekStart } from './planner.js';
import { zonedParts } from '../core/when.js';

const FILE = 'weekly';
const db = () => load(FILE, { reports: {} });
const DAY = 86400000;
const addDays = (date, n) => new Date(Date.parse(`${date}T12:00:00Z`) + n * DAY).toISOString().slice(0, 10);

function summarize(from, to, extra) {
  const days = learner.daysBetweenDates(from, to);
  const sum = (f) => days.reduce((s, x) => s + (f(x) || 0), 0);
  const subjects = {};
  for (const x of days) for (const [k, [q, ok]] of Object.entries(x.s || {})) { const g = subjects[k] || (subjects[k] = { q: 0, ok: 0 }); g.q += q; g.ok += ok; }
  const q = sum((x) => x.q); const ok = sum((x) => x.ok);
  const inRange = (iso) => { const k = localDate(new Date(iso)); return k >= from && k <= to; };
  const essays = (extra.essays || []).filter((e) => inRange(e.at));
  const exams = (extra.exams || []).filter((e) => e.finishedAt && inRange(e.finishedAt));
  return {
    from, to,
    activeDays: days.filter((x) => (x.min || 0) >= 10 || (x.q || 0) >= 5).length,
    minutes: Math.round(sum((x) => x.min)), sessions: sum((x) => x.ss), questions: q, correct: ok, accuracy: q ? Math.round((ok / q) * 100) : null,
    flashcards: sum((x) => x.fc),
    essays: essays.length, essayAvg: essays.length ? Math.round(essays.reduce((s, e) => s + e.total, 0) / essays.length) : null,
    exams: exams.length,
    subjects: Object.fromEntries(Object.entries(subjects).map(([k, g]) => [k, { q: g.q, ok: g.ok, acc: Math.round((g.ok / g.q) * 100) }])),
  };
}

/** Monta o relatório (sem IA). `start` = segunda-feira da semana (padrão: a semana passada). */
export function build({ start = null, now = new Date(), extra = {} } = {}) {
  const thisWeek = weekStart(now);
  // padrão: no domingo, a semana que está terminando; nos outros dias, a semana passada
  const s = start || (zonedParts(now).wd === 0 ? thisWeek : addDays(thisWeek, -7));
  const cur = summarize(s, addDays(s, 6), extra);
  const prev = summarize(addDays(s, -7), addDays(s, -1), extra);
  const changes = [];
  for (const [k, g] of Object.entries(cur.subjects)) {
    const p = prev.subjects[k];
    if (g.q >= 5 && p && p.q >= 5) changes.push({ subject: k, name: SUBJECTS[k]?.name || k, now: g.acc, before: p.acc, diff: g.acc - p.acc });
  }
  changes.sort((a, b) => b.diff - a.diff);
  const ranking = learner.methodRanking();
  const best = ranking.methods.find((m) => m.n > 0);
  const weak = learner.masterySummary().weak.slice(0, 4).map((t) => ({ subject: t.subject, name: SUBJECTS[t.subject]?.name, topic: t.topic, mastery: t.mastery }));
  return {
    weekStart: s, weekEnd: addDays(s, 6), current: s === thisWeek,
    week: cur, previous: prev,
    improved: changes.filter((c) => c.diff >= 5).slice(0, 3), declined: changes.filter((c) => c.diff <= -5).reverse().slice(0, 3),
    bestMethod: best ? { id: best.id, name: METHODS[best.id].name, emoji: METHODS[best.id].emoji, score: best.score } : null,
    weak,
    // metas mostram o progresso de AGORA: só entram no relatório da semana em andamento
    goals: s === thisWeek ? (extra.goals || []).map((g) => ({ label: g.label, pct: g.pct, complete: g.complete })) : [],
  };
}

export function fallbackText(r) {
  const w = r.week; const p = r.previous;
  const name = getProfile().studentName;
  if (!w.minutes && !w.questions && !w.flashcards) return `${name ? `${name}, ` : ''}essa semana ficou parada. Tudo bem — o importante é voltar. Comece com um bloco curto de 25 minutos hoje. 💚`;
  const parts = [`${name ? `${name}, ` : ''}você estudou em ${w.activeDays} dia(s), ${Math.round(w.minutes / 6) / 10}h de sessões e ${w.questions} questões${w.accuracy != null ? ` (${w.accuracy}% de acertos)` : ''}.`];
  if (p.questions && w.accuracy != null && p.accuracy != null) parts.push(w.accuracy >= p.accuracy ? `Os acertos subiram ${w.accuracy - p.accuracy} pontos em relação à semana anterior. 🎉` : `Os acertos caíram ${p.accuracy - w.accuracy} pontos: vamos revisar os erros.`);
  if (r.improved[0]) parts.push(`Destaque: ${r.improved[0].name} (${r.improved[0].before}% → ${r.improved[0].now}%).`);
  if (r.weak[0]) parts.push(`Para reforçar: ${r.weak[0].topic} (${r.weak[0].name}).`);
  if (r.bestMethod) parts.push(`O método que mais funciona para você até agora: ${r.bestMethod.name}.`);
  return parts.join(' ');
}

/** Relatório com o resumo escrito (pela IA quando houver). Guardado por semana; semana em curso é sempre recalculada. */
export async function report({ start = null, now = new Date(), extra = {}, useAI = true } = {}) {
  const r = build({ start, now, extra });
  const d = db();
  const cached = d.reports[r.weekStart];
  if (!r.current && cached?.text) return { ...r, text: cached.text, by: cached.by };
  let text = fallbackText(r); let by = 'pronto';
  const empty = !r.week.minutes && !r.week.questions && !r.week.flashcards && !r.week.essays;
  if (useAI && !empty && !r.current && llm.available() && llm.kind() !== 'local') {
    try {
      const out = await llm.complete({
        system: 'Você é a Pitoquinha, tutora carinhosa e exigente. Escreva o resumo da semana de estudos da estudante em 3 a 5 frases curtas, em português do Brasil: comemore o que melhorou, seja honesta sobre o que caiu e dê UM foco claro para a próxima semana. Use SOMENTE os números fornecidos; não invente nada. Sem listas, sem títulos.',
        messages: [{ role: 'user', content: JSON.stringify({ nome: getProfile().studentName, semana: r.week, anterior: { minutos: r.previous.minutes, questoes: r.previous.questions, acerto: r.previous.accuracy }, melhorou: r.improved, caiu: r.declined, metodo: r.bestMethod?.name, reforcar: r.weak.map((x) => `${x.topic} (${x.name})`), metas: r.goals }) }],
        maxTokens: 400, timeoutMs: 20000,
      });
      // só aceita texto corrido de verdade (nada de JSON, listas ou resposta vazia/enorme)
      const t = String(out.text || '').trim();
      if (t && !out.via && !/^[[{`]/.test(t) && t.length > 40 && t.length < 1500) { text = t; by = 'ia'; }
    } catch { /* fica o resumo pronto */ }
  }
  if (!r.current) { d.reports[r.weekStart] = { text, by, at: now.toISOString() }; save(FILE, d); }
  return { ...r, text, by };
}
