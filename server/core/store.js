// Armazenamento JSON simples com escrita atômica (sem banco de dados externo).
import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR } from './paths.js';
import { currentUserId } from './context.js';

const cache = new Map();
const listeners = new Set();
/** Avisa quando algo foi gravado (usado pela cópia na nuvem). */
export const onSave = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };

/**
 * Arquivos de CADA PESSOA (perfil, progresso, flashcards, conversas…): ficam em
 * data/users/<id>/. Os do aparelho (chaves da IA, contas) ficam em data/.
 * Sem pessoa logada (testes, versão antiga) usa data/ direto.
 */
export const USER_FILES = new Set(['profile', 'learner', 'flashcards', 'questions', 'essays', 'plan', 'memory', 'chats', 'conversations', 'personality', 'settings', 'goals', 'exams', 'weekly', 'official', 'notify', 'push']);
export const userDir = (id) => path.join(DATA_DIR, 'users', id);

export function filePath(name) {
  const base = name.endsWith('.json') ? name.slice(0, -5) : name;
  const uid = currentUserId();
  return path.join(uid && USER_FILES.has(base) ? userDir(uid) : DATA_DIR, `${base}.json`);
}

export function load(name, fallback) {
  const p = filePath(name);
  if (cache.has(p)) return cache.get(p);
  let value = structuredClone(fallback);
  try {
    if (fs.existsSync(p)) value = { ...structuredClone(fallback), ...JSON.parse(fs.readFileSync(p, 'utf8')) };
  } catch (err) {
    // Arquivo corrompido: preserva cópia e recomeça a partir do padrão.
    try { fs.copyFileSync(p, `${p}.corrupt-${Date.now()}`); } catch {}
  }
  if (Array.isArray(fallback)) value = Array.isArray(value) ? value : structuredClone(fallback);
  cache.set(p, value);
  return value;
}

export function save(name, value) {
  const p = filePath(name);
  cache.set(p, value);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  const tmp = `${p}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(value, null, 2));
  fs.renameSync(tmp, p);
  for (const fn of listeners) { try { fn(p); } catch { /* aviso não pode quebrar a gravação */ } }
  return value;
}

export function update(name, fallback, fn) {
  const current = load(name, fallback);
  const next = fn(current) ?? current;
  return save(name, next);
}

/** Usado pelos testes para começar do zero. */
export function clearCache() { cache.clear(); }

/**
 * Cópia de segurança de um arquivo de dados ANTES de qualquer migração de
 * estrutura (data/backups/<nome>-<data>.json). Nunca apaga o original.
 * Retorna o caminho da cópia, ou null se o arquivo ainda não existir.
 */
export function backup(name, reason = 'migracao') {
  const p = filePath(name);
  if (!fs.existsSync(p)) return null;
  const dir = path.join(DATA_DIR, 'backups');
  fs.mkdirSync(dir, { recursive: true });
  const dest = path.join(dir, `${path.basename(p, '.json')}-${reason}-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
  fs.copyFileSync(p, dest);
  return dest;
}

/**
 * Migração automática e segura: se `data._schema` for menor que `version`,
 * faz backup, aplica `fn(data)` e grava com o novo número de versão.
 */
export function migrate(name, fallback, version, fn) {
  const data = load(name, fallback);
  if ((data._schema || 1) >= version) return data;
  backup(name, `v${data._schema || 1}-para-v${version}`);
  const next = fn(structuredClone(data)) || data;
  next._schema = version;
  return save(name, next);
}
