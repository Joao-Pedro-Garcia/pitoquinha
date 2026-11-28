// Ajudantes de IA para os módulos de estudo: pedir JSON e ler a resposta com segurança.
// Usa a mesma camada do resto (llm.js): Groq grátis → Gemini grátis → IA do celular.
import * as llm from '../brain/llm.js';

/** Acha o JSON na resposta (a IA às vezes põe ```json ou um texto antes). */
export function parseJSON(text) {
  const s = String(text || '').replace(/```(?:json)?/gi, '');
  const a = s.indexOf('{'); const b = s.lastIndexOf('}');
  if (a < 0 || b <= a) throw new Error('a IA não devolveu dados no formato esperado');
  try { return JSON.parse(s.slice(a, b + 1)); } catch {
    // Vírgula sobrando antes de } ou ] é o erro mais comum.
    try { return JSON.parse(s.slice(a, b + 1).replace(/,\s*([}\]])/g, '$1')); } catch { throw new Error('a IA devolveu dados quebrados (tente de novo)'); }
  }
}

export const aiReady = () => llm.available();

/** Pede uma resposta em JSON; tenta 2 vezes se vier quebrada. */
export async function askJSON({ system, user, maxTokens = 3000, strong = false, timeoutMs = 60000 }) {
  if (!llm.available()) throw Object.assign(new Error('Nenhuma IA conectada. Cole a chave grátis do Groq ou do Gemini em Configurações → Inteligência.'), { status: 503, code: 'NO_AI' });
  let lastErr;
  for (let i = 0; i < 2; i++) {
    const out = await llm.complete({ system: `${system}\nResponda SOMENTE com JSON válido, sem texto antes ou depois.`, messages: [{ role: 'user', content: user }], maxTokens, strong, timeoutMs });
    try { return { data: parseJSON(out.text), via: out.via || null, model: out.model || null }; } catch (err) { lastErr = err; }
  }
  throw Object.assign(lastErr, { status: 502 });
}
