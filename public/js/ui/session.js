// SESSÃO DE ESTUDO — tela cheia com o método do bloco: passo a passo, cronômetro (foco/pausa
// no Pomodoro), atalhos (conversar no método, questões, flashcards) e, no fim, a avaliação:
// nota de 1 a 5 + teste rápido de 3 questões. É isso que ensina o motor qual método funciona.
import { api } from '../core/api.js';
import { getSettings } from '../core/settings.js';
import { esc, toast } from './dom.js';
import { md } from './md.js';
import { app, cat, loadCatalog, subjectSelect, topicOptions, loadingHTML } from './shared.js';
import { sounds } from '../modules/sounds.js';
import { notify, setKeepAwake } from '../modules/device.js';

let s = null; // { block, method, startedAt, phase, phaseEnd, focusMin, breakMin, timer, chat }
let chatSession = null;
export const currentSession = () => chatSession;
export function endChatSession() { chatSession = null; drawStrip(); }

const box = () => document.getElementById('session');

function drawStrip() {
  const strip = document.getElementById('session-strip');
  if (!chatSession) { strip.hidden = true; return; }
  const m = cat()?.methods.find((x) => x.id === chatSession.method);
  strip.hidden = false;
  strip.innerHTML = `<span>${esc(m?.emoji || '')} Sessão: ${esc(m?.name || '')}${chatSession.topic ? ` · ${esc(chatSession.topic)}` : ''}</span><span class="row"><button class="btn small" type="button" id="strip-back">Voltar à sessão</button></span>`;
  strip.querySelector('#strip-back').onclick = () => { box().hidden = false; };
}

export async function startSession(block) {
  await loadCatalog();
  if (s && block.id && s.block.id === block.id) { box().hidden = false; return; } // sessão minimizada: só reabre
  const c = cat();
  const method = c.methods.find((m) => m.id === block.method) || c.methods[0];
  clearInterval(s?.timer);
  const st = getSettings()?.study || {};
  s = { block: { ...block }, method, startedAt: Date.now(), focusMin: st.focusMin || 25, breakMin: st.breakMin || 5, phase: 'idle', elapsedMs: 0 };
  setKeepAwake(true).catch(() => {});
  box().hidden = false;
  // Bloco livre (escolhido pela tela de Métodos): pergunta a matéria antes.
  if (block.free || (block.kind === 'study' && !block.subject)) return chooseSubject();
  draw();
}

function chooseSubject() {
  const el = box();
  el.innerHTML = `<div class="session-inner">
    <div class="row between"><h2 id="session-title">${esc(s.method.emoji)} ${esc(s.method.name)}</h2><button class="icon-btn" type="button" id="ss-x" aria-label="Fechar">✕</button></div>
    <div class="card"><label class="field">Matéria${subjectSelect('ss-subj', { value: 'biologia' })}</label><label class="field" style="margin-top:10px">Assunto<select class="input" id="ss-topic">${topicOptions('biologia')}</select></label><button class="btn block" type="button" id="ss-ok" style="margin-top:12px">Começar</button></div></div>`;
  el.querySelector('#ss-subj').onchange = (e) => { el.querySelector('#ss-topic').innerHTML = topicOptions(e.target.value); };
  el.querySelector('#ss-x').onclick = close;
  el.querySelector('#ss-ok').onclick = () => {
    const subject = el.querySelector('#ss-subj').value;
    s.block.subject = subject; s.block.topic = el.querySelector('#ss-topic').value || cat().subjects[subject].topics[0]; s.block.title = cat().subjects[subject].name; s.block.free = false;
    draw();
  };
}

const fmt = (ms) => { const t = Math.max(0, Math.round(ms / 1000)); return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`; };
const isPomodoro = () => s.method.id === 'pomodoro';

function draw() {
  const el = box();
  const b = s.block;
  const c = cat();
  const subj = c.subjects[b.subject];
  const total = (isPomodoro() ? (s.phase === 'break' ? s.breakMin : s.focusMin) : b.minutes || s.method.minutes) * 60000;
  el.innerHTML = `<div class="session-inner">
    <div class="row between"><h2 id="session-title">${esc(s.method.emoji)} ${esc(s.method.name)}</h2><button class="icon-btn" type="button" id="ss-x" aria-label="Minimizar">✕</button></div>
    <div class="card soft"><b>${esc(subj ? `${subj.emoji} ${subj.name}` : b.title || '')}</b>${b.topic ? `<br><span class="small">${esc(b.topic)}</span>` : ''}<p class="small" style="margin:6px 0 0">${esc(s.method.short)}</p></div>
    <div class="ring ${s.phase === 'break' ? 'break' : ''}"><svg viewBox="0 0 120 120"><circle class="bg" cx="60" cy="60" r="52"/><circle class="fg" id="ss-arc" cx="60" cy="60" r="52" stroke-dasharray="326.7" stroke-dashoffset="0"/></svg>
      <div class="t"><b id="ss-time">${fmt(s.phaseEnd ? s.phaseEnd - Date.now() : total)}</b><small id="ss-phase">${s.phase === 'idle' ? 'pronta?' : s.phase === 'break' ? 'pausa ☕' : s.phase === 'paused' ? 'pausado' : 'foco 🎯'}</small></div></div>
    <div class="row" style="justify-content:center">
      <button class="btn" type="button" id="ss-play">${s.phase === 'idle' ? '▶ Começar' : s.phase === 'paused' ? '▶ Continuar' : '❚❚ Pausar'}</button>
      ${s.phase !== 'idle' ? '<button class="btn ghost" type="button" id="ss-end">Terminar sessão</button>' : ''}
    </div>
    <div class="card"><h3>Passo a passo</h3><ul class="steps check">${s.method.steps.map((st, i) => `<li><input type="checkbox" id="ss-st${i}"><label for="ss-st${i}">${esc(st)}</label></li>`).join('')}</ul></div>
    <div class="grid3">
      <button class="action" type="button" id="ss-chat"><span class="ic">💬</span><b>Estudar com a ${esc(app.profile?.aiName || 'Pitoquinha')}</b><small>No método ${esc(s.method.name)}</small></button>
      <button class="action" type="button" id="ss-quiz" ${!b.subject || b.subject === 'redacao' ? 'disabled' : ''}><span class="ic">✅</span><b>Questões</b><small>Do assunto</small></button>
      <button class="action" type="button" id="ss-cards"><span class="ic">${b.subject === 'redacao' ? '✍️' : '🃏'}</span><b>${b.subject === 'redacao' ? 'Redação' : 'Flashcards'}</b><small>${b.subject === 'redacao' ? 'Escrever e corrigir' : 'Criar do assunto'}</small></button>
    </div>
  </div>`;
  el.querySelector('#ss-x').onclick = () => { el.hidden = true; if (s.phase === 'idle') close(); else toast('A sessão continua contando. Toque em "Voltar à sessão" na conversa ou no bloco do Início.'); };
  el.querySelector('#ss-play').onclick = togglePlay;
  el.querySelector('#ss-end')?.addEventListener('click', finish);
  el.querySelector('#ss-chat').onclick = () => {
    chatSession = { method: s.method.id, subject: b.subject, topic: b.topic };
    drawStrip();
    el.hidden = true;
    if (s.phase === 'idle') togglePlay();
    const opener = { feynman: `Vamos fazer a Técnica Feynman sobre ${b.topic}. Eu vou explicar e você me aponta as lacunas. Pode começar me pedindo para explicar.`, recall: `Vamos fazer recordação ativa sobre ${b.topic}. Me faça perguntas, uma de cada vez.`, socratic: `Quero entender ${b.topic} pelo método socrático. Me guie com perguntas, uma por vez.`, mindmap: `Me ajuda a montar um mapa mental de ${b.topic}?`, cornell: `Me ajuda a estudar ${b.topic} pelo método Cornell (notas, perguntas e resumo)?`, interleaving: `Vamos fazer prática intercalada: me passa exercícios alternando ${b.topic} com outros assuntos.`, questions: `Vamos resolver questões de ${b.topic}. Me explica o essencial e já parte para uma questão estilo ENEM.`, pomodoro: `Estou num Pomodoro de ${b.topic}. Me dá um resumo direto do que mais cai no ENEM sobre isso.` }[s.method.id];
    app.ask(opener || `Vamos estudar ${b.topic}.`);
  };
  el.querySelector('#ss-quiz').onclick = () => { el.hidden = true; app.go('quiz', { subject: b.subject, topic: b.topic, autoStart: true, n: 5 }); chatSession = { method: s.method.id, subject: b.subject, topic: b.topic }; drawStrip(); };
  el.querySelector('#ss-cards').onclick = async (e) => {
    if (b.subject === 'redacao') { el.hidden = true; app.go('essay'); return; }
    const btn = e.currentTarget; btn.disabled = true;
    try { const r = await api.post('/api/cards/generate', { subject: b.subject, topic: b.topic, n: 8 }, { timeout: 120000 }); toast(`🃏 ${r.cards.length} flashcards criados sobre ${b.topic}!`); app.refreshBadges(); } catch (err) { toast(err.message, 5000); }
    btn.disabled = false;
  };
  tick();
}

function togglePlay() {
  if (s.phase === 'idle' || s.phase === 'paused') {
    const totalMs = (isPomodoro() ? (s.lastPhase === 'break' ? s.breakMin : s.focusMin) : s.block.minutes || s.method.minutes) * 60000;
    const remain = s.phase === 'paused' ? s.remainMs : totalMs;
    s.phase = s.lastPhase || 'focus';
    s.phaseTotal = s.phaseTotal || totalMs;
    s.phaseEnd = Date.now() + remain;
    s.runningSince = Date.now();
    clearInterval(s.timer);
    s.timer = setInterval(tick, 1000);
    sounds.activate();
  } else {
    s.lastPhase = s.phase;
    s.remainMs = s.phaseEnd - Date.now();
    s.elapsedMs += Date.now() - s.runningSince;
    s.phase = 'paused';
    clearInterval(s.timer);
  }
  draw();
}

function tick() {
  const el = box();
  if (!s || !s.phaseEnd || s.phase === 'paused' || s.phase === 'idle') return;
  const left = s.phaseEnd - Date.now();
  const t = el.querySelector('#ss-time'); const arc = el.querySelector('#ss-arc');
  if (t) t.textContent = fmt(left);
  if (arc) arc.style.strokeDashoffset = String(326.7 * (1 - Math.max(0, left) / (s.phaseTotal || 1)));
  if (left > 0) return;
  // fim da fase
  sounds.activate(); setTimeout(() => sounds.done(), 300);
  if (isPomodoro()) {
    const wasFocus = s.phase === 'focus';
    if (wasFocus) s.elapsedMs += Date.now() - s.runningSince;
    s.phase = wasFocus ? 'break' : 'focus';
    s.phaseTotal = (wasFocus ? s.breakMin : s.focusMin) * 60000;
    s.phaseEnd = Date.now() + s.phaseTotal;
    s.runningSince = Date.now();
    notify('Pitoquinha', wasFocus ? 'Hora da pausa! Levanta, bebe água. ☕' : 'Pausa acabou: bora para mais um foco! 🎯').catch(() => {});
    toast(wasFocus ? '☕ Pausa de 5 minutos!' : '🎯 De volta ao foco!');
    if (!box().hidden) draw();
    return;
  }
  clearInterval(s.timer);
  s.elapsedMs += Date.now() - s.runningSince;
  s.phase = 'paused'; s.remainMs = 0;
  notify('Pitoquinha', 'Tempo do bloco acabou! Vamos avaliar a sessão? ✨').catch(() => {});
  box().hidden = false;
  finish();
}

function minutesStudied() {
  const running = s.phase === 'focus' || s.phase === 'break' ? Date.now() - s.runningSince : 0;
  return Math.max(1, Math.round((s.elapsedMs + running) / 60000));
}

/** Fim: nota + teste rápido (3 questões) → registra a sessão. */
function finish() {
  clearInterval(s.timer);
  const minutes = minutesStudied();
  s.phase = 'paused';
  const el = box();
  const b = s.block;
  let rating = null;
  const canQuiz = b.subject && b.subject !== 'redacao' && b.kind === 'study';
  el.hidden = false;
  el.innerHTML = `<div class="session-inner">
    <h2 id="session-title">Como foi? ✨</h2>
    <div class="card"><p style="margin-top:0">Você estudou <b>${minutes} min</b> com <b>${esc(s.method.name)}</b>. Quanto você sente que aprendeu?</p>
      <div class="faces">${[['😣', 'nada'], ['😕', 'pouco'], ['😐', 'ok'], ['🙂', 'bem'], ['🤩', 'muito']].map(([f, l], i) => `<button type="button" data-r="${i + 1}">${f}<small>${l}</small></button>`).join('')}</div>
    </div>
    ${canQuiz ? '<div class="card"><h3>Teste rápido (3 questões)</h3><p class="small muted" style="margin-top:0">É o que mostra se o método funcionou de verdade. Leva 3 minutinhos.</p><div id="ss-quiz-box"><button class="btn block" type="button" id="ss-quiz-go">Fazer o teste</button></div></div>' : ''}
    <div class="row"><button class="btn block" type="button" id="ss-save" disabled>Salvar sessão</button></div>
    <button class="link" type="button" id="ss-skip">Sair sem salvar</button>
  </div>`;
  let quiz = null;
  el.querySelectorAll('[data-r]').forEach((x) => x.addEventListener('click', () => { rating = Number(x.dataset.r); el.querySelectorAll('[data-r]').forEach((y) => y.classList.toggle('on', y === x)); el.querySelector('#ss-save').disabled = false; }));
  el.querySelector('#ss-skip').onclick = close;
  el.querySelector('#ss-quiz-go')?.addEventListener('click', async () => { quiz = await quickQuiz(el.querySelector('#ss-quiz-box'), b); });
  el.querySelector('#ss-save').onclick = async (e) => {
    e.currentTarget.disabled = true;
    try {
      const r = await api.post('/api/sessions', { method: s.method.id, subject: b.subject, topic: b.topic, minutes, rating, quiz: quiz?.total ? quiz : null, blockId: b.id || null });
      sounds.done();
      toast(`Sessão salva! ${s.method.emoji} ${s.method.name}: ${r.method.score}/100 para você.`, 4500);
    } catch (err) { toast(err.message); }
    close();
    app.refreshHome();
  };
}

async function quickQuiz(host, b) {
  host.innerHTML = loadingHTML('Preparando 3 questões…');
  const result = { correct: 0, total: 0 };
  let r;
  try { r = await api.post('/api/quiz/generate', { subject: b.subject, topic: b.topic, n: 3 }, { timeout: 120000 }); } catch (err) { host.innerHTML = `<p class="muted">⚠️ ${esc(err.message)}</p>`; return result; }
  let i = 0;
  const L = ['A', 'B', 'C', 'D', 'E'];
  return new Promise((resolve) => {
    const drawQ = () => {
      if (i >= r.questions.length) { host.innerHTML = `<p><b>${result.correct}/${result.total}</b> no teste. ${result.correct === result.total ? '🎉' : 'Os erros foram para o caderno. 📕'}</p>`; resolve(result); return; }
      const q = r.questions[i];
      host.innerHTML = `<div class="statement small">${esc(q.statement)}</div><div class="opts">${q.options.map((o, k) => `<button type="button" class="opt" data-l="${L[k]}"><span class="l">${L[k]}</span><span>${esc(o)}</span></button>`).join('')}</div><div id="qq-res"></div>`;
      host.querySelectorAll('.opt').forEach((btn) => btn.addEventListener('click', async () => {
        const a = await api.post('/api/quiz/answer', { id: q.id, choice: btn.dataset.l });
        result.total++; if (a.correct) result.correct++;
        host.querySelectorAll('.opt').forEach((x) => { x.disabled = true; if (x.dataset.l === a.answer) x.classList.add('right'); else if (x === btn) x.classList.add('wrong'); });
        host.querySelector('#qq-res').innerHTML = `<div class="explain">${a.correct ? '🎉 Certa!' : `❌ Era ${a.answer}.`} ${a.explanation ? md(a.explanation) : ''}</div><button class="btn block" type="button" id="qq-next" style="margin-top:8px">${i < r.questions.length - 1 ? 'Próxima' : 'Ver resultado'}</button>`;
        host.querySelector('#qq-next').onclick = () => { i++; drawQ(); };
      }));
    };
    drawQ();
  });
}

function close() {
  clearInterval(s?.timer);
  s = null; chatSession = null; drawStrip();
  box().hidden = true; box().innerHTML = '';
  setKeepAwake(!!getSettings()?.ui?.keepAwake).catch(() => {});
}
