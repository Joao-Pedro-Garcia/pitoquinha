// Reaproveitar as chaves grátis (Groq e Gemini) que já estão no JARVIS do mesmo celular.
// Só LÊ os arquivos do JARVIS (data/ai-online.json + data/.secret.key) — nunca escreve nada lá.
// As chaves são testadas de verdade e guardadas criptografadas na Pitoquinha.
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ROOT } from './paths.js';
import * as groq from '../brain/ai/groq.js';
import * as gemini from '../brain/ai/gemini.js';

export function candidates() {
  const names = ['Jarvis-ia', 'jarvis-ia', 'Jarvis-IA', 'JARVIS', 'jarvis'];
  const dirs = [process.env.PITOQUINHA_JARVIS_DIR, ...names.map((n) => path.resolve(ROOT, '..', n)), ...names.map((n) => path.join(os.homedir(), n))].filter(Boolean);
  return [...new Set(dirs)];
}

function readJarvis(dir) {
  const data = path.join(dir, 'data');
  const file = path.join(data, 'ai-online.json');
  const keyFile = path.join(data, '.secret.key');
  if (!fs.existsSync(file) || !fs.existsSync(keyFile)) return null;
  const key = Buffer.from(fs.readFileSync(keyFile, 'utf8').trim(), 'hex');
  const box = JSON.parse(fs.readFileSync(file, 'utf8'));
  const dec = (b) => {
    if (!b?.iv) return '';
    const d = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(b.iv, 'base64'));
    d.setAuthTag(Buffer.from(b.tag, 'base64'));
    return Buffer.concat([d.update(Buffer.from(b.data, 'base64')), d.final()]).toString('utf8');
  };
  return { dir, groq: box.groq?.key ? dec(box.groq.key) : '', gemini: box.gemini?.key ? dec(box.gemini.key) : '' };
}

/** Procura o JARVIS e diz quais chaves ele tem (sem mostrar as chaves). */
export function find() {
  for (const dir of candidates()) {
    try { const r = readJarvis(dir); if (r && (r.groq || r.gemini)) return { found: true, dir, groq: !!r.groq, gemini: !!r.gemini }; } catch { /* arquivo de outra versão: ignora */ }
  }
  return { found: false };
}

/** Copia as chaves do JARVIS para a Pitoquinha (testando cada uma). */
export async function importKeys() {
  let r = null;
  for (const dir of candidates()) { try { r = readJarvis(dir); if (r && (r.groq || r.gemini)) break; r = null; } catch { r = null; } }
  if (!r) throw Object.assign(new Error('Não encontrei o JARVIS com chaves salvas neste aparelho.'), { status: 404 });
  const out = { groq: null, gemini: null, errors: [] };
  if (r.groq) { try { out.groq = (await groq.saveKey(r.groq)).model; } catch (err) { out.errors.push(`Groq: ${err.message}`); } }
  if (r.gemini) { try { out.gemini = (await gemini.saveKey(r.gemini)).model; } catch (err) { out.errors.push(`Gemini: ${err.message}`); } }
  if (!out.groq && !out.gemini) throw Object.assign(new Error(`Achei as chaves do JARVIS, mas não consegui usá-las: ${out.errors.join('; ')}`), { status: 502 });
  return out;
}
