// CÉREBRO DA PITOQUINHA — fluxo: foto/vídeo → visão; pedidos do app (lembrete, flashcards,
// questões, plano, redação) → módulos de estudo; o resto → conversa com a tutora (IA grátis).
// Sem IA configurada, responde com honestidade e mostra como ligar.
import { bus, EVENTS } from '../core/events.js';
import { log } from '../core/logger.js';
import { normalize } from '../core/text.js';
import { formatDateLong, formatTimeSpoken } from '../core/time.js';
import { parseWhen } from '../core/when.js';
import { getSettings } from '../core/settings.js';
import * as memory from '../modules/memory/memory.js';
import * as tasks from '../modules/tasks/tasks.js';
import { getPersonality, systemPrompt } from './personality.js';
import * as llm from './llm.js';
import * as autoMemory from './auto-memory.js';
import * as vision from './vision.js';
import { guessSubject, SUBJECTS, validSubject } from '../study/catalog.js';
import { validMethod } from '../study/methods.js';
import * as learner from '../study/learner.js';
import * as cards from '../study/flashcards.js';
import * as planner from '../study/planner.js';

const recent = [];
export const getRecentCommands = () => recent.slice(-20);

export function moduleResult(r) {
  return { success: true, module: 'PITOQUINHA', ...r, message: r.message ?? r.text };
}

/** Tom da mensagem: desabafo / urgente / estudo / normal. */
export function detectMode(text) {
  const n = normalize(text);
  if (/\b(socorro|emergencia|desmai\w*|nao consigo respirar|sangrando muito|overdose|infarto|avc|me matar|suicid\w*|tirar minha vida)\b/.test(n)) return 'urgente';
  if (/\b(ansios\w*|ansiedade|cansad\w*|desanimad\w*|triste|chorando|nao aguento|desistir|burra|incapaz|medo de nao passar|pressao|estressad\w*|sobrecarregad\w*|nao vou conseguir)\b/.test(n)) return 'desabafo';
  if (guessSubject(n) || /\b(explica\w*|como (calcul|resolv|faz)\w*|o que (e|sao)|por que|qual a diferenca|resum\w*|questao|exercicio|materia|conteudo|formula)\b/.test(n)) return 'estudo';
  return 'normal';
}

const EMERGENCY = 'Se for uma emergência, ligue agora: SAMU 192, Bombeiros 193 ou Polícia 190. Se você estiver pensando em tirar a própria vida, ligue para o CVV no 188 (24 horas, grátis) — você não está sozinha.';

function history(sess) {
  const msgs = [];
  for (const h of sess.history.slice(-16, -1)) {
    const role = h.role === 'user' ? 'user' : 'assistant';
    if (msgs.length && msgs[msgs.length - 1].role === role) msgs[msgs.length - 1].content += `\n${h.content}`;
    else msgs.push({ role, content: h.content });
  }
  while (msgs.length && msgs[0].role !== 'user') msgs.shift();
  if (msgs.length && msgs[msgs.length - 1].role === 'user') msgs.pop();
  return msgs;
}

const NO_AI = 'Ainda não tenho uma IA conectada para conversar. É grátis e leva 2 minutos: abra Configurações → Inteligência e cole a chave do Groq (console.groq.com) e a do Google Gemini (aistudio.google.com). Enquanto isso, as abas Questões (banco próprio), Revisão, Plano e Métodos já funcionam.';

async function converse(text, ctx, mode) {
  const { sess } = ctx;
  const subject = guessSubject(normalize(text));
  await llm.refresh().catch(() => {});
  if (!llm.available()) return moduleResult({ intent: 'conversation.noai', text: mode === 'urgente' ? `${EMERGENCY}\n\n${NO_AI}` : NO_AI, success: mode === 'urgente', source: 'local', subject });
  const p = getPersonality();
  const isLocal = llm.kind() === 'local';
  const system = isLocal
    ? `Você é ${p.nome}, tutora de estudos para o ENEM${p.nome_usuario ? ` de ${p.nome_usuario}` : ''}. Responda em português do Brasil, curto, correto e gentil. Se não souber, diga.`
    : systemPrompt(p, { mode, method: ctx.method, learner: learner.contextForAI(), memory: memory.contextSnippet(), subjectHint: subject ? SUBJECTS[subject].name : '', now: `${formatDateLong()}, ${formatTimeSpoken().text}` });
  // Problema de exatas (com números/contas): modelo de raciocínio, que erra menos conta.
  const strong = !isLocal && ['matematica', 'fisica', 'quimica'].includes(subject) && /\d/.test(text);
  const needsWeb = /\b(nota de corte|edital|inscric\w+|data do enem|quando (e|sera) o enem|cronograma|sisu \d{4}|resultado do|noticia|hoje|atual\w*|ultim\w+|recente\w*)\b/.test(normalize(text));
  const webAllowed = getSettings().privacy.allowWebSearch;
  try {
    const out = await llm.complete({
      system: needsWeb && !webAllowed && !isLocal ? `${system}\nA pesquisa na internet está desligada nas configurações: se a pergunta depender de informação atual (datas, editais, notas de corte), diga que não consegue confirmar agora e não invente.` : system,
      messages: [...history(sess), { role: 'user', content: text }],
      maxTokens: isLocal ? 220 : mode === 'estudo' ? 2500 : 1200,
      webSearch: needsWeb && webAllowed,
      onToken: ctx.onToken,
      strong,
    });
    let answer = out.text || 'Hmm, fiquei sem resposta agora. Pode repetir?';
    if (mode === 'urgente' && !/19[0-3]|188/.test(answer)) answer = `${EMERGENCY}\n\n${answer}`;
    const st = llm.status();
    const source = out.via === 'local' ? `IA do celular (reserva — ${out.onlineError})` : out.via === 'gemini' ? `IA ONLINE: Gemini (reserva — ${out.onlineError})` : `${st.state}: ${st.providerName} (${out.model || llm.model()})${out.searched ? ' · pesquisou na internet' : ''}`;
    return moduleResult({ intent: `conversation${mode === 'estudo' ? '.study' : ''}`, text: answer, source, subject, tone: mode });
  } catch (err) {
    const t = `${mode === 'urgente' ? `${EMERGENCY}\n\n` : ''}Não consegui falar com a IA agora (${err.message}). Tente de novo em instantes.`;
    return moduleResult({ intent: 'conversation.error', text: t, success: false, error: true, source: 'erro', subject });
  }
}

// ---------------------------------------------------------------- pedidos diretos
const REMIND_RE = /^(?:pitoquinha[, ]+)?(?:me )?(?:lembr[ea]r?|avis[ae]r?)(?: me)?\s+(?:de |que |para |pra )?(.+)$/i;

async function directCommand(text, ctx) {
  const n = normalize(text).replace(/^pitoquinha[, ]+/, '');
  // Lembrete: "me lembra de revisar genética amanhã às 19h"
  const rm = text.match(REMIND_RE);
  if (rm && /\b(lembr|avis)/.test(n)) {
    const w = parseWhen(normalize(rm[1]));
    const what = (w ? w.rest : normalize(rm[1])).replace(/^(de|que|para|pra)\s+/, '').trim();
    if (what.length < 2) return moduleResult({ intent: 'task.ask', text: 'Claro! Do que eu te lembro, e quando? Ex.: "me lembra de revisar genética amanhã às 19h".' });
    if (memory.detectSensitive(what)) return moduleResult({ intent: 'task.add', text: 'Isso parece ter dados sensíveis. Por segurança, não vou guardar.', success: false });
    const label = what.charAt(0).toUpperCase() + what.slice(1);
    const task = tasks.add(label, w ? { dueAt: w.date.toISOString(), hasTime: w.hasTime } : {});
    const t = w ? `Combinado! Vou te lembrar ${w.label}: ${label}.` : `Anotei: ${label}. Se quiser horário, diga por exemplo "amanhã às 19h".`;
    return moduleResult({ intent: 'task.add', module: 'LEMBRETES', text: t, data: { task } });
  }
  // Flashcards: "cria flashcards sobre ciclo de Krebs" / "faz flashcards disso"
  const fc = n.match(/\b(?:cria|crie|criar|faz|faca|fazer|gera|gere|gerar|monta|monte)\s+(?:uns |alguns |\d+ )?(?:flash ?cards?|cartoes|cartões)(?:\s+(?:sobre|de|do|da|disso|dessa|desse)\s*(.*))?$/);
  if (fc) {
    const about = (fc[1] || '').trim();
    const lastAnswer = [...ctx.sess.history].reverse().find((h) => h.role === 'assistant')?.content || '';
    const fromLast = !about || /^(isso|disso|essa|esse|essa explicacao|o que voce explicou)$/.test(about);
    try {
      const made = await cards.generate(fromLast && lastAnswer ? { text: lastAnswer } : { topic: about });
      return moduleResult({ intent: 'study.cards', module: 'REVISÃO', text: `Prontinho: criei ${made.length} flashcards${about && !fromLast ? ` sobre ${about}` : ''}. Eles já estão na aba Revisão e voltam no dia certo para você revisar. 🃏`, ui: { panel: 'cards' } });
    } catch (err) { return moduleResult({ intent: 'study.cards', module: 'REVISÃO', text: `Não consegui criar os flashcards agora (${err.message}).`, success: false }); }
  }
  // Questões: "me dá 5 questões de genética", "quero treinar estequiometria"
  const qm = n.match(/\b(?:me da|me de|quero|manda|gera|gere|cria|crie|faz|faca|bora|vamos)\s+(?:fazer\s+|treinar\s+|resolver\s+)?(?:(\d{1,2})\s+)?(?:questoes|questao|exercicios|simulado)\s*(?:de|sobre|do|da)?\s*(.*)$/);
  if (qm) {
    const about = (qm[2] || '').trim();
    const subject = Object.keys(SUBJECTS).find((id) => normalize(SUBJECTS[id].name) === about) || guessSubject(about) || null;
    const topic = subject && normalize(SUBJECTS[subject].name) !== about ? about : null;
    return moduleResult({ intent: 'study.quiz', module: 'QUESTÕES', text: `Bora! Separando ${qm[1] || 5} questões${about ? ` de ${about}` : ''} no estilo ENEM…`, ui: { panel: 'quiz', subject, topic, n: Math.min(10, Number(qm[1]) || 5), simulado: /simulado/.test(n) } });
  }
  // Plano do dia
  if (/\b(o que (eu )?(estudo|vou estudar|devo estudar)( hoje)?|meu plano|plano de (hoje|estudos?)|missao do dia|o que tem pra hoje)\b/.test(n)) {
    const day = planner.todayBlocks();
    if (day.rest || !day.blocks.length) return moduleResult({ intent: 'plan.today', module: 'PLANO', text: 'Hoje é dia de descanso no seu plano. Se quiser, faça só a revisão dos flashcards (15 minutinhos). 💤', ui: { panel: 'plan' } });
    const lines = day.blocks.map((b) => `${b.done ? '✅' : '•'} ${b.title}${b.subject && b.subject !== 'redacao' ? ` — ${b.topic}` : ''} (${b.minutes} min, ${b.methodName})`);
    return moduleResult({ intent: 'plan.today', module: 'PLANO', text: `Seu plano de hoje (${day.name}):\n${lines.join('\n')}\n\nToque em um bloco na tela inicial para começar.`, ui: { panel: 'home' } });
  }
  return null;
}

/**
 * Processa uma fala/texto da estudante.
 * opts: { sessionId, source, onToken, media, method }
 */
export async function processInput(raw, { sessionId = 'default', source = 'text', onToken = null, media = null, method = null } = {}) {
  const started = Date.now();
  const sess = memory.session(sessionId);
  const text = String(raw || '').trim().slice(0, 4000);
  if (!text && !media) return { text: '', speech: '', success: false };
  bus.emitEvent(source === 'voice' ? EVENTS.VOICE_RECEIVED : EVENTS.TEXT_RECEIVED, { length: text.length });
  log.info('cerebro', `Entrada recebida (${source}, ${text.length} caracteres${media ? `, ${media.kind}` : ''})`); // conteúdo não é registrado
  memory.pushHistory(sess, 'user', media ? `${text} [${vision.mediaLabel(media)} enviada]`.trim() : text);
  const ctx = { sess, source, onToken, method: validMethod(method) ? method : null };
  const mode = detectMode(text);
  let result = null;
  if (media) {
    const v = await vision.answer(text, media, sess, { method: ctx.method });
    result = moduleResult({ intent: 'conversation.vision', module: 'VISÃO', success: v.ok, text: v.text, source: v.source, subject: v.subject || guessSubject(normalize(text)) });
  } else {
    result = await directCommand(text, ctx);
    if (!result) result = await converse(text, ctx, mode);
  }
  if (String(result.intent || '').startsWith('conversation') && !media) setTimeout(() => autoMemory.learnFrom(text).catch(() => {}), 0);
  result.tone = result.tone || mode;
  result.mode = result.mode || mode.toUpperCase();
  if (result.subject && !validSubject(result.subject)) result.subject = null;
  const s = getSettings();
  result.speech = s.voice.enabled && !s.voice.silent ? speechFrom(result.text, s.voice.maxSpokenChars) : '';
  result.silent = s.voice.silent;
  result.ms = Date.now() - started;
  memory.pushHistory(sess, 'assistant', result.text, { intent: result.intent });
  recent.push({ name: result.intent, module: result.module, ok: result.success !== false, at: new Date().toISOString() });
  if (recent.length > 50) recent.shift();
  log.info('cerebro', `Resposta: ${result.intent} · ${result.success === false ? 'falhou' : 'ok'} · ${result.ms}ms · fonte ${result.source || 'local'}`);
  return result;
}

/** Texto para falar: sem markdown, sem emojis e sem fórmulas longas; corta no fim de uma frase. */
export function speechFrom(text, max = 1500) {
  let t = String(text || '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/[*_#`>|]/g, '')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/\p{Extended_Pictographic}/gu, '')
    .replace(/^\s*[-•]\s+/gm, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (t.length > max) {
    const cut = t.slice(0, max);
    const end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('? '));
    t = `${end > max * 0.5 ? cut.slice(0, end + 1) : cut} O resto está na tela.`;
  }
  return t;
}
