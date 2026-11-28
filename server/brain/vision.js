// VISÃO — a estudante manda FOTO (questão do livro, da prova, do caderno, exercício, mapa
// mental, redação escrita à mão, print) ou um vídeo, e a Pitoquinha responde levando em conta
// a conversa. Foto de questão → identifica a matéria, resolve passo a passo e explica a pegadinha.
// Vídeo: o navegador tira alguns quadros e o Whisper transcreve o áudio.
// Provedores grátis: Groq (se a conta tiver modelo de visão) e Google Gemini.
import * as groq from './ai/groq.js';
import * as gemini from './ai/gemini.js';
import { getPersonality } from './personality.js';
import * as memory from '../modules/memory/memory.js';
import { log } from '../core/logger.js';
import { getProfile, courseName } from '../study/profile.js';
import { METHODS } from '../study/methods.js';
import { SUBJECTS } from '../study/catalog.js';

const DATA_URL = /^data:image\/(jpeg|png|webp|heic|heif);base64,[A-Za-z0-9+/=]+$/;
const MAX_IMAGE_CHARS = 3.8 * 1024 * 1024; // limite do Groq para imagem em base64 (≈4 MB)

/** Valida o que veio do navegador. Lança erro com status 400 se algo estiver errado. */
export function cleanMedia(m) {
  if (!m || typeof m !== 'object') return null;
  const kind = m.kind === 'video' ? 'video' : 'image';
  const images = (Array.isArray(m.images) ? m.images : []).filter((u) => typeof u === 'string' && DATA_URL.test(u.slice(0, 64)) && DATA_URL.test(u) && u.length <= MAX_IMAGE_CHARS).slice(0, 5);
  if (!images.length) throw Object.assign(new Error('Imagem inválida ou grande demais (envie JPG, PNG ou WEBP).'), { status: 400 });
  const transcript = typeof m.transcript === 'string' ? m.transcript.slice(0, 8000).trim() : '';
  const duration = Number(m.duration) > 0 ? Math.round(Number(m.duration)) : null;
  return { kind, images, transcript, duration, count: Number(m.count) || images.length };
}

export const mediaLabel = (m) => (m.kind === 'video' ? `🎬 vídeo${m.duration ? ` de ${m.duration} s` : ''}` : `📷 ${m.count > 1 ? `${m.count} fotos` : 'foto'}`);

export const GEMINI_HELP = 'Para eu enxergar fotos de graça, conecte o Google Gemini: Configurações → Inteligência → Visão (Gemini) — é grátis e sem cartão.';

export const visionReady = () => gemini.configured() || groq.groqProvider.configured();

/**
 * Manda imagens para o primeiro provedor que responder (Groq com visão → Gemini).
 * Devolve { text, model, provider }. Lança erro com mensagem amigável se nenhum conseguir.
 */
export async function see({ system, history = [], text, images, maxTokens = 1600, timeoutMs = 70000 }) {
  const providers = [];
  const onlyCommon = images.every((u) => /^data:image\/(jpeg|png|webp);/.test(u)); // HEIC: só o Gemini entende
  // Foto de questão/redação: o Gemini lê texto em foto (inclusive letra de mão) melhor; vai primeiro quando existir.
  if (gemini.configured()) providers.push({ id: 'gemini', name: 'Gemini', see: gemini.seeImages, friendly: gemini.friendlyError });
  if (groq.groqProvider.configured() && onlyCommon) providers.push({ id: 'groq', name: 'Groq', see: groq.seeImages, friendly: (e) => (e.code === 'NO_VISION' ? e.message : groq.groqProvider.friendlyError(e)) });
  if (!providers.length) throw Object.assign(new Error(`Ainda não consigo enxergar fotos. ${GEMINI_HELP}`), { code: 'NO_VISION_PROVIDER' });
  const errors = [];
  for (const pv of providers) {
    try {
      const t0 = Date.now();
      const out = await pv.see({ system, history, text, images, maxTokens, timeoutMs });
      log.info('cerebro', `Visão (${pv.name}): ${images.length} imagem(ns) em ${Date.now() - t0} ms`);
      return { text: out.text, model: out.model, provider: pv.name };
    } catch (err) {
      const msg = pv.friendly(err);
      errors.push({ id: pv.id, msg, noVision: err.code === 'NO_VISION' });
      log.warn('cerebro', `Visão pelo ${pv.name} falhou: ${msg}`);
    }
  }
  if (errors.length === 1 && errors[0].noVision) throw Object.assign(new Error(`A sua conta do Groq não tem modelo que enxerga imagens. ${GEMINI_HELP}`), { code: 'NO_VISION' });
  throw new Error(`Não consegui analisar a foto agora (${errors.map((e) => e.msg).join('; ')}).`);
}

/** Instruções para quando chega uma foto/vídeo na conversa. */
export function studySystem(media, { method = null } = {}) {
  const p = getPersonality();
  const prof = getProfile();
  const mem = memory.contextSnippet(20);
  return [
    `Você é ${prof.aiName || p.nome}, tutora de estudos${prof.studentName ? ` de ${prof.studentName}` : ''}, que se prepara para o ENEM/vestibular para ${courseName(prof)} em universidade pública. Responda em português do Brasil (a resposta também pode ser falada).`,
    media.kind === 'video'
      ? `Ela enviou um VÍDEO${media.duration ? ` de ${media.duration} segundos` : ''}: você recebe alguns quadros em ordem${media.transcript ? ' e a transcrição do áudio' : ' (o áudio não foi transcrito)'}. Explique o conteúdo e responda ao pedido.`
      : [
        'Ela enviou FOTO(S). Primeiro descubra o que é:',
        '• QUESTÃO/EXERCÍCIO: leia o enunciado e as alternativas com atenção; diga a matéria e o assunto; resolva passo a passo, com as contas; diga a alternativa correta e por que as outras estão erradas; aponte a pegadinha; termine oferecendo 2 ou 3 questões parecidas para treinar.',
        '• Se ela disser que errou ou mandar a resposta dela, mostre exatamente onde o raciocínio dela falhou, sem julgar.',
        '• ANOTAÇÃO, RESUMO ou MAPA MENTAL: corrija erros de conteúdo, diga o que faltou e sugira como melhorar.',
        '• REDAÇÃO: transcreva os trechos importantes e dê um retorno pelas 5 competências do ENEM (para a nota detalhada, sugira a aba Redação).',
        '• Outra coisa (print, foto comum): ajude normalmente, como assistente pessoal.',
      ].join('\n'),
    method && METHODS[method] ? `Ela está numa sessão de estudo. ${METHODS[method].tutor}` : '',
    'Se a foto estiver cortada, borrada ou ilegível em alguma parte, diga exatamente o que não deu para ler e peça outra foto — nunca invente o enunciado.',
    'Use frases claras; contas em linhas separadas. Não repita dados sensíveis (documentos, senhas) que aparecerem.',
    mem ? `Sobre ela:\n${mem.slice(0, 1000)}` : '',
  ].filter(Boolean).join('\n');
}

/** Responde sobre a mídia levando em conta a conversa. Nunca inventa: sem visão, explica como ligar. */
export async function answer(text, media, sess, { method = null } = {}) {
  const history = [];
  for (const h of sess.history.slice(-11, -1)) {
    const role = h.role === 'user' ? 'user' : 'assistant';
    if (history.length && history[history.length - 1].role === role) history[history.length - 1].content += `\n${h.content}`;
    else history.push({ role, content: h.content });
  }
  while (history.length && history[0].role !== 'user') history.shift();
  if (history.length && history[history.length - 1].role === 'user') history.pop();
  const ask = text || (media.kind === 'video' ? 'Me explica este vídeo.' : 'Me ajuda com isto?');
  const prompt = media.kind === 'video' && media.transcript ? `${ask}\n\nTranscrição do áudio do vídeo:\n"""${media.transcript}"""` : ask;
  try {
    const out = await see({ system: studySystem(media, { method }), history, text: prompt, images: media.images, maxTokens: 2200 });
    return { text: out.text, source: `IA ONLINE: ${out.provider} (${out.model}) · visão`, ok: true, subject: guessFromAnswer(out.text) };
  } catch (err) {
    return { text: err.message, source: 'erro', ok: false };
  }
}

/** Matéria citada no começo da resposta ("Matéria: Química — …") para classificar a conversa. */
function guessFromAnswer(t) {
  const head = String(t || '').slice(0, 240).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  for (const [id, s] of Object.entries(SUBJECTS)) if (head.includes(s.name.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''))) return id;
  return null;
}
