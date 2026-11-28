// Recursos da v1.2: metas e conquistas, relatório da semana, simulado ENEM, provas oficiais
// (folha de respostas + gabarito), notificações push (criptografia RFC 8291 + VAPID), avisos
// automáticos e cópia na nuvem (GitHub simulado).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { setupTestEnv, mockFetch } from './helpers/setup.js';

const dir = setupTestEnv('features');
const learner = await import('../server/study/learner.js');
const goals = await import('../server/study/goals.js');
const weekly = await import('../server/study/weekly.js');
const exam = await import('../server/study/exam.js');
const official = await import('../server/study/official.js');
const push = await import('../server/core/webpush.js');
const notifier = await import('../server/study/notifier.js');
const { updateSettings } = await import('../server/core/settings.js');
const profile = await import('../server/study/profile.js');

const NOW = new Date('2026-11-25T15:00:00-03:00'); // quarta-feira
const day = (n) => new Date(NOW.getTime() + n * 86400000);

test('metas: conta questões por matéria só no período (semana começa na segunda)', () => {
  learner._reset();
  for (let i = 0; i < 6; i++) learner.recordAnswer('biologia', 'Citologia (célula)', i < 4, { now: day(0) });
  for (let i = 0; i < 3; i++) learner.recordAnswer('biologia', 'Citologia (célula)', true, { now: day(-7) }); // semana passada
  learner.recordAnswer('quimica', 'Soluções e concentrações', true, { now: day(-1) });
  assert.equal(goals.periodStart('week', NOW), '2026-11-23');
  assert.equal(goals.periodStart('month', NOW), '2026-11-01');
  const g = goals.addGoal({ type: 'questions', target: 10, period: 'week', subject: 'biologia' });
  goals.addGoal({ type: 'correct', target: 4, period: 'week' });
  const list = goals.listGoals({ now: NOW });
  assert.equal(list.find((x) => x.id === g.id).done, 6);
  assert.equal(list.find((x) => x.id === g.id).pct, 60);
  assert.equal(list.find((x) => x.type === 'correct').done, 5);
  assert.equal(list.find((x) => x.type === 'correct').complete, true);
  assert.match(list[0].label, /10 questões de Biologia esta semana/);
  assert.throws(() => goals.addGoal({ type: 'xyz', target: 1 }), /inválido/);
  assert.throws(() => goals.addGoal({ type: 'minutes', target: 0 }), /1 a 100000/);
  assert.ok(goals.removeGoal(g.id));
});

test('conquistas: ganha pelos dados reais e nunca perde a medalha', () => {
  learner._reset();
  for (let i = 0; i < 7; i++) learner.recordSession({ method: 'pomodoro', minutes: 30, rating: 4, now: day(-i) });
  const r = goals.checkBadges({ extra: { essays: [{ at: NOW.toISOString(), total: 820 }], exams: [] }, now: NOW });
  const earned = r.badges.filter((b) => b.earnedAt).map((b) => b.id);
  for (const id of ['primeira-sessao', 'sequencia-3', 'sequencia-7', 'redacao-1', 'redacao-800']) assert.ok(earned.includes(id), id);
  assert.ok(!earned.includes('redacao-900'));
  assert.ok(r.fresh.length >= 5);
  learner._reset();
  const again = goals.checkBadges({ extra: {} });
  assert.ok(again.badges.find((b) => b.id === 'sequencia-7').earnedAt, 'medalha continua');
  assert.equal(again.fresh.length, 0);
});

test('relatório da semana: compara com a anterior, aponta melhoras e o que reforçar (sem IA, sem inventar)', async () => {
  learner._reset();
  const lastMon = new Date('2026-11-17T15:00:00-03:00'); const prevMon = new Date('2026-11-10T15:00:00-03:00');
  for (let i = 0; i < 10; i++) learner.recordAnswer('fisica', 'Óptica', i < 3, { now: prevMon });
  for (let i = 0; i < 10; i++) learner.recordAnswer('fisica', 'Óptica', i < 8, { now: lastMon });
  learner.recordSession({ method: 'feynman', minutes: 40, rating: 5, now: lastMon });
  const r = await weekly.report({ now: NOW, extra: {}, useAI: false });
  assert.equal(r.weekStart, '2026-11-16');
  assert.equal(r.week.questions, 10); assert.equal(r.week.accuracy, 80);
  assert.equal(r.previous.accuracy, 30);
  assert.equal(r.improved[0].subject, 'fisica'); assert.equal(r.improved[0].diff, 50);
  assert.equal(r.bestMethod.id, 'feynman');
  assert.match(r.text, /subiram 50 pontos/);
  const cached = JSON.parse(fs.readFileSync(path.join(dir, 'weekly.json'), 'utf8'));
  assert.ok(cached.reports['2026-11-16'].text, 'semana fechada fica guardada');
});

test('simulado: distribuição das 45 questões por área como no ENEM', () => {
  const nat = exam.create('natureza');
  assert.equal(nat.n, 45);
  assert.deepEqual(nat.plan.map((p) => [p.subject, p.count]), [['biologia', 15], ['quimica', 15], ['fisica', 15]]);
  assert.equal(nat.durationMin, 135);
  assert.throws(() => exam.create('mini'), /em andamento/);
  assert.ok(exam.abandon(nat.id));
  const mini = exam.create('mini');
  assert.equal(mini.n, 20);
  assert.equal(new Set(mini.plan.map((p) => p.subject)).size >= 6, true);
  exam.abandon(mini.id);
  const d1 = exam.create('dia1');
  assert.equal(d1.n, 90);
  assert.ok(d1.plan.some((p) => p.subject === 'ingles'));
  exam.abandon(d1.id);
});

test('simulado: questões chegam aos lotes, respostas ficam salvas, entrega corrige e faz o relatório', async () => {
  learner._reset();
  const e = exam.create('mini');
  let cur = await exam.generateMore(e.id); // sem IA: banco próprio
  for (let i = 0; i < 12 && cur.remaining > 0; i++) cur = await exam.generateMore(e.id);
  assert.ok(cur.questions.length >= 4, 'tem questões');
  assert.equal(cur.questions.length + cur.remaining, cur.n);
  assert.ok(!('answer' in cur.questions[0]), 'gabarito escondido durante a prova');
  const qs = JSON.parse(fs.readFileSync(path.join(dir, 'questions.json'), 'utf8')).items;
  const key = (id) => qs.find((q) => q.id === id).answer;
  cur.questions.forEach((q, i) => { if (i % 2 === 0) exam.saveAnswer(e.id, q.id, key(q.id)); else if (i % 3 === 0) exam.saveAnswer(e.id, q.id, key(q.id) === 'A' ? 'B' : 'A', { flag: true }); });
  assert.throws(() => exam.saveAnswer(e.id, cur.questions[0].id, 'Z'), /A a E/);
  assert.equal(exam.current().id, e.id, 'fechar o app não perde: o simulado continua em andamento');
  const done = exam.finish(e.id);
  const r = done.result;
  assert.equal(r.total, cur.questions.length);
  assert.equal(r.correct, Math.ceil(cur.questions.length / 2));
  assert.ok(r.blank > 0);
  assert.ok(Object.values(r.byArea).every((a) => a.estimate >= 300 && a.estimate <= 900));
  assert.match(r.estimateNote, /TRI/);
  assert.ok(done.questions[0].answer, 'depois de entregar, mostra o gabarito');
  assert.equal(exam.history()[0].id, e.id);
  assert.equal(exam.current(), null);
});

test('nota estimada: questão difícil pesa mais; tudo certo = 900, tudo errado = 300', () => {
  assert.equal(exam.estimate([{ difficulty: 'facil', correct: true }, { difficulty: 'dificil', correct: true }]), 900);
  assert.equal(exam.estimate([{ difficulty: 'facil', correct: false }]), 300);
  assert.ok(exam.estimate([{ difficulty: 'dificil', correct: true }, { difficulty: 'facil', correct: false }]) > exam.estimate([{ difficulty: 'dificil', correct: false }, { difficulty: 'facil', correct: true }]));
});

test('prova oficial: lê o gabarito de vários jeitos e corrige por área (anulada não conta)', () => {
  assert.deepEqual(official.parseAnswers('91 A 92-B 93: c 94 x', 2), { 91: 'A', 92: 'B', 93: 'C', 94: 'X' });
  assert.deepEqual(official.parseAnswers('abcde', 1), { 1: 'A', 2: 'B', 3: 'C', 4: 'D', 5: 'E' });
  assert.deepEqual(official.parseAnswers({ 1: 'a', 46: 'E', 200: 'A', 3: '?' }, 1), { 1: 'A', 46: 'E' });
  const s = official.create({ year: 2023, day: 2 });
  official.update(s.id, { mine: { 91: 'A', 92: 'C', 136: 'E' } });
  const graded = official.update(s.id, { official: '91 A 92 B 93 X 136 E 137 D' });
  const nat = graded.result.areas.find((a) => a.area === 'natureza');
  const mat = graded.result.areas.find((a) => a.area === 'matematica');
  assert.deepEqual([nat.total, nat.correct, nat.annulled, nat.wrong], [2, 1, 1, [92]]);
  assert.deepEqual([mat.total, mat.correct, mat.blank], [2, 1, 1]);
  assert.throws(() => official.create({ year: 1999, day: 1 }), /Ano/);
  assert.match(official.INEP_URL, /^https:\/\/www\.gov\.br\/inep\//);
});

test('push: criptografia RFC 8291 confere (o "celular" decifra) e o VAPID é uma assinatura ES256 válida', () => {
  const ua = crypto.createECDH('prime256v1'); ua.generateKeys();
  const auth = crypto.randomBytes(16).toString('base64url');
  const sub = { p256dh: ua.getPublicKey().toString('base64url'), auth };
  const body = push.encrypt('{"title":"Oi","body":"Hora de estudar"}', sub);
  assert.equal(body.readUInt32BE(16), 4096);
  assert.equal(body[20], 65);
  assert.equal(push.decrypt(body, { uaKeys: ua, auth }), '{"title":"Oi","body":"Hora de estudar"}');
  const hdr = push.vapidAuth('https://fcm.googleapis.com/fcm/send/abc', { subject: 'mailto:teste@example.com' });
  const [, jwt, k] = hdr.match(/^vapid t=([^,]+), k=(.+)$/);
  const [h, p, sig] = jwt.split('.');
  const claims = JSON.parse(Buffer.from(p, 'base64url'));
  assert.equal(claims.aud, 'https://fcm.googleapis.com');
  assert.ok(claims.exp > Date.now() / 1000);
  const pub = Buffer.from(k, 'base64url');
  const key = crypto.createPublicKey({ key: { kty: 'EC', crv: 'P-256', x: pub.subarray(1, 33).toString('base64url'), y: pub.subarray(33).toString('base64url') }, format: 'jwk' });
  assert.ok(crypto.verify('sha256', Buffer.from(`${h}.${p}`), { key, dsaEncoding: 'ieee-p1363' }, Buffer.from(sig, 'base64url')));
});

test('push: inscrição inválida é recusada; aparelho que saiu (410) é removido sozinho', async () => {
  const ua = crypto.createECDH('prime256v1'); ua.generateKeys();
  assert.throws(() => push.subscribe({ endpoint: 'http://inseguro', keys: { p256dh: 'x', auth: 'y' } }), /inválida/);
  push.subscribe({ endpoint: 'https://push.example/1', keys: { p256dh: ua.getPublicKey().toString('base64url'), auth: crypto.randomBytes(16).toString('base64url') } });
  push.subscribe({ endpoint: 'https://push.example/2', keys: { p256dh: ua.getPublicKey().toString('base64url'), auth: crypto.randomBytes(16).toString('base64url') } });
  const seen = [];
  const m = mockFetch([['push.example/1', (u, o) => { seen.push(o); return new Response('', { status: 201 }); }], ['push.example/2', () => new Response('', { status: 410 })]]);
  try {
    const r = await push.notifyCurrent({ title: 'T', body: 'B' });
    assert.equal(r.sent, 1);
    assert.equal(seen[0].headers['Content-Encoding'], 'aes128gcm');
    assert.match(seen[0].headers.Authorization, /^vapid t=/);
    assert.deepEqual(push.subscriptions().map((s) => s.endpoint), ['https://push.example/1']);
  } finally { m.restore(); push.unsubscribe('https://push.example/1'); }
});

test('lembrete diário: só no horário escolhido, uma vez por dia; aviso do relatório no domingo 18h', async () => {
  profile.updateProfile({ studentName: 'Helena' });
  updateSettings({ notifications: { daily: true, dailyTime: '19:00', weekly: true } });
  const at = (iso) => new Date(iso);
  assert.deepEqual(await notifier.tick(at('2026-11-25T18:59:00-03:00')), []);
  assert.deepEqual(await notifier.tick(at('2026-11-25T19:01:00-03:00')), ['diario']);
  assert.deepEqual(await notifier.tick(at('2026-11-25T20:00:00-03:00')), [], 'só uma vez por dia');
  assert.deepEqual(await notifier.tick(at('2026-11-26T23:30:00-03:00')), [], 'muito tarde (servidor estava desligado): não acorda ninguém');
  assert.deepEqual(await notifier.tick(at('2026-11-29T18:05:00-03:00')), ['semanal']);
  const msg = notifier.dailyMessage(at('2026-11-25T19:00:00-03:00'));
  assert.match(msg.title, /Hora de estudar, Helena/);
  updateSettings({ notifications: { daily: false } });
});

test('nuvem (GitHub simulado): envia tudo compactado e restaura num servidor "zerado"', async () => {
  let stored = null; let sha = null; const reqs = [];
  const srv = http.createServer(async (req, res) => {
    const chunks = []; for await (const c of req) chunks.push(c);
    reqs.push({ method: req.method, url: req.url, auth: req.headers.authorization, accept: req.headers.accept });
    if (req.method === 'GET' && !stored) { res.writeHead(404); return res.end('{}'); }
    if (req.method === 'GET' && /raw/.test(req.headers.accept)) { res.writeHead(200); return res.end(stored); }
    if (req.method === 'GET') { res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify({ sha })); }
    const b = JSON.parse(Buffer.concat(chunks).toString());
    if (sha && b.sha !== sha) { res.writeHead(409); return res.end('{}'); }
    stored = Buffer.from(b.content, 'base64'); sha = crypto.randomUUID();
    res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ content: { sha } }));
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  Object.assign(process.env, { PITOQUINHA_SYNC_API: `http://127.0.0.1:${srv.address().port}`, PITOQUINHA_SYNC_REPO: 'joao/dados-pitoquinha', PITOQUINHA_SYNC_TOKEN: 'ghp_teste' });
  const cloud = await import('../server/core/cloud-sync.js');
  try {
    fs.mkdirSync(path.join(dir, 'users', '11111111-1111-1111-1111-111111111111'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'users', '11111111-1111-1111-1111-111111111111', 'profile.json'), JSON.stringify({ studentName: 'Maria' }));
    fs.writeFileSync(path.join(dir, 'users.json'), JSON.stringify({ users: [] }));
    fs.writeFileSync(path.join(dir, 'ai-online.json'), JSON.stringify({ groq: { key: 'cifrada' } }));
    assert.equal(await cloud.pull(), null, 'ainda sem cópia');
    assert.ok(await cloud.push());
    assert.ok(await cloud.push(), 'atualiza com o sha certo');
    assert.ok(reqs.every((r) => r.auth === 'Bearer ghp_teste'));
    // servidor "zerado": apaga os dados e restaura
    fs.rmSync(path.join(dir, 'users'), { recursive: true }); fs.rmSync(path.join(dir, 'users.json'));
    const r = await cloud.restoreOnBoot();
    assert.ok(r.restored >= 2);
    assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 'users', '11111111-1111-1111-1111-111111111111', 'profile.json'))).studentName, 'Maria');
    const files = JSON.parse((await import('node:zlib')).gunzipSync(stored)).files;
    assert.ok(!('ai-online.json' in files), 'sem chave fixa, as chaves da IA não vão para a nuvem');
    assert.equal(cloud.syncStatus().repo, 'joao/dados-pitoquinha');
  } finally {
    for (const k of ['PITOQUINHA_SYNC_API', 'PITOQUINHA_SYNC_REPO', 'PITOQUINHA_SYNC_TOKEN']) delete process.env[k];
    srv.close();
  }
});

test('relatório: semana sem estudo não chama a IA; resposta estranha (JSON) usa o resumo pronto; texto bom é aceito', async () => {
  learner._reset();
  const empty = await weekly.report({ start: '2026-10-05', now: NOW, extra: {} });
  assert.equal(empty.by, 'pronto'); assert.match(empty.text, /ficou parada/);
  const start = '2026-11-09';
  process.env.GROQ_API_KEY = 'gsk_teste_1234567890abcdefghijklmn';
  let reply = '{"cards":[1,2]}';
  learner.recordAnswer('fisica', 'Óptica', true, { now: new Date('2026-11-10T15:00:00-03:00') });
  learner.recordAnswer('fisica', 'Óptica', true, { now: new Date('2026-11-03T15:00:00-03:00') });
  const m = mockFetch([['/models', () => new Response(JSON.stringify({ data: [{ id: 'llama-3.3-70b-versatile' }] }))], ['/chat/completions', () => new Response(JSON.stringify({ choices: [{ message: { content: reply } }] }))]]);
  try {
    const bad = await weekly.report({ start, now: NOW, extra: {} });
    assert.equal(bad.by, 'pronto');
    reply = 'Semana firme! Você estudou com constância e os acertos subiram. Foco agora: Óptica.';
    const good = await weekly.report({ start: '2026-11-02', now: NOW, extra: {} });
    assert.equal(good.by, 'ia'); assert.match(good.text, /Óptica/);
  } finally { m.restore(); delete process.env.GROQ_API_KEY; }
});
