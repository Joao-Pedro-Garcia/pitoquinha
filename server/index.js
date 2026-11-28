// PITOQUINHA — servidor. Node.js puro (sem framework), API + arquivos estáticos.
import http from 'node:http';
import https from 'node:https';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { loadEnv } from './core/env.js';
loadEnv();
const { PUBLIC_DIR, ROOT } = await import('./core/paths.js');
const { log, recentLogs, clearLogs } = await import('./core/logger.js');
const { bus, EVENTS } = await import('./core/events.js');
const { getSettings, updateSettings } = await import('./core/settings.js');
const { processInput, getRecentCommands } = await import('./brain/brain.js');
const { getPersonality, updatePersonality } = await import('./brain/personality.js');
const memory = await import('./modules/memory/memory.js');
const llm = await import('./brain/llm.js');
const tasks = await import('./modules/tasks/tasks.js');
const chats = await import('./core/chats.js');
const groq = await import('./brain/ai/groq.js');
const gemini = await import('./brain/ai/gemini.js');
const backups = await import('./core/auto-backup.js');
const tts = await import('./modules/voice/tts.js');
const vision = await import('./brain/vision.js');
const study = await import('./study/routes.js');
const jarvisKeys = await import('./core/jarvis-keys.js');
const users = await import('./core/users.js');
const notifier = await import('./study/notifier.js');
const cloud = await import('./core/cloud-sync.js');
const studyRoutes = await import('./study/routes.js');
const { runAs, currentUserId } = await import('./core/context.js');

const VERSION = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version;
const { internetStatus } = await import('./core/http-client.js');
const PORT = Number(process.env.PORT || 3001); // 3001: o JARVIS usa a 3000 e os dois podem ficar ligados juntos
const HOST = process.env.HOST || '127.0.0.1';
const TOKEN = process.env.PITOQUINHA_ACCESS_TOKEN || '';
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.ico': 'image/x-icon', '.woff2': 'font/woff2' };

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'X-Frame-Options': 'DENY',
  'Permissions-Policy': 'microphone=(self), camera=(self), geolocation=()',
  'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; media-src 'self' blob:; font-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'",
};

function send(res, status, body, headers = {}) {
  const isJson = typeof body !== 'string' && !Buffer.isBuffer(body);
  res.writeHead(status, { ...SECURITY_HEADERS, 'Content-Type': isJson ? MIME['.json'] : 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', ...headers });
  res.end(isJson ? JSON.stringify(body) : body);
}

async function readBody(req, limit = 64 * 1024) {
  // Só JSON: impede que formulários/requests "simples" de outros sites (CSRF) sejam aceitos.
  const type = String(req.headers['content-type'] || '');
  if (req.headers['content-length'] !== '0' && type && !type.startsWith('application/json')) {
    throw Object.assign(new Error('Content-Type deve ser application/json'), { status: 415 });
  }
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', (c) => { size += c.length; if (size > limit) { reject(Object.assign(new Error('Corpo muito grande'), { status: 413 })); req.destroy(); } else chunks.push(c); });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); } catch { reject(Object.assign(new Error('JSON inválido'), { status: 400 })); }
    });
    req.on('error', reject);
  });
}

/** Corpo binário (áudio), com limite de tamanho. */
function readRaw(req, limit) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', (c) => { size += c.length; if (size > limit) { reject(Object.assign(new Error('Áudio grande demais'), { status: 413 })); req.destroy(); } else chunks.push(c); });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

// Limite simples de requisições por IP (evita abuso e gastos com a API).
const hits = new Map();
setInterval(() => { // limpeza periódica (evita crescimento infinito do mapa)
  const now = Date.now();
  for (const [k, arr] of hits) if (!arr.length || now - arr[arr.length - 1] > 120000) hits.delete(k);
}, 60000).unref();
function rateLimited(ip, key, max, windowMs = 60000) {
  const k = `${ip}|${key}`;
  const now = Date.now();
  const arr = (hits.get(k) || []).filter((t) => now - t < windowMs);
  arr.push(now); hits.set(k, arr);
  return arr.length > max;
}

/**
 * Bloqueia requisições de outros sites (CSRF). Navegadores enviam Origin em
 * requisições cross-site; se existir, precisa ser o próprio host da Pitoquinha.
 */
export function sameOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return true; // apps/curl/mesma origem em GET
  // Pelo link do túnel (scripts/online.sh) o endereço público pode vir em X-Forwarded-Host.
  try { const h = new URL(origin).host; return h === req.headers.host || (!!req.headers['x-forwarded-host'] && h === req.headers['x-forwarded-host']); } catch { return false; }
}

function authorized(req, url) {
  if (!TOKEN) return true;
  const given = req.headers['x-pitoquinha-token'] || url.searchParams.get('token') || '';
  const a = Buffer.from(String(given)); const b = Buffer.from(TOKEN);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function serveStatic(req, res, url) {
  let p = decodeURIComponent(url.pathname);
  if (p === '/') p = '/index.html';
  const rootDir = PUBLIC_DIR;
  const file = path.normalize(path.join(rootDir, p));
  if (!file.startsWith(rootDir + path.sep)) return send(res, 403, 'Proibido');
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) return send(res, 404, 'Não encontrado');
    const ext = path.extname(file);
    const cache = 'no-cache'; // sempre revalida: evita misturar versões antigas e novas do app
    res.writeHead(200, { ...SECURITY_HEADERS, 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': cache, 'Content-Length': st.size });
    fs.createReadStream(file).pipe(res);
  });
}

// ---- SSE: eventos do servidor em tempo real para a interface ----
/** Processa uma mensagem do usuário dentro da sua conversa (memória da conversa + registro). */
async function runInput(body, onToken = null, media = null) {
  // Cada conversa tem a sua memória de sessão (a IA lembra o que foi dito nela).
  const chatId = chats.validId(body.chatId) ? body.chatId : chats.newId();
  const sessionKey = `chat-${chatId}`;
  const sess = memory.session(sessionKey);
  if (!sess.history.length) for (const h of chats.historyFor(chatId)) memory.pushHistory(sess, h.role, h.content);
  const out = await processInput(body.text, { sessionId: sessionKey, source: body.source === 'voice' ? 'voice' : 'text', onToken, media, method: typeof body.method === 'string' ? body.method : null });
  // A conversa salva guarda só a marca da mídia ("📷 imagem"), não a imagem.
  const chat = chats.append(chatId, media ? `${vision.mediaLabel(media)} ${String(body.text || '').trim()}`.trim() : String(body.text || '').trim(), out);
  return { ...out, chatId, chatTitle: chat?.title || null };
}

// Eventos em tempo real: o que acontece "como" uma pessoa (ex.: lembrete dela) só vai para ela.
const sseClients = new Set(); // { res, userId }
bus.on('*', (evt) => {
  const owner = currentUserId();
  const data = `data: ${JSON.stringify(evt)}\n\n`;
  for (const c of sseClients) if (!owner || c.userId === owner) c.res.write(data);
});
setInterval(() => { for (const c of sseClients) c.res.write(': ping\n\n'); }, 25000).unref();

// Só o administrador (quem instalou) mexe nas chaves da IA, nas contas e nos backups.
const ADMIN_ONLY = /^(\/api\/ai\/|\/api\/admin\/|\/api\/backups|\/api\/logs$)/;
const isHttps = (req) => req.socket.encrypted || String(req.headers['x-forwarded-proto'] || '').includes('https');

/** Entrar, criar conta, sair. Devolve true se tratou a rota. */
async function authRoutes(req, res, url, route, ip) {
  const withCookie = (status, body, token) => send(res, status, body, { 'Set-Cookie': token ? users.sessionCookie(token, { secure: isHttps(req) }) : users.clearCookie() });
  switch (route) {
    case 'GET /api/auth': {
      const me = users.userFromToken(users.tokenFromRequest(req));
      return send(res, 200, { hasUsers: users.hasUsers(), signupAllowed: users.signupAllowed(), me: users.publicUser(me) }), true;
    }
    case 'POST /api/auth/register': {
      if (rateLimited(ip, 'auth-new', 10)) return send(res, 429, { error: 'Muitas tentativas. Aguarde um minuto.' }), true;
      const body = await readBody(req);
      try { const r = users.register(body.name, body.pin); return withCookie(201, { user: r.user }, r.token), true; } catch (err) { return send(res, err.status || 400, { error: err.message }), true; }
    }
    case 'POST /api/auth/login': {
      if (rateLimited(ip, 'auth-login', 20)) return send(res, 429, { error: 'Muitas tentativas. Aguarde um minuto.' }), true;
      const body = await readBody(req);
      try { const r = users.login(String(body.name || ''), body.pin); return withCookie(200, { user: r.user }, r.token), true; } catch (err) { return send(res, err.status || 400, { error: err.message }), true; }
    }
    case 'POST /api/auth/logout': users.logout(users.tokenFromRequest(req)); return withCookie(200, { ok: true }, null), true;
    default: return false;
  }
}

/** Administrador: ver contas, nova senha, apagar, abrir/fechar cadastros. */
async function adminRoutes(req, res, url, route, me) {
  if (route === 'GET /api/admin/users') return send(res, 200, { users: users.listUsers(), signupAllowed: users.signupAllowed() }), true;
  if (route === 'GET /api/admin/overview') {
    // Só o resumo de quem permitiu (Configurações → "Compartilhar meu progresso"); conversas nunca.
    const out = [];
    for (const u of users.listUsers()) {
      const row = await runAs(u.id, async () => {
        const { getProfile } = await import('./study/profile.js');
        const p = getProfile();
        return u.id === me.id || p.shareProgress ? { ...u, shared: true, course: p.track, mainTarget: p.mainTarget, ...studyRoutes.progressSummary() } : { ...u, shared: false };
      });
      out.push(row);
    }
    return send(res, 200, { users: out, signupAllowed: users.signupAllowed(), cloud: cloud.syncStatus() }), true;
  }
  if (route === 'PUT /api/admin/signup') return send(res, 200, { signupAllowed: users.setSignup((await readBody(req)).allow) }), true;
  let m;
  if ((m = url.pathname.match(/^\/api\/admin\/users\/([0-9a-f-]{36})\/pin$/)) && req.method === 'POST') {
    try { return send(res, 200, users.resetPin(m[1], (await readBody(req)).pin)), true; } catch (err) { return send(res, err.status || 400, { error: err.message }), true; }
  }
  if ((m = url.pathname.match(/^\/api\/admin\/users\/([0-9a-f-]{36})$/)) && req.method === 'DELETE') {
    if (url.searchParams.get('confirm') !== 'true') return send(res, 400, { error: 'Confirmação necessária' }), true;
    try { users.removeUser(m[1], me.id); return send(res, 200, { ok: true }), true; } catch (err) { return send(res, err.status || 400, { error: err.message }), true; }
  }
  return false;
}

const CLIENT_LOG_CATEGORIES = new Set(['ouvido', 'voz', 'permissoes', 'interface', 'erro-cliente', 'cerebro', 'notificacoes', 'pwa', 'estudo', 'camera']);

async function api(req, res, url) {
  const ip = req.socket.remoteAddress;
  const route = `${req.method} ${url.pathname}`;

  if (route === 'GET /api/health') return send(res, 200, { ok: true, at: new Date().toISOString() });
  if (req.method !== 'GET' && !sameOrigin(req)) {
    log.warn('seguranca', `Requisição de outra origem bloqueada (${req.method} ${url.pathname})`);
    return send(res, 403, { error: 'Origem não permitida' });
  }
  if (!authorized(req, url)) { log.warn('seguranca', 'Token de acesso inválido'); return send(res, 401, { error: 'Token de acesso inválido' }); }
  if (url.pathname.startsWith('/api/auth')) { if (await authRoutes(req, res, url, route, ip)) return undefined; }

  // Depois que existe a primeira conta, tudo exige estar logado (cada pessoa só vê o que é dela).
  // Sem nenhuma conta ainda (instalação antiga ou testes), funciona como antes, com os dados em data/.
  const me = users.userFromToken(users.tokenFromRequest(req));
  if (users.hasUsers() && !me) return send(res, 401, { error: 'Entre na sua conta.', code: 'LOGIN' });
  if (me && ADMIN_ONLY.test(url.pathname) && me.role !== 'admin') return send(res, 403, { error: 'Só o administrador pode mexer nisso.' });
  if (me && url.pathname.startsWith('/api/admin/')) { if (await adminRoutes(req, res, url, route, me)) return undefined; return send(res, 404, { error: 'Rota não encontrada' }); }
  return me ? runAs(me.id, () => userApi(req, res, url, route, ip, me)) : userApi(req, res, url, route, ip, null);
}

async function userApi(req, res, url, route, ip, me) {
  switch (route) {
    case 'GET /api/status': {
      const ai = llm.status();
      const { load } = await import('./core/store.js');
      const saved = load('ai-online', {});
      // Chave salva que não abre mais = a chave de criptografia do servidor mudou: avisar o administrador.
      const keysLost = (!!saved.groq?.key && !groq.storedKey()) || (!!saved.gemini?.key && !gemini.storedKey());
      return send(res, 200, { me: users.publicUser(me), keysLost, llm: ai, vision: { ready: vision.visionReady(), gemini: gemini.configured(), groq: groq.groqProvider.configured() }, stt: groq.sttAvailable(), settings: getSettings(), personality: getPersonality(), recentCommands: getRecentCommands(), version: VERSION, serverTime: new Date().toISOString(), timezone: process.env.PITOQUINHA_TIMEZONE || 'America/Araguaina' });
    }
    case 'POST /api/input': {
      if (rateLimited(ip, 'input', 40)) return send(res, 429, { error: 'Muitas requisições. Aguarde um instante.' });
      return send(res, 200, await runInput(await readBody(req)));
    }
    // Pergunta com imagem(ns) ou vídeo (quadros + transcrição do áudio), até ~20 MB.
    case 'POST /api/input/media': {
      if (rateLimited(ip, 'media', 30)) return send(res, 429, { error: 'Muitos envios seguidos. Aguarde um instante.' });
      const body = await readBody(req, 22 * 1024 * 1024);
      let media;
      try { media = vision.cleanMedia(body.media); } catch (err) { return send(res, err.status || 400, { error: err.message }); }
      if (!media) return send(res, 400, { error: 'Anexe uma imagem ou um vídeo' });
      return send(res, 200, await runInput(body, null, media));
    }
    case 'POST /api/input/stream': {
      // Mesma coisa que /api/input, mas a resposta da IA chega aos pedaços (uma linha JSON por evento):
      // {"type":"token","text":"..."} … e no final {"type":"done","result":{…}}.
      if (rateLimited(ip, 'input', 40)) return send(res, 429, { error: 'Muitas requisições. Aguarde um instante.' });
      const body = await readBody(req);
      res.writeHead(200, { ...SECURITY_HEADERS, 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no' });
      const line = (o) => { if (!res.writableEnded) res.write(`${JSON.stringify(o)}\n`); };
      try {
        const result = await runInput(body, (delta) => line({ type: 'token', text: delta }));
        line({ type: 'done', result });
      } catch (err) {
        log.error('servidor', `Falha no processamento: ${err.message}`);
        line({ type: 'error', error: 'Erro interno ao processar o pedido.' });
      }
      res.end();
      return undefined;
    }
    case 'GET /api/chats': return send(res, 200, { chats: chats.list({ category: url.searchParams.get('category') || null, q: url.searchParams.get('q') || '' }), categories: chats.categoriesInUse() });
    case 'GET /api/events': {
      res.writeHead(200, { ...SECURITY_HEADERS, 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
      res.write(': conectado\n\n');
      const client = { res, userId: me?.id || null };
      sseClients.add(client);
      req.on('close', () => sseClients.delete(client));
      return undefined;
    }

    // ---- Memória ----
    case 'GET /api/memory': return send(res, 200, memory.list());
    case 'POST /api/memory': {
      const body = await readBody(req);
      try { return send(res, 201, memory.add(body.kind, body.text)); } catch (err) { return send(res, 400, { error: err.message }); }
    }
    case 'DELETE /api/memory': {
      if (url.searchParams.get('confirm') !== 'true') return send(res, 400, { error: 'Confirmação necessária' });
      memory.clearAll(); return send(res, 200, { ok: true });
    }

    // ---- Configurações / personalidade ----
    case 'GET /api/settings': return send(res, 200, getSettings());
    case 'PUT /api/settings': return send(res, 200, updateSettings(await readBody(req)));
    case 'GET /api/personality': return send(res, 200, getPersonality());
    case 'PUT /api/personality': return send(res, 200, updatePersonality(await readBody(req)));

    // ---- Tarefas ----
    case 'GET /api/tasks': return send(res, 200, { tasks: tasks.list({ includeDone: url.searchParams.get('all') === '1' }).map((t) => (t.repeat ? { ...t, repeatLabel: tasks.describeRepeat(t.repeat) } : t)), actions: Object.fromEntries(Object.entries(tasks.ACTIONS).map(([k, v]) => [k, v.label])) });
    case 'POST /api/tasks': {
      const body = await readBody(req);
      const action = tasks.ACTIONS[body.action] ? body.action : 'lembrete';
      const text = String(body.text || '').trim() || (action !== 'lembrete' ? tasks.ACTIONS[action].label : '');
      if (!text) return send(res, 400, { error: 'Texto obrigatório' });
      if (memory.detectSensitive(text)) return send(res, 400, { error: 'Isso parece conter dados sensíveis. Por segurança, não vou salvar.' });
      try {
        // Agenda: { repeat: { days: [0..6], time: 'HH:MM' }, action } → rotina que se repete
        if (body.repeat) {
          if (!Array.isArray(body.repeat.days) || !body.repeat.days.length || !tasks.validTime(body.repeat.time)) return send(res, 400, { error: 'Escolha os dias e um horário válido' });
          return send(res, 201, tasks.add(text, { repeat: body.repeat, action }));
        }
        return send(res, 201, tasks.add(text, body.dueAt ? { dueAt: body.dueAt, hasTime: !!body.hasTime, action } : { action }));
      } catch (err) { return send(res, err.status || 400, { error: err.message }); }
    }
    case 'GET /api/internet': return send(res, 200, await internetStatus({ force: url.searchParams.get('force') === '1' }));
    case 'GET /api/ai': return send(res, 200, await llm.refresh({ force: url.searchParams.get('force') === '1' }));
    // IA online gratuita (Groq): a chave entra, é testada e fica criptografada no servidor (nunca volta para a tela).
    case 'GET /api/ai/online': return send(res, 200, { configured: groq.groqProvider.configured(), source: groq.keySource(), model: groq.groqProvider.configured() ? groq.groqProvider.model() : null });
    case 'POST /api/ai/online': {
      if (rateLimited(ip, 'ai-key', 10)) return send(res, 429, { error: 'Muitas tentativas. Aguarde um instante.' });
      const body = await readBody(req);
      try {
        const r = await groq.saveKey(body.key);
        log.info('cerebro', `IA online (Groq) configurada · modelo ${r.model}`);
        return send(res, 200, { ok: true, model: r.model, status: await llm.refresh({ force: true }) });
      } catch (err) { return send(res, err.status || 400, { error: err.message }); }
    }
    // Visão gratuita de reserva (Google Gemini): mesma lógica da chave do Groq.
    case 'GET /api/ai/gemini': return send(res, 200, { configured: gemini.configured(), source: gemini.keySource(), model: gemini.configured() ? gemini.model() : null });
    case 'POST /api/ai/gemini': {
      if (rateLimited(ip, 'ai-key', 10)) return send(res, 429, { error: 'Muitas tentativas. Aguarde um instante.' });
      const body = await readBody(req);
      try { const r = await gemini.saveKey(body.key); log.info('cerebro', `Visão (Gemini) configurada · modelo ${r.model}`); return send(res, 200, { ok: true, model: r.model }); } catch (err) { return send(res, err.status || 400, { error: err.message }); }
    }
    // Reaproveita as chaves grátis (Groq/Gemini) já coladas no JARVIS deste celular (só LÊ; não mexe no JARVIS).
    case 'GET /api/ai/jarvis': return send(res, 200, jarvisKeys.find());
    case 'POST /api/ai/jarvis': {
      if (rateLimited(ip, 'ai-key', 10)) return send(res, 429, { error: 'Muitas tentativas. Aguarde um instante.' });
      try { return send(res, 200, { ...(await jarvisKeys.importKeys()), status: await llm.refresh({ force: true }) }); } catch (err) { return send(res, err.status || 400, { error: err.message }); }
    }
    case 'DELETE /api/ai/gemini': {
      if (url.searchParams.get('confirm') !== 'true') return send(res, 400, { error: 'Confirmação necessária' });
      gemini.removeKey();
      return send(res, 200, { ok: true });
    }
    case 'DELETE /api/ai/online': {
      if (url.searchParams.get('confirm') !== 'true') return send(res, 400, { error: 'Confirmação necessária' });
      groq.removeKey();
      log.info('cerebro', 'IA online (Groq) removida; voltando para a IA local');
      return send(res, 200, { ok: true, status: await llm.refresh({ force: true }) });
    }
    // Voz da Pitoquinha: texto → áudio (MP3 da voz neural ou WAV do eSpeak). 503 = o navegador usa a voz do celular.
    // Bom dia criativo ao acordar (IA online se responder rápido; senão frases próprias) + clima real.
    // Backup automático diário (sem as chaves) + restaurar com confirmação.
    case 'GET /api/backups': return send(res, 200, { backups: backups.listBackups(), external: backups.externalDir() });
    case 'POST /api/backups': {
      if (rateLimited(ip, 'backup', 10)) return send(res, 429, { error: 'Aguarde um instante.' });
      return send(res, 201, backups.makeBackup());
    }
    case 'POST /api/backups/restore': {
      if (url.searchParams.get('confirm') !== 'true') return send(res, 400, { error: 'Confirmação necessária' });
      const body = await readBody(req);
      try { return send(res, 200, backups.restoreBackup(body.name)); } catch (err) { return send(res, err.status || 500, { error: err.message }); }
    }
    // OUVIDO: transcrição Whisper no Groq (gratuita, mesma chave). Sem chave → 503 e o navegador usa o reconhecimento do Google.
    case 'GET /api/stt': return send(res, 200, { available: groq.sttAvailable(), provider: groq.sttAvailable() ? 'Groq Whisper' : null });
    case 'POST /api/stt': {
      if (rateLimited(ip, 'stt', 60)) return send(res, 429, { error: 'Muitas transcrições seguidas. Aguarde um instante.' });
      const type = String(req.headers['content-type'] || '');
      if (!/^(audio|video)\//.test(type)) return send(res, 415, { error: 'Envie o áudio (audio/webm, audio/ogg, audio/mp4 ou audio/wav) ou um vídeo' });
      const audio = await readRaw(req, 25 * 1024 * 1024); // vídeo: o Whisper transcreve o áudio dele
      if (audio.length < 1000) return send(res, 200, { text: '', reason: 'áudio curto demais' });
      try {
        const t0 = Date.now();
        const r = await groq.transcribe(audio, type);
        log.info('ouvido', `Transcrição Whisper: ${r.text ? `${r.text.length} caracteres` : 'vazia'} em ${Date.now() - t0} ms`);
        return send(res, 200, { text: r.text, model: r.model, ms: Date.now() - t0 });
      } catch (err) {
        const msg = err.code === 'NO_KEY' ? err.message : groq.groqProvider.friendlyError(err);
        log.warn('ouvido', `Transcrição Whisper falhou: ${msg}`);
        return send(res, err.status === 401 || err.status === 403 ? 401 : 503, { error: msg });
      }
    }
    case 'GET /api/tts': return send(res, 200, tts.ttsStatus());
    case 'GET /api/tts/test': return send(res, 200, await tts.testNeural({ voice: url.searchParams.get('voice') || undefined }));
    case 'POST /api/tts': {
      if (rateLimited(ip, 'tts', 240)) return send(res, 429, { error: 'Muitas falas seguidas. Aguarde um instante.' });
      const body = await readBody(req);
      try {
        const out = await tts.speakToAudio(body.text, { voice: body.voice, rate: body.rate, pitch: body.pitch, engine: body.engine });
        return send(res, 200, out.audio, { 'Content-Type': out.type, 'X-Voice-Engine': out.engine, 'Cache-Control': 'no-store' });
      } catch (err) { return send(res, err.status || 503, { error: err.message }); }
    }
    // ---- Logs / diagnóstico ----
    case 'GET /api/logs': return send(res, 200, { logs: recentLogs({ limit: Number(url.searchParams.get('limit')) || 200, category: url.searchParams.get('category') || undefined, level: url.searchParams.get('level') || undefined }) });
    case 'DELETE /api/logs': { if (url.searchParams.get('confirm') !== 'true') return send(res, 400, { error: 'Confirmação necessária' }); clearLogs(); return send(res, 200, { ok: true }); }
    case 'POST /api/logs/client': {
      if (rateLimited(ip, 'clientlog', 120)) return send(res, 429, { error: 'excesso de logs' });
      const body = await readBody(req, 8 * 1024);
      const cat = CLIENT_LOG_CATEGORIES.has(body.category) ? body.category : 'erro-cliente';
      const level = ['info', 'warn', 'error'].includes(body.level) ? body.level : 'info';
      log[level](cat, String(body.message || '').slice(0, 300));
      return send(res, 204, '');
    }
    default: break;
  }
  // ---- Estudos (questões, flashcards, plano, métodos, redação, perfil) ----
  const handled = await study.handle({ req, res, url, route, ip, send, readBody, rateLimited });
  if (handled !== false) return undefined;
  // rotas com parâmetro
  let m;
  if ((m = url.pathname.match(/^\/api\/chats\/([0-9a-f-]{36})$/))) {
    if (req.method === 'GET') { const c = chats.get(m[1]); return c ? send(res, 200, c) : send(res, 404, { error: 'Conversa não encontrada' }); }
    if (req.method === 'PATCH') { const c = chats.rename(m[1], (await readBody(req)).title); return c ? send(res, 200, c) : send(res, 400, { error: 'Título inválido' }); }
    if (req.method === 'DELETE') {
      if (url.searchParams.get('confirm') !== 'true') return send(res, 400, { error: 'Confirmação necessária' });
      return chats.remove(m[1]) ? send(res, 200, { ok: true }) : send(res, 404, { error: 'Conversa não encontrada' });
    }
  }
  if ((m = url.pathname.match(/^\/api\/memory\/([\w-]{36})$/))) {
    if (req.method === 'PATCH') { const item = memory.updateItem(m[1], await readBody(req)); return item ? send(res, 200, item) : send(res, 404, { error: 'Não encontrada' }); }
    if (req.method === 'DELETE') { const item = memory.remove(m[1]); return item ? send(res, 200, item) : send(res, 404, { error: 'Não encontrada' }); }
  }
  if ((m = url.pathname.match(/^\/api\/memory\/([\w-]{36})\/reveal$/)) && req.method === 'POST') {
    const body = await readBody(req);
    if (body.confirm !== true) return send(res, 400, { error: 'Confirmação necessária' });
    log.info('seguranca', 'Memória protegida revelada (após confirmação)');
    const text = memory.reveal(m[1]);
    return text ? send(res, 200, { text }) : send(res, 404, { error: 'Não encontrada' });
  }
  if ((m = url.pathname.match(/^\/api\/tasks\/([\w-]{36})$/)) && req.method === 'PATCH') {
    const body = await readBody(req);
    const id = m[1];
    if (!tasks.get(id)) return send(res, 404, { error: 'Não encontrada' });
    const out = body.action === 'done' ? tasks.complete(id) : body.action === 'cancel' ? tasks.cancel(id) : body.action === 'reopen' ? memory.updateItem(id, { status: 'pending' })
      : body.action === 'postpone' && body.dueAt ? tasks.postpone(id, new Date(body.dueAt), !!body.hasTime) : body.action === 'edit' && body.text ? tasks.edit(id, String(body.text)) : null;
    return out ? send(res, 200, out) : send(res, 400, { error: 'Ação inválida' });
  }
  return send(res, 404, { error: 'Rota não encontrada' });
}

async function handler(req, res) {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  try {
    if (url.pathname.startsWith('/api/')) return await api(req, res, url);
    if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'Método não permitido');
    return serveStatic(req, res, url);
  } catch (err) {
    log.error('servidor', `${req.method} ${url.pathname}: ${err.message}`);
    if (!res.headersSent) send(res, err.status || 500, { error: err.status ? err.message : 'Erro interno' });
  }
}

export function createServer() {
  const key = process.env.HTTPS_KEY && path.resolve(ROOT, process.env.HTTPS_KEY);
  const cert = process.env.HTTPS_CERT && path.resolve(ROOT, process.env.HTTPS_CERT);
  if (key && cert && fs.existsSync(key) && fs.existsSync(cert)) {
    return { server: https.createServer({ key: fs.readFileSync(key), cert: fs.readFileSync(cert) }, handler), protocol: 'https' };
  }
  return { server: http.createServer(handler), protocol: 'http' };
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(ROOT, 'server', 'index.js')) {
  const { server, protocol } = createServer();
  // Cópia na nuvem (GitHub): restaura antes de começar, se o servidor acordou sem dados.
  if (cloud.enabled()) { await cloud.restoreOnBoot(); cloud.start(); }
  // Lembretes da agenda + lembrete diário + aviso do relatório: para cada pessoa, com as coisas dela.
  const everyone = async (fn) => {
    if (!users.hasUsers()) return fn();
    for (const u of users.listUsers()) await runAs(u.id, fn);
  };
  setInterval(() => {
    everyone(async () => {
      for (const t of tasks.checkDue()) await notifier.reminderPush(t);
    }).catch((err) => log.error('tarefas', err.message));
  }, Number(process.env.PITOQUINHA_REMINDER_INTERVAL_MS) || 20000).unref();
  setInterval(() => { everyone(() => notifier.tick()).catch((err) => log.error('notificacoes', err.message)); }, 60000).unref();
  backups.startDailyBackup();
  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      console.error(`\n  A porta ${PORT} já está em uso (uma Pitoquinha antiga em outra sessão do Termux?).\n  Desligue com:  pkill -f "pitoquinha/server/index.js"   e ligue de novo com:  pitoquinha\n`);
      process.exit(1);
    }
    throw err;
  });
  server.listen(PORT, HOST, async () => {
    bus.emitEvent(EVENTS.ASSISTANT_STARTED, {});
    const ai = await llm.refresh({ force: true }).catch(() => llm.status());
    const aiText = ai.configured ? `${ai.state} — ${ai.providerName} · ${ai.model}` : 'IA ainda não conectada — cole a chave grátis do Groq/Gemini em Configurações';
    log.info('sistema', `Pitoquinha online (v${VERSION}) em ${protocol}://${HOST}:${PORT} · ${aiText}`);
    console.log(`\n  Pitoquinha online (v${VERSION}) → ${protocol}://${HOST === '0.0.0.0' ? 'localhost' : HOST}:${PORT}\n  ${aiText}\n`);
  });
  const stop = async () => {
    bus.emitEvent(EVENTS.ASSISTANT_STOPPED, {}); log.info('sistema', 'Encerrando a Pitoquinha');
    await cloud.flushNow().catch(() => {}); // servidor grátis "dormindo": não perde a última mudança
    server.close(() => process.exit(0)); setTimeout(() => process.exit(0), 1500).unref();
  };
  process.on('SIGINT', stop); process.on('SIGTERM', stop);
}
