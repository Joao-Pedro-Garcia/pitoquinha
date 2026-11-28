// CONTAS — cada pessoa entra com o nome + uma senha de 4 a 8 números (PIN). Tudo dela
// (perfil, respostas do primeiro acesso, progresso, dias de estudo, flashcards, conversas)
// fica na pasta dela (data/users/<id>/) e nunca se mistura com o dos outros.
// A PRIMEIRA conta criada no aparelho é a do ADMINISTRADOR: só ela vê e muda as chaves da IA,
// as contas das outras pessoas e os backups. Quem entra uma vez fica conectado (cookie de 1 ano).
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { load, save, userDir, USER_FILES, clearCache } from './store.js';
import { DATA_DIR } from './paths.js';
import { log } from './logger.js';

const FILE = 'users';
const db = () => load(FILE, { users: [], sessions: {}, allowSignup: true });
const commit = (d) => save(FILE, d);
const SESSION_DAYS = 365;
export const COOKIE = 'pito_sess';

const hashPin = (pin, salt) => crypto.scryptSync(String(pin), salt, 32).toString('hex');
const tokenHash = (t) => crypto.createHash('sha256').update(String(t)).digest('hex');
const cleanName = (n) => String(n ?? '').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 30);
const err = (msg, status = 400) => Object.assign(new Error(msg), { status });

export const publicUser = (u) => (u ? { id: u.id, name: u.name, role: u.role, createdAt: u.createdAt, lastLoginAt: u.lastLoginAt || null } : null);
export const hasUsers = () => db().users.length > 0;
export const listUsers = () => db().users.map(publicUser);
export const getUser = (id) => db().users.find((u) => u.id === id) || null;
export const isAdmin = (id) => getUser(id)?.role === 'admin';
export const signupAllowed = () => !hasUsers() || db().allowSignup !== false;

export function setSignup(allow) { const d = db(); d.allowSignup = !!allow; commit(d); return d.allowSignup; }

function validPin(pin) { return /^\d{4,8}$/.test(String(pin ?? '')); }

/** Cria a conta (a primeira é a do administrador) e já entra. */
export function register(name, pin) {
  const n = cleanName(name);
  if (n.length < 2) throw err('Digite seu nome (pelo menos 2 letras).');
  if (!validPin(pin)) throw err('A senha precisa ter de 4 a 8 números.');
  const d = db();
  if (d.users.length && d.allowSignup === false) throw err('Novas contas estão fechadas. Peça ao administrador.', 403);
  if (d.users.some((u) => u.name.toLowerCase() === n.toLowerCase())) throw err('Já existe alguém com esse nome. Use outro (ex.: com o sobrenome).', 409);
  if (d.users.length >= 50) throw err('Limite de contas neste aparelho atingido.', 403);
  const salt = crypto.randomBytes(16).toString('hex');
  const user = { id: crypto.randomUUID(), name: n, salt, hash: hashPin(pin, salt), role: d.users.length ? 'student' : 'admin', createdAt: new Date().toISOString(), fails: 0, lockedUntil: 0 };
  d.users.push(user);
  commit(d);
  fs.mkdirSync(userDir(user.id), { recursive: true });
  if (user.role === 'admin') adoptLegacyData(user.id);
  log.info('seguranca', `Conta criada (${user.role === 'admin' ? 'administrador' : 'estudante'})`);
  return { user: publicUser(user), token: newSession(user.id) };
}

/** Entrar: 5 senhas erradas seguidas → espera 5 minutos. */
export function login(name, pin) {
  const d = db();
  const n = cleanName(name).toLowerCase();
  const u = d.users.find((x) => x.name.toLowerCase() === n);
  if (!u) throw err('Nome ou senha errados.', 401); // não revela quais nomes existem
  if (u.lockedUntil && Date.now() < u.lockedUntil) throw err(`Muitas tentativas. Tente de novo em ${Math.ceil((u.lockedUntil - Date.now()) / 60000)} min.`, 429);
  const given = Buffer.from(hashPin(pin, u.salt), 'hex');
  const ok = validPin(pin) && crypto.timingSafeEqual(given, Buffer.from(u.hash, 'hex'));
  if (!ok) {
    u.fails = (u.fails || 0) + 1;
    if (u.fails >= 5) { u.lockedUntil = Date.now() + 5 * 60000; u.fails = 0; }
    commit(d);
    log.warn('seguranca', 'Senha errada ao entrar');
    throw err('Nome ou senha errados.', 401);
  }
  u.fails = 0; u.lockedUntil = 0; u.lastLoginAt = new Date().toISOString();
  commit(d);
  return { user: publicUser(u), token: newSession(u.id) };
}

function newSession(userId) {
  const token = crypto.randomBytes(32).toString('base64url');
  const d = db();
  d.sessions[tokenHash(token)] = { userId, createdAt: new Date().toISOString() };
  // limpa sessões vencidas
  for (const [k, s] of Object.entries(d.sessions)) if (Date.now() - Date.parse(s.createdAt) > SESSION_DAYS * 86400000 || !d.users.some((u) => u.id === s.userId)) delete d.sessions[k];
  commit(d);
  return token;
}

/** Token do cookie → pessoa (ou null). */
export function userFromToken(token) {
  if (!token) return null;
  const s = db().sessions[tokenHash(token)];
  if (!s || Date.now() - Date.parse(s.createdAt) > SESSION_DAYS * 86400000) return null;
  return getUser(s.userId);
}

export function logout(token) { const d = db(); delete d.sessions[tokenHash(token)]; commit(d); }

/** Administrador: nova senha para alguém que esqueceu. */
export function resetPin(userId, pin) {
  if (!validPin(pin)) throw err('A senha precisa ter de 4 a 8 números.');
  const d = db();
  const u = d.users.find((x) => x.id === userId);
  if (!u) throw err('Conta não encontrada.', 404);
  u.salt = crypto.randomBytes(16).toString('hex'); u.hash = hashPin(pin, u.salt); u.fails = 0; u.lockedUntil = 0;
  for (const [k, s] of Object.entries(d.sessions)) if (s.userId === userId) delete d.sessions[k]; // sai dos aparelhos
  commit(d);
  return publicUser(u);
}

/** Administrador: apagar uma conta. Os dados vão para data/backups/contas-apagadas (não somem). */
export function removeUser(userId, byId) {
  const d = db();
  const u = d.users.find((x) => x.id === userId);
  if (!u) throw err('Conta não encontrada.', 404);
  if (u.role === 'admin') throw err('A conta do administrador não pode ser apagada.', 403);
  if (userId === byId) throw err('Você não pode apagar a própria conta.', 403);
  d.users = d.users.filter((x) => x.id !== userId);
  for (const [k, s] of Object.entries(d.sessions)) if (s.userId === userId) delete d.sessions[k];
  commit(d);
  const src = userDir(userId);
  if (fs.existsSync(src)) {
    const dest = path.join(DATA_DIR, 'backups', 'contas-apagadas', `${u.name.replace(/[^\w-]+/g, '_')}-${new Date().toISOString().replace(/[:.]/g, '-')}`);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.renameSync(src, dest);
  }
  clearCache();
  return true;
}

/**
 * Quem já usava a Pitoquinha antes das contas: os dados (perfil, progresso…) que estavam
 * soltos em data/ passam a ser do administrador. Copia primeiro e guarda os originais em
 * data/backups/antes-das-contas/ — nada se perde.
 */
export function adoptLegacyData(adminId) {
  const moved = [];
  const keep = path.join(DATA_DIR, 'backups', 'antes-das-contas');
  for (const base of USER_FILES) {
    const src = path.join(DATA_DIR, `${base}.json`);
    if (!fs.existsSync(src)) continue;
    const dest = path.join(userDir(adminId), `${base}.json`);
    if (!fs.existsSync(dest)) fs.copyFileSync(src, dest);
    fs.mkdirSync(keep, { recursive: true });
    fs.renameSync(src, path.join(keep, `${base}.json`));
    moved.push(base);
  }
  if (moved.length) { clearCache(); log.info('sistema', `Dados de antes das contas passaram para o administrador (${moved.length} arquivo(s))`); }
  return moved;
}

/** Lê o cookie da sessão. */
export function tokenFromRequest(req) {
  const m = String(req.headers.cookie || '').match(new RegExp(`(?:^|;\\s*)${COOKIE}=([\\w-]+)`));
  return m ? m[1] : '';
}
export function sessionCookie(token, { secure = false } = {}) {
  return `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${SESSION_DAYS * 86400}${secure ? '; Secure' : ''}`;
}
export const clearCookie = () => `${COOKIE}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0`;
