// Rotas /api de estudos. Devolve false se a rota não for daqui.
import { AREAS, SUBJECTS, TRACKS, TARGETS } from './catalog.js';
import { publicMethods, STYLE_QUIZ, validMethod } from './methods.js';
import * as profile from './profile.js';
import * as learner from './learner.js';
import * as planner from './planner.js';
import * as quiz from './quiz.js';
import * as cards from './flashcards.js';
import * as essay from './essay.js';
import { cleanMedia } from '../brain/vision.js';
import { log } from '../core/logger.js';

const UUID = '([0-9a-f-]{36})';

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
  void validMethod;
  return false;
}
