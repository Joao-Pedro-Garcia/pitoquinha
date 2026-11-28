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
import { SUBJECTS, validSubject } from '../study/catalog.js';
import { classify, subjectOf, clean } from './router.js';
import { METHODS } from '../study/methods.js';
import * as essay from '../study/essay.js';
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
  const n = clean(text);
  if (/\b(socorro|emergencia|desmai\w*|nao consigo respirar|sangrando muito|overdose|infarto|avc|me matar|suicid\w*|tirar minha vida)\b/.test(n)) return 'urgente';
  if (/\b(ansios\w*|ansiedade|cansad\w*|desanimad\w*|triste|chorando|nao aguento|desistir|burra|burro|incapaz|medo de nao passar|pressao|estressad\w*|sobrecarregad\w*|nao vou conseguir|nao vou passar|chorei|chorando|chorar|sem forcas?|sem energia|esgotad\w*|desistir|vou desistir|to mal|me sinto mal|frustrad\w*|inutil)\b/.test(n)) return 'desabafo';
  if (subjectOf(clean(text)) || /\b(explica\w*|como (calcul|resolv|faz)\w*|o que (e|sao)|por que|qual a diferenca|resum\w*|questao|exercicio|materia|conteudo|formula)\b/.test(n)) return 'estudo';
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
  const subject = subjectOf(clean(text));
  await llm.refresh().catch(() => {});
  if (!llm.available()) return moduleResult({ intent: 'conversation.noai', text: mode === 'urgente' ? `${EMERGENCY}\n\n${NO_AI}` : NO_AI, success: mode === 'urgente', source: 'local', subject });
  const p = getPersonality();
  const isLocal = llm.kind() === 'local';
  const system = isLocal
    ? `Você é ${p.nome}, tutora de estudos para o ENEM${p.nome_usuario ? ` de ${p.nome_usuario}` : ''}. Responda em português do Brasil, curto, correto e gentil. Se não souber, diga.`
    : systemPrompt(p, { mode, method: ctx.method, learner: learner.contextForAI(), memory: memory.contextSnippet(), subjectHint: subject ? SUBJECTS[subject].name : '', subject, voice: ctx.source === 'voice', now: `${formatDateLong()}, ${formatTimeSpoken().text}` });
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
// Quem decide O QUE ela quer é o router.js (testado com centenas de frases de estudante);
// aqui só executamos.
async function directCommand(text, ctx) {
  const c = classify(text);
  switch (c.kind) {
    case 'reminder': {
      const w = parseWhen(c.what);
      const what = (w ? w.rest : c.what).replace(/^(de|que|para|pra|me|eu)\s+/, '').replace(/\s+(de|que|pra|para)$/, '').trim();
      if (what.length < 2 && !w) return moduleResult({ intent: 'task.ask', module: 'LEMBRETES', text: 'Claro! Do que eu te lembro, e quando? Ex.: "me lembra de revisar genética amanhã às 19h".' });
      if (memory.detectSensitive(what)) return moduleResult({ intent: 'task.add', text: 'Isso parece ter dados sensíveis. Por segurança, não vou guardar.', success: false });
      const label = what ? what.charAt(0).toUpperCase() + what.slice(1) : 'Hora de estudar!';
      const task = tasks.add(label, w ? { dueAt: w.date.toISOString(), hasTime: w.hasTime } : {});
      const t = w ? `Combinado! Vou te lembrar ${w.label}: ${label}. ⏰` : `Anotei: ${label}. Se quiser horário, diga por exemplo "amanhã às 19h".`;
      return moduleResult({ intent: 'task.add', module: 'LEMBRETES', text: t, data: { task } });
    }
    case 'cards': {
      const lastAnswer = [...ctx.sess.history].reverse().find((h) => h.role === 'assistant')?.content || '';
      try {
        const made = await cards.generate(c.fromLast && lastAnswer ? { text: lastAnswer, n: c.n || 8 } : { topic: c.topic || '', subject: c.subject, n: c.n || 8 });
        return moduleResult({ intent: 'study.cards', module: 'REVISÃO', text: `Prontinho: criei ${made.length} flashcards${c.topic && !c.fromLast ? ` sobre ${c.topic}` : ''}. Eles já estão na aba Revisão e voltam no dia certo para você revisar. 🃏`, ui: { panel: 'cards' } });
      } catch (err) { return moduleResult({ intent: 'study.cards', module: 'REVISÃO', text: `Não consegui criar os flashcards agora (${err.message}).`, success: false }); }
    }
    case 'exam': {
      const label = { natureza: 'de Ciências da Natureza', matematica: 'de Matemática', linguagens: 'de Linguagens', humanas: 'de Ciências Humanas', dia1: 'do 1º dia', dia2: 'do 2º dia', mini: 'rápido (20 questões)' }[c.type] || '';
      return moduleResult({ intent: 'study.exam', module: 'SIMULADO', text: `Bora fazer um simulado ${label} com tempo de prova! Escolha o tipo na tela de simulados. 📝`.replace('  ', ' '), ui: { panel: 'exam', type: c.type } });
    }
    case 'quiz': {
      const about = c.topic || (c.subject ? SUBJECTS[c.subject].name : c.area ? `${c.area}` : '');
      return moduleResult({ intent: 'study.quiz', module: 'QUESTÕES', text: `Bora! Separando ${c.n} ${c.n === 1 ? 'questão' : 'questões'}${about ? ` de ${about}` : ''}${c.difficulty ? ` (${c.difficulty === 'dificil' ? 'difíceis' : 'fáceis'})` : ''} no estilo ENEM…`, subject: c.subject, ui: { panel: 'quiz', subject: c.subject, area: c.area, topic: c.topic, n: c.n, difficulty: c.difficulty } });
    }
    case 'plan': {
      const day = planner.todayBlocks();
      if (day.rest || !day.blocks.length) return moduleResult({ intent: 'plan.today', module: 'PLANO', text: 'Hoje é dia de descanso no seu plano. Se quiser, faça só a revisão dos flashcards (15 minutinhos). 💤', ui: { panel: c.week ? 'plan' : 'home' } });
      const lines = day.blocks.map((b) => `${b.done ? '✅' : '•'} ${b.title}${b.subject && b.subject !== 'redacao' ? ` — ${b.topic}` : ''} (${b.minutes} min, ${b.methodName})`);
      const left = day.blocks.filter((b) => !b.done).length;
      return moduleResult({ intent: 'plan.today', module: 'PLANO', text: `Seu plano de hoje (${day.name}):\n${lines.join('\n')}\n\n${left ? `Faltam ${left} bloco(s). Toque num bloco na tela inicial para começar.` : 'Missão de hoje cumprida! 🎉'}`, ui: { panel: c.week ? 'plan' : 'home' } });
    }
    case 'progress': {
      const st = learner.streakInfo();
      const ms = learner.masterySummary();
      const weak = ms.weak.slice(0, 3).map((t) => `${t.topic} (${SUBJECTS[t.subject]?.name}, ${t.mastery}%)`);
      const best = ms.subjects.slice().sort((a2, b2) => b2.mastery - a2.mastery)[0];
      const parts = [
        `🔥 ${st.streak} dia(s) seguido(s) · ${st.totalQuestions} questões${st.accuracy != null ? ` com ${st.accuracy}% de acertos` : ''} · ${Math.round(st.totalMinutes / 6) / 10}h de sessões.`,
        best && best.seen >= 3 ? `Seu ponto forte agora: ${best.name} (${best.mastery}%).` : '',
        weak.length ? `Para reforçar: ${weak.join('; ')}.` : 'Ainda tenho poucos dados: faça algumas questões para eu achar seus pontos fracos.',
      ].filter(Boolean);
      return moduleResult({ intent: 'study.progress', module: 'PROGRESSO', text: parts.join('\n'), ui: { panel: 'progress' } });
    }
    case 'method': {
      const r = learner.methodRanking();
      const tested = r.methods.filter((m) => m.n > 0);
      const t = !tested.length
        ? `Ainda estou descobrindo! Faltam ${r.untested} dos 10 métodos para testar com você. Comece um bloco da Missão de hoje e, no fim, me dê a nota da sessão — é assim que eu descubro o seu jeito de aprender.`
        : `${r.discovery ? 'Até agora' : 'Pelo que você me mostrou'}, o que mais funciona para você é ${METHODS[tested[0].id].emoji} ${METHODS[tested[0].id].name} (${tested[0].score}/100${tested[0].accuracy != null ? `, ${tested[0].accuracy}% de acertos no teste do fim` : ''}).${tested[1] ? ` Em seguida: ${METHODS[tested[1].id].name}.` : ''}${r.discovery ? ` Ainda faltam ${r.untested} método(s) para testar — pode ter um ainda melhor.` : ''}`;
      return moduleResult({ intent: 'study.method', module: 'MÉTODOS', text: t, ui: { panel: 'methods' } });
    }
    case 'essay': {
      if (c.withText) {
        try {
          const r = await essay.correct({ text });
          const comps = r.competencias.map((x) => `C${x.n} ${x.name}: ${x.nota}`).join(' · ');
          return moduleResult({ intent: 'essay.correct', module: 'REDAÇÃO', subject: 'redacao', text: `Nota estimada: ${r.total}/1000\n${comps}\n\n${r.resumo}${r.melhorias.length ? `\n\nPara subir a nota:\n${r.melhorias.map((m) => `- ${m}`).join('\n')}` : ''}\n\nA correção completa ficou salva na aba Redação.` });
        } catch (err) { return moduleResult({ intent: 'essay.correct', module: 'REDAÇÃO', text: `Não consegui corrigir agora (${err.message}). Tente pela aba Redação.`, success: false, ui: { panel: 'essay' } }); }
      }
      return moduleResult({ intent: 'essay.open', module: 'REDAÇÃO', subject: 'redacao', text: c.theme ? 'Abrindo a Redação: toque em "✨ Sugerir" para eu criar um tema inédito no estilo ENEM. ✍️' : 'Abrindo a Redação! Escreva ou tire uma foto da folha que eu corrijo pelas 5 competências do ENEM. ✍️', ui: { panel: 'essay' } });
    }
    default: return null;
  }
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
    result = moduleResult({ intent: 'conversation.vision', module: 'VISÃO', success: v.ok, text: v.text, source: v.source, subject: v.subject || subjectOf(clean(text)) });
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
