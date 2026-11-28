// CONTAS: cada pessoa com os seus dados; primeiro acesso respondido UMA vez e salvo;
// chaves da IA, contas e backups só para o administrador; dados antigos não se perdem.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { setupTestEnv } from './helpers/setup.js';

const dir = setupTestEnv('accounts');
// Instalação antiga (sem contas): perfil e progresso soltos em data/ — devem virar do administrador.
fs.writeFileSync(path.join(dir, 'profile.json'), JSON.stringify({ studentName: 'Dono', onboarded: true, track: 'medicina' }));
fs.writeFileSync(path.join(dir, 'learner.json'), JSON.stringify({ priors: {}, quizAnswers: [], methods: {}, topics: {}, sessions: [], days: { '2026-11-27': { min: 50, q: 10, ok: 7 } } }));

const { createServer } = await import('../server/index.js');
let server; let base;
before(async () => { ({ server } = createServer()); await new Promise((r) => server.listen(0, '127.0.0.1', r)); base = `http://127.0.0.1:${server.address().port}`; });
after(() => server.close());

/** Navegador simples com cookie. */
function browser() {
  let cookie = '';
  const call = async (method, url, body) => {
    const res = await fetch(base + url, { method, headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(cookie ? { Cookie: cookie } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const set = res.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0].endsWith('=') ? '' : set.split(';')[0];
    let data = null; try { data = await res.json(); } catch {}
    return { status: res.status, data, setCookie: set };
  };
  return { get: (u) => call('GET', u), post: (u, b = {}) => call('POST', u, b), put: (u, b) => call('PUT', u, b), del: (u) => call('DELETE', u), cookie: () => cookie };
}

const admin = browser(); const helena = browser(); const stranger = browser();
let helenaId;

test('sem contas: a primeira conta criada é a do administrador e recebe os dados antigos', async () => {
  const a = await admin.get('/api/auth');
  assert.equal(a.data.hasUsers, false);
  assert.equal(a.data.users, undefined, 'nunca lista os nomes das contas');
  const r = await admin.post('/api/auth/register', { name: 'João', pin: '1234' });
  assert.equal(r.status, 201);
  assert.equal(r.data.user.role, 'admin');
  assert.match(r.setCookie, /HttpOnly/); assert.match(r.setCookie, /SameSite=Strict/);
  const p = await admin.get('/api/profile');
  assert.equal(p.data.studentName, 'Dono');
  assert.equal(p.data.onboarded, false, 'versão antiga: as perguntas aparecem UMA vez de novo (pedido do usuário)');
  assert.equal(p.data.track, 'medicina', 'as respostas antigas vêm preenchidas');
  await admin.put('/api/profile', { onboarded: true });
  assert.equal((await admin.get('/api/profile')).data.onboarded, true, 'depois de responder, nunca mais');
  const st = await admin.get('/api/study/dashboard');
  assert.equal(st.data.streak.week.find((d) => d.date === '2026-11-27')?.q, 10, 'o progresso antigo continua');
  assert.ok(fs.existsSync(path.join(dir, 'backups', 'antes-das-contas', 'profile.json')), 'original guardado');
});

test('depois da primeira conta, nada funciona sem entrar', async () => {
  const r = await stranger.get('/api/profile');
  assert.equal(r.status, 401);
  assert.equal(r.data.code, 'LOGIN');
  assert.equal((await stranger.get('/api/health')).status, 200);
});

test('outra pessoa cria a conta: é estudante, começa do zero e responde o primeiro acesso UMA vez', async () => {
  const r = await helena.post('/api/auth/register', { name: 'Helena', pin: '4321' });
  assert.equal(r.data.user.role, 'student');
  helenaId = r.data.user.id;
  let p = await helena.get('/api/profile');
  assert.equal(p.data.onboarded, false);
  assert.equal(p.data.mainTarget, 'uft', 'UFT é a prova principal por padrão');
  await helena.put('/api/profile', { studentName: 'Helena', track: 'medicina', mainTarget: 'uft', onboarded: true });
  // "fecha e abre o app": novo login no mesmo aparelho mantém tudo
  const again = browser();
  await again.post('/api/auth/login', { name: 'helena', pin: '4321' });
  p = await again.get('/api/profile');
  assert.equal(p.data.onboarded, true);
  assert.equal(p.data.studentName, 'Helena');
});

test('os dados de uma pessoa nunca aparecem para a outra', async () => {
  await helena.post('/api/cards', { front: 'Pergunta da Helena?', back: 'Resposta.' });
  await helena.post('/api/sessions', { method: 'feynman', subject: 'biologia', minutes: 30, rating: 5 });
  const mine = await helena.get('/api/cards');
  assert.equal(mine.data.cards.length, 1);
  const adm = await admin.get('/api/cards');
  assert.ok(!adm.data.cards.some((c) => /Helena/.test(c.front)));
  assert.equal((await admin.get('/api/methods')).data.totalSessions, 0);
  assert.equal((await helena.get('/api/methods')).data.totalSessions, 1);
  assert.equal((await admin.get('/api/profile')).data.studentName, 'Dono');
  assert.ok(fs.existsSync(path.join(dir, 'users', helenaId, 'flashcards.json')));
});

test('estudante NÃO vê nem muda chaves da IA, contas ou backups', async () => {
  for (const [m, u] of [['get', '/api/ai/online'], ['post', '/api/ai/online'], ['get', '/api/ai/jarvis'], ['get', '/api/admin/users'], ['get', '/api/backups'], ['get', '/api/logs']]) {
    const r = await helena[m](u, {});
    assert.equal(r.status, 403, `${m} ${u}`);
  }
  assert.equal((await admin.get('/api/admin/users')).data.users.length, 2);
});

test('painel do administrador: só vê o resumo de quem PERMITIU (e nunca as conversas)', async () => {
  let r = await admin.get('/api/admin/overview');
  let h = r.data.users.find((u) => u.id === helenaId);
  assert.equal(h.shared, false);
  assert.equal(h.weekMinutes, undefined);
  await helena.put('/api/profile', { shareProgress: true });
  r = await admin.get('/api/admin/overview');
  h = r.data.users.find((u) => u.id === helenaId);
  assert.equal(h.shared, true);
  assert.equal(h.weekMinutes, 30);
  assert.ok(!JSON.stringify(r.data).includes('Pergunta da Helena'), 'conteúdo dela não aparece');
  assert.equal((await helena.get('/api/admin/overview')).status, 403);
});

test('senha errada: recusa sem dizer se o nome existe; 5 erros → espera', async () => {
  const x = browser();
  const r1 = await x.post('/api/auth/login', { name: 'Ninguém', pin: '0000' });
  const r2 = await x.post('/api/auth/login', { name: 'Helena', pin: '0000' });
  assert.equal(r1.status, 401); assert.equal(r2.status, 401);
  assert.equal(r1.data.error, r2.data.error);
  for (let i = 0; i < 4; i++) await x.post('/api/auth/login', { name: 'Helena', pin: '0000' });
  const locked = await x.post('/api/auth/login', { name: 'Helena', pin: '4321' });
  assert.equal(locked.status, 429);
});

test('administrador troca a senha de quem esqueceu (e desconecta os aparelhos dela)', async () => {
  const r = await admin.post(`/api/admin/users/${helenaId}/pin`, { pin: '9999' });
  assert.equal(r.status, 200);
  assert.equal((await helena.get('/api/profile')).status, 401, 'sessão antiga encerrada');
  const ok = await helena.post('/api/auth/login', { name: 'Helena', pin: '9999' });
  assert.equal(ok.status, 200);
});

test('nome repetido, senha fraca e cadastro fechado são recusados', async () => {
  const x = browser();
  assert.equal((await x.post('/api/auth/register', { name: 'helena', pin: '1111' })).status, 409);
  assert.equal((await x.post('/api/auth/register', { name: 'Maria', pin: '12' })).status, 400);
  await admin.put('/api/admin/signup', { allow: false });
  assert.equal((await x.post('/api/auth/register', { name: 'Maria', pin: '1111' })).status, 403);
  await admin.put('/api/admin/signup', { allow: true });
});

test('backup guarda os dados de cada pessoa', async () => {
  const r = await admin.post('/api/backups');
  assert.equal(r.status, 201);
  const zlib = await import('node:zlib');
  const bundle = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(dir, 'backups', 'auto', r.data.name))).toString());
  assert.ok(Object.keys(bundle.files).some((f) => f === `users/${helenaId}/flashcards.json`));
  assert.ok(!Object.keys(bundle.files).includes('ai-online.json'), 'sem as chaves');
});

test('apagar conta: só o administrador, com confirmação; os dados vão para o backup', async () => {
  assert.equal((await admin.del(`/api/admin/users/${helenaId}`)).status, 400);
  assert.equal((await admin.del(`/api/admin/users/${helenaId}?confirm=true`)).status, 200);
  assert.ok(!fs.existsSync(path.join(dir, 'users', helenaId)));
  assert.ok(fs.readdirSync(path.join(dir, 'backups', 'contas-apagadas')).some((d) => d.startsWith('Helena')));
  assert.equal((await helena.get('/api/profile')).status, 401);
});

test('sair da conta apaga o cookie', async () => {
  const r = await admin.post('/api/auth/logout');
  assert.match(r.setCookie, /Max-Age=0/);
  assert.equal((await admin.get('/api/profile')).status, 401);
});
