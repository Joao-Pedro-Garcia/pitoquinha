// Ambiente isolado de testes: diretório de dados temporário, sem internet.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export function setupTestEnv(name) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `pitoquinha-${name}-`));
  process.env.PITOQUINHA_DATA_DIR = dir;
  process.env.PITOQUINHA_LOG_CONSOLE = '0';
  process.env.PITOQUINHA_TIMEZONE = 'America/Araguaina';
  process.env.PITOQUINHA_AUTOTUNE = '0'; // o ajuste automático de núcleos é testado à parte
  for (const k of ['ANTHROPIC_API_KEY', 'AI_PROVIDER', 'AI_API_KEY', 'AI_MODEL', 'AI_BASE_URL', 'PITOQUINHA_ACCESS_TOKEN', 'PITOQUINHA_SECRET_KEY']) delete process.env[k];
  return dir;
}

/** Substitui o fetch global por respostas roteadas por URL (testes de rede). */
export function mockFetch(routes) {
  const original = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, opts = {}) => {
    calls.push(String(url));
    for (const [pattern, handler] of routes) {
      if (String(url).includes(pattern)) return handler(url, opts);
    }
    throw new TypeError('fetch failed (sem rota simulada)');
  };
  return { calls, restore: () => { globalThis.fetch = original; } };
}
export const jsonResponse = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { 'content-type': 'application/json' } });
export const textResponse = (txt, status = 200) => new Response(txt, { status });
