// CÓPIA NA NUVEM (GitHub) — para quando a Pitoquinha roda num servidor grátis em vez do celular.
// Servidores grátis costumam APAGAR os arquivos quando reiniciam ou "dormem". Então todos os dados
// (contas e, de cada pessoa, perfil, progresso, flashcards, redações…) são guardados num único
// arquivo compactado dentro de um repositório PRIVADO do GitHub do administrador:
//   • ao ligar: se a pasta data/ estiver vazia, baixa a última cópia e restaura;
//   • depois de cada mudança: espera 20 s sem mudanças e envia (um envio junta várias mudanças);
//   • ao desligar (SIGTERM): envia o que faltar.
// Configuração (variáveis de ambiente do servidor):
//   PITOQUINHA_SYNC_REPO=usuario/repositorio-privado   PITOQUINHA_SYNC_TOKEN=token do GitHub
//   PITOQUINHA_SYNC_PATH=pitoquinha-dados.json.gz (opcional)   PITOQUINHA_SYNC_BRANCH=main (opcional)
// As chaves da IA só entram na cópia se PITOQUINHA_SECRET_KEY estiver definida (senão não daria
// para decifrá-las depois de reiniciar); prefira GROQ_API_KEY/GEMINI_API_KEY no servidor.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { DATA_DIR } from './paths.js';
import { onSave, clearCache } from './store.js';
import { hasEnvSecret } from './secrets.js';
import { log } from './logger.js';

const API = () => (process.env.PITOQUINHA_SYNC_API || 'https://api.github.com').replace(/\/$/, '');
const cfg = () => ({ repo: process.env.PITOQUINHA_SYNC_REPO || '', token: process.env.PITOQUINHA_SYNC_TOKEN || '', file: process.env.PITOQUINHA_SYNC_PATH || 'pitoquinha-dados.json.gz', branch: process.env.PITOQUINHA_SYNC_BRANCH || '' });
export const enabled = () => /^[\w.-]+\/[\w.-]+$/.test(cfg().repo) && !!cfg().token;

const status = { lastPushAt: null, lastPullAt: null, lastError: null, pending: false };
export const syncStatus = () => ({ enabled: enabled(), repo: enabled() ? cfg().repo : null, ...status });

/** Arquivos que vão para a nuvem (tudo de data/ e data/users/, menos logs, backups e — sem chave fixa — as chaves). */
export function collect() {
  const files = {};
  const skip = new Set(hasEnvSecret() ? [] : ['ai-online.json']);
  for (const f of fs.existsSync(DATA_DIR) ? fs.readdirSync(DATA_DIR) : []) {
    if (/^[\w-]+\.json$/.test(f) && !skip.has(f) && fs.statSync(path.join(DATA_DIR, f)).isFile()) files[f] = fs.readFileSync(path.join(DATA_DIR, f), 'utf8');
  }
  const udir = path.join(DATA_DIR, 'users');
  if (fs.existsSync(udir)) for (const u of fs.readdirSync(udir).filter((x) => /^[0-9a-f-]{36}$/.test(x))) {
    for (const f of fs.readdirSync(path.join(udir, u)).filter((x) => /^[\w-]+\.json$/.test(x))) files[`users/${u}/${f}`] = fs.readFileSync(path.join(udir, u, f), 'utf8');
  }
  return files;
}

export function pack() { return zlib.gzipSync(Buffer.from(JSON.stringify({ app: 'PITOQUINHA', version: 1, at: new Date().toISOString(), files: collect() }))); }

export function unpack(buf) {
  const bundle = JSON.parse(zlib.gunzipSync(buf).toString('utf8'));
  if (bundle?.app !== 'PITOQUINHA' || typeof bundle.files !== 'object') throw new Error('cópia da nuvem danificada');
  let n = 0;
  for (const [f, c] of Object.entries(bundle.files)) {
    if (!/^(users\/[0-9a-f-]{36}\/)?[\w-]+\.json$/.test(f) || typeof c !== 'string') continue;
    JSON.parse(c);
    const dest = path.join(DATA_DIR, f);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, c); n++;
  }
  clearCache();
  return n;
}

async function gh(method, url, body, accept = 'application/vnd.github+json') {
  const res = await fetch(`${API()}${url}`, { method, headers: { Authorization: `Bearer ${cfg().token}`, Accept: accept, 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'pitoquinha', ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return res;
}
const contentsUrl = () => `/repos/${cfg().repo}/contents/${encodeURIComponent(cfg().file)}${cfg().branch ? `?ref=${encodeURIComponent(cfg().branch)}` : ''}`;

let remoteSha = null;
/** Baixa a cópia da nuvem. Devolve o Buffer ou null (ainda não existe). */
export async function pull() {
  const meta = await gh('GET', contentsUrl());
  if (meta.status === 404) { remoteSha = null; return null; }
  if (!meta.ok) throw new Error(`GitHub respondeu ${meta.status}${meta.status === 401 ? ' (token inválido)' : ''}`);
  remoteSha = (await meta.json()).sha || null;
  const raw = await gh('GET', contentsUrl(), null, 'application/vnd.github.raw');
  if (!raw.ok) throw new Error(`GitHub respondeu ${raw.status} ao baixar`);
  status.lastPullAt = new Date().toISOString();
  return Buffer.from(await raw.arrayBuffer());
}

/** Envia a cópia atual (cria ou atualiza o arquivo). */
export async function push() {
  if (!enabled()) return false;
  const send = async () => gh('PUT', `/repos/${cfg().repo}/contents/${encodeURIComponent(cfg().file)}`, { message: `Pitoquinha: dados ${new Date().toISOString()}`, content: pack().toString('base64'), ...(remoteSha ? { sha: remoteSha } : {}), ...(cfg().branch ? { branch: cfg().branch } : {}) });
  let res = await send();
  if (res.status === 409 || res.status === 422) { // sha desatualizado: pega o atual e tenta de novo
    const meta = await gh('GET', contentsUrl());
    remoteSha = meta.ok ? (await meta.json()).sha : null;
    res = await send();
  }
  if (!res.ok) throw new Error(`GitHub respondeu ${res.status} ao enviar`);
  remoteSha = (await res.json()).content?.sha || remoteSha;
  status.lastPushAt = new Date().toISOString(); status.lastError = null; status.pending = false;
  return true;
}

/** Ao ligar o servidor: se não há dados locais, restaura da nuvem. */
export async function restoreOnBoot() {
  if (!enabled()) return { restored: 0 };
  try {
    const buf = await pull();
    const hasLocal = fs.existsSync(path.join(DATA_DIR, 'users.json'));
    if (!buf) { log.info('sistema', 'Nuvem: ainda não há cópia (será criada na primeira mudança)'); return { restored: 0 }; }
    if (hasLocal) { log.info('sistema', 'Nuvem: já há dados locais; mantidos (a nuvem será atualizada)'); return { restored: 0 }; }
    const n = unpack(buf);
    log.info('sistema', `Nuvem: ${n} arquivo(s) restaurado(s) do GitHub`);
    return { restored: n };
  } catch (err) { status.lastError = err.message; log.error('sistema', `Nuvem: não consegui restaurar (${err.message})`); return { restored: 0, error: err.message }; }
}

let timer = null; let running = null;
async function flush() {
  timer = null;
  if (running) { schedule(); return; }
  running = push().catch((err) => { status.lastError = err.message; log.warn('sistema', `Nuvem: envio falhou (${err.message}); tento de novo depois`); schedule(60000); }).finally(() => { running = null; });
  await running;
}
function schedule(ms = 20000) { status.pending = true; clearTimeout(timer); timer = setTimeout(flush, ms); timer.unref?.(); }

/** Liga o envio automático depois de cada gravação. */
export function start() {
  if (!enabled()) return false;
  onSave((p) => { if (!p.includes(`${path.sep}backups${path.sep}`) && !p.endsWith(`${path.sep}vapid.json.tmp`)) schedule(); });
  return true;
}

/** Ao desligar: envia o que estiver pendente (até 8 s). */
export async function flushNow() {
  if (!enabled() || !status.pending) return;
  clearTimeout(timer);
  await Promise.race([push().catch(() => {}), new Promise((r) => setTimeout(r, 8000))]);
}
