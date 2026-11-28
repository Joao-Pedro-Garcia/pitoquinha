// Rotas /api de estudos. Devolve false se a rota não for daqui.
import { AREAS, SUBJECTS, TRACKS, TARGETS } from './catalog.js';
import { publicMethods, STYLE_QUIZ, validMethod } from './methods.js';
import * as profile from './profile.js';
import * as learner from './learner.js';
import * as planner from './planner.js';
import * as quiz from './quiz.js';
import * as cards from './flashcards.js';
import * as essay from './essay.js';
import * as goals from './goals.js';
import * as exam from './exam.js';
import * as weekly from './weekly.js';
import * as official from './official.js';
import * as push from '../core/webpush.js';
import { cleanMedia } from '../brain/vision.js';
import { log } from '../core/logger.js';

const UUID = '([0-9a-f-]{36})';

/** Dados que metas, medalhas e relatório usam (redações, simulados, metas). */
export function extraData() {
  const essays = essay.history().map((e) => ({ at: e.at, total: e.total }));
  const exams = exam.all().map((e) => ({ finishedAt: e.finishedAt, n: e.n }));
  const list = goals.listGoals({ extra: { essays, exams } });
  return { essays, exams, goals: list };
}

/** Resumo do progresso (para o painel do administrador, só com permissão). */
export function progressSummary() {
  const st = learner.streakInfo();
  const week = st.week.reduce((a, d) => ({ min: a.min + d.min, q: a.q + d.q }), { min: 0, q: 0 });
  const last = st.week.filter((d) => d.min || d.q).pop()?.date || null;
  return { streak: st.streak, weekMinutes: week.min, weekQuestions: week.q, accuracy: st.accuracy, totalQuestions: st.totalQuestions, essays: essay.history().length, lastActive: last };
}

export async function handle({ req, res, url, route, ip, send, readBody, rateLimited }) {
  const ok = (body, status = 200) => { send(res, status, body); return true; };
  const fail = (err) => ok({ error: err.message, code: err.code || undefined }, err.status || 500);

  switch (route) {
    case 'GET /api/study/catalog':
      return ok({
        areas: AREAS,
        subjects: Object.fromEntries(Object.entries(SUBJECTS).map(([id, s]) => [id, { name: s.name, area: s.area, emoji: s.emoji, topics: s.topics }])),
        tracks: Object.fromEntries(Object.entries(TRACKS).map(([id, t]) => [id, { name: t.name, emoji: t.emoji, theme: t.theme, hint: t.hint, emphasis: t.emphasis }])),
        targets: TARGETS,
        methods: publicMethods(),
        styleQuiz: STYLE_QUIZ.map((q) => ({ q: q.q, options: q.options.map((o) => o.t) })),
      });

    case 'GET /api/profile': return ok(profile.getProfile());
    case 'PUT /api/profile': {
      const before = profile.getProfile();
      const p = profile.updateProfile(await readBody(req));
      // Mudou curso, horas ou dias → a semana é remontada.
      if (before.track !== p.track || before.hoursPerDay !== p.hoursPerDay || String(before.studyDays) !== String(p.studyDays) || before.language !== p.language) planner.currentPlan({ rebuild: true });
      return ok(p);
    }

    case 'GET /api/study/dashboard': {
      const p = profile.getProfile();
      const ranking = learner.methodRanking();
      return ok({
        profile: p,
        course: profile.courseName(p),
        daysToExam: profile.daysToExam(p),
        streak: learner.streakInfo(),
        today: planner.todayBlocks(),
        cards: cards.stats(),
        errors: quiz.errorNotebook().length,
        methods: { discovery: ranking.discovery, untested: ranking.untested, quizDone: ranking.quizDone, top: ranking.methods.slice(0, 3) },
        areas: learner.masterySummary().areas,
        goals: (() => { const x = extraData(); const b = goals.checkBadges({ extra: x }); return { list: x.goals.slice(0, 3), fresh: b.fresh, earned: b.badges.filter((y) => y.earnedAt).length, total: b.badges.length }; })(),
        exam: (() => { const c = exam.current(); return c ? { id: c.id, title: c.title, answered: Object.keys(c.answers).length, n: c.n } : null; })(),
      });
    }

    case 'GET /api/plan': return ok(planner.currentPlan());
    case 'POST /api/plan/rebuild': return ok(planner.currentPlan({ rebuild: true }));

    case 'GET /api/methods': return ok({ ...learner.methodRanking(), details: publicMethods() });
    case 'POST /api/methods/quiz': {
      const body = await readBody(req);
      const priors = learner.setStyleQuiz(body.answers);
      planner.currentPlan({ rebuild: true }); // a semana já começa pelos métodos com mais chance
      return ok({ priors, ranking: learner.methodRanking() });
    }

    case 'GET /api/sessions': return ok({ sessions: learner.recentSessions(30) });
    case 'POST /api/sessions': {
      const body = await readBody(req);
      try {
        const r = learner.recordSession({ method: body.method, subject: body.subject, topic: body.topic, minutes: body.minutes, rating: body.rating, quiz: body.quiz });
        if (body.blockId) planner.markBlock(String(body.blockId), true);
        log.info('estudo', `Sessão registrada: ${body.method} · ${Math.round(Number(body.minutes) || 0)} min`);
        return ok({ ...r, ranking: learner.methodRanking() }, 201);
      } catch (err) { return fail(err); }
    }

    // ---- Metas e conquistas ----
    case 'GET /api/goals': { const x = extraData(); const b = goals.checkBadges({ extra: x }); return ok({ goals: x.goals, types: goals.GOAL_TYPES, periods: goals.PERIODS, badges: b.badges, fresh: b.fresh, stats: b.stats }); }
    case 'POST /api/goals': { try { return ok(goals.addGoal(await readBody(req)), 201); } catch (err) { return fail(err); } }

    // ---- Relatório da semana ----
    case 'GET /api/weekly': {
      const start = /^\d{4}-\d{2}-\d{2}$/.test(url.searchParams.get('start') || '') ? url.searchParams.get('start') : null;
      return ok(await weekly.report({ start, extra: extraData() }));
    }

    // ---- Simulado ENEM ----
    case 'GET /api/exams': return ok({ history: exam.history(), current: exam.current(), types: Object.fromEntries(Object.entries(exam.EXAM_TYPES).map(([k, v]) => [k, { title: v.title, note: v.note || null, n: v.areas.reduce((s2, [, n]) => s2 + n, 0) }])), minPerQuestion: exam.MIN_PER_QUESTION });
    case 'POST /api/exams': {
      if (rateLimited(ip, 'exam', 10)) return ok({ error: 'Aguarde um instante.' }, 429);
      try { const e = exam.create((await readBody(req)).type); return ok(await exam.generateMore(e.id), 201); } catch (err) { return ok({ error: err.message, examId: err.examId }, err.status || 500); }
    }

    // ---- Provas oficiais do ENEM (folha de respostas + gabarito oficial) ----
    case 'GET /api/official': return ok({ sheets: official.list(), inep: official.INEP_URL, days: official.DAYS });
    case 'POST /api/official': { try { return ok(official.create(await readBody(req)), 201); } catch (err) { return fail(err); } }

    // ---- Notificações no celular (push) ----
    case 'GET /api/push': return ok({ publicKey: push.vapid().publicKey, devices: push.subscriptions().length });
    case 'POST /api/push/subscribe': { try { return ok({ devices: push.subscribe((await readBody(req)).subscription) }, 201); } catch (err) { return fail(err); } }
    case 'POST /api/push/unsubscribe': return ok({ ok: push.unsubscribe(String((await readBody(req)).endpoint || '')) });
    case 'POST /api/push/test': {
      if (rateLimited(ip, 'push-test', 5)) return ok({ error: 'Aguarde um instante.' }, 429);
      return ok(await push.notifyCurrent({ title: 'Pitoquinha 💚', body: 'As notificações estão funcionando!', tag: 'teste' }));
    }

    case 'GET /api/progress': return ok({ mastery: learner.masterySummary(), streak: learner.streakInfo(), methods: learner.methodRanking(), essays: essay.history().slice(0, 20), sessions: learner.recentSessions(15), cards: cards.stats(), errors: quiz.errorNotebook().length });

    // ---- Questões ----
    case 'POST /api/quiz/generate': {
      if (rateLimited(ip, 'quiz', 20)) return ok({ error: 'Muitos pedidos seguidos. Respira um pouquinho e tenta de novo.' }, 429);
      const body = await readBody(req);
      try { return ok(await quiz.generate({ subject: body.subject, area: body.area, topic: body.topic, difficulty: body.difficulty, n: body.n })); } catch (err) { return fail(err); }
    }
    case 'POST /api/quiz/answer': {
      const body = await readBody(req);
      try { const r = quiz.answer(String(body.id || ''), body.choice, { countForMastery: body.review !== true }); return r ? ok(r) : ok({ error: 'Questão não encontrada' }, 404); } catch (err) { return fail(err); }
    }
    case 'GET /api/quiz/errors': return ok({ errors: quiz.errorNotebook() });

    // ---- Flashcards ----
    case 'GET /api/cards': return ok({ cards: cards.list({ subject: url.searchParams.get('subject') || null, dueOnly: url.searchParams.get('due') === '1' }), stats: cards.stats() });
    case 'POST /api/cards': {
      const body = await readBody(req);
      try { return ok(cards.add({ front: body.front, back: body.back, subject: body.subject, topic: body.topic }), 201); } catch (err) { return fail(err); }
    }
    case 'POST /api/cards/generate': {
      if (rateLimited(ip, 'cards', 15)) return ok({ error: 'Muitos pedidos seguidos. Aguarde um instante.' }, 429);
      const body = await readBody(req, 64 * 1024);
      try { const made = await cards.generate({ subject: body.subject, topic: body.topic, text: body.text, n: body.n }); return ok({ cards: made, stats: cards.stats() }, 201); } catch (err) { return fail(err); }
    }

    // ---- Redação ----
    case 'GET /api/essay': return ok({ essays: essay.history(), competencies: essay.COMPETENCIES });
    case 'POST /api/essay/theme': {
      if (rateLimited(ip, 'essay', 10)) return ok({ error: 'Aguarde um instante.' }, 429);
      try { return ok(await essay.newTheme()); } catch (err) { return fail(err); }
    }
    case 'POST /api/essay/correct': {
      if (rateLimited(ip, 'essay', 10)) return ok({ error: 'Muitas correções seguidas. Aguarde um instante.' }, 429);
      const body = await readBody(req, 22 * 1024 * 1024);
      let images = [];
      try { if (body.media) images = cleanMedia(body.media).images; } catch (err) { return fail(err); }
      try { return ok(await essay.correct({ text: body.text, theme: body.theme, images })); } catch (err) { return fail(err); }
    }
    default: break;
  }

  let m;
  if ((m = url.pathname.match(new RegExp(`^/api/plan/block/${UUID}$`))) && req.method === 'PATCH') {
    const b = planner.markBlock(m[1], (await readBody(req)).done !== false);
    return b ? ok(b) : ok({ error: 'Bloco não encontrado' }, 404);
  }
  if ((m = url.pathname.match(new RegExp(`^/api/quiz/errors/${UUID}$`))) && req.method === 'DELETE') {
    return quiz.removeError(m[1]) ? ok({ ok: true }) : ok({ error: 'Não encontrada' }, 404);
  }
  if ((m = url.pathname.match(new RegExp(`^/api/cards/${UUID}/review$`))) && req.method === 'POST') {
    try { const c = cards.review(m[1], (await readBody(req)).grade); return c ? ok({ card: c, stats: cards.stats() }) : ok({ error: 'Cartão não encontrado' }, 404); } catch (err) { return fail(err); }
  }
  if ((m = url.pathname.match(new RegExp(`^/api/cards/${UUID}$`)))) {
    if (req.method === 'PATCH') { const c = cards.update(m[1], await readBody(req)); return c ? ok(c) : ok({ error: 'Cartão não encontrado' }, 404); }
    if (req.method === 'DELETE') { const c = cards.remove(m[1]); return c ? ok({ ok: true }) : ok({ error: 'Cartão não encontrado' }, 404); }
  }
  if ((m = url.pathname.match(new RegExp(`^/api/essay/${UUID}$`))) && req.method === 'GET') {
    const e = essay.get(m[1]);
    return e ? ok(e) : ok({ error: 'Redação não encontrada' }, 404);
  }
  if ((m = url.pathname.match(new RegExp(`^/api/goals/${UUID}$`))) && req.method === 'DELETE') return goals.removeGoal(m[1]) ? ok({ ok: true }) : ok({ error: 'Meta não encontrada' }, 404);
  if ((m = url.pathname.match(new RegExp(`^/api/exams/${UUID}$`))) && req.method === 'GET') { const e = exam.get(m[1]); return e ? ok(e) : ok({ error: 'Simulado não encontrado' }, 404); }
  if ((m = url.pathname.match(new RegExp(`^/api/exams/${UUID}/more$`))) && req.method === 'POST') {
    try { const e = await exam.generateMore(m[1]); return e ? ok(e) : ok({ error: 'Simulado não encontrado' }, 404); } catch (err) { return fail(err); }
  }
  if ((m = url.pathname.match(new RegExp(`^/api/exams/${UUID}/answer$`))) && req.method === 'POST') {
    const b = await readBody(req);
    try { const r = exam.saveAnswer(m[1], String(b.qid || ''), b.choice ?? null, { flag: b.flag }); return r ? ok(r) : ok({ error: 'Simulado não encontrado ou já entregue' }, 404); } catch (err) { return fail(err); }
  }
  if ((m = url.pathname.match(new RegExp(`^/api/exams/${UUID}/finish$`))) && req.method === 'POST') { const e = exam.finish(m[1]); return e ? ok(e) : ok({ error: 'Simulado não encontrado' }, 404); }
  if ((m = url.pathname.match(new RegExp(`^/api/exams/${UUID}/abandon$`))) && req.method === 'POST') return exam.abandon(m[1]) ? ok({ ok: true }) : ok({ error: 'Simulado não encontrado' }, 404);
  if ((m = url.pathname.match(new RegExp(`^/api/official/${UUID}$`)))) {
    if (req.method === 'GET') { const sh = official.get(m[1]); return sh ? ok(sh) : ok({ error: 'Folha não encontrada' }, 404); }
    if (req.method === 'PATCH') { try { const sh = official.update(m[1], await readBody(req)); return sh ? ok(sh) : ok({ error: 'Folha não encontrada' }, 404); } catch (err) { return fail(err); } }
    if (req.method === 'DELETE') return official.remove(m[1]) ? ok({ ok: true }) : ok({ error: 'Folha não encontrada' }, 404);
  }
  if ((m = url.pathname.match(new RegExp(`^/api/official/${UUID}/photo$`))) && req.method === 'POST') {
    if (rateLimited(ip, 'official-photo', 10)) return ok({ error: 'Aguarde um instante.' }, 429);
    const b = await readBody(req, 22 * 1024 * 1024);
    const sh = official.get(m[1]);
    if (!sh) return ok({ error: 'Folha não encontrada' }, 404);
    try {
      const images = cleanMedia(b.media).images;
      const r = await official.readPhoto(images, sh.day);
      const upd = official.update(m[1], b.which === 'mine' ? { mine: r.answers } : { official: r.answers });
      return ok({ sheet: upd, read: r.read, unreadable: r.unreadable });
    } catch (err) { return fail(err); }
  }
  if ((m = url.pathname.match(new RegExp(`^/api/official/${UUID}/answer/(\\d{1,3})$`))) && req.method === 'DELETE') { const sh = official.clearAnswer(m[1], m[2]); return sh ? ok(sh) : ok({ error: 'Folha não encontrada' }, 404); }
  void validMethod;
  return false;
}
