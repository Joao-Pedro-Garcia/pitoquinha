// PITOQUINHA — app (navegador). Telas: Início, Conversar, Questões, Revisão e Mais
// (Plano, Métodos, Redação, Progresso, Configurações). A lógica de estudo fica no servidor.
// Conversa: MICROFONE (Whisper, toque para falar e toque de novo para enviar), CÂMERA/GALERIA
// (foto da questão), texto; respostas na tela e, se quiser, faladas.
import { bus, EVENTS } from './core/bus.js';
import { api, serverEvents } from './core/api.js';
import { setState, getState } from './core/state.js';
import { getSettings, applyServerSettings } from './core/settings.js';
import { clientLog } from './core/logger.js';
import { finishListening, configureStt, listenOnce, stopListening, hearingSupported, isListening, lastListenOutcome } from './modules/hearing.js';
import { speak, stopSpeaking, configureVoice, unlockVoice, isSpeaking } from './modules/voice.js';
import { sounds } from './modules/sounds.js';
import * as attach from './modules/attach.js';
import { initMicState, setMicState, notify, setKeepAwake } from './modules/device.js';
import { $, $$, esc, toast } from './ui/dom.js';
import { md } from './ui/md.js';
import { app, loadCatalog, closeSheet } from './ui/shared.js';
import { renderHome } from './ui/home.js';
import { renderQuiz } from './ui/quiz.js';
import { renderCards } from './ui/cards.js';
import { renderMore, renderPlan, renderMethods, renderProgress } from './ui/study-views.js';
import { renderEssay } from './ui/essay.js';
import { renderExam } from './ui/exam.js';
import { renderOfficial } from './ui/official.js';
import { renderSettings, applyLook } from './ui/settings.js';
import { showOnboarding } from './ui/onboarding.js';
import { showAuth } from './ui/auth.js';
import { startSession, currentSession, endChatSession } from './ui/session.js';

const isAndroid = /Android/i.test(navigator.userAgent);
let busy = false;
let serverReachable = true;

// ============================================================ navegação
const RENDER = {
  home: renderHome, quiz: renderQuiz, cards: renderCards, more: renderMore, plan: renderPlan,
  methods: renderMethods, essay: renderEssay, progress: renderProgress, settings: renderSettings, exam: renderExam, official: renderOfficial,
};
const NAV_OF = { home: 'home', chat: 'chat', quiz: 'quiz', cards: 'cards', more: 'more', plan: 'more', methods: 'more', essay: 'more', progress: 'more', settings: 'more', exam: 'quiz', official: 'quiz' };
let view = 'home';
function go(next, opts = {}) {
  if (!document.getElementById(`view-${next}`)) next = 'home';
  closeSheet();
  view = next;
  document.body.dataset.view = next;
  for (const s of $$('.view')) s.hidden = s.id !== `view-${next}`;
  for (const b of $$('.nav button')) b.classList.toggle('on', b.dataset.go === NAV_OF[next]);
  const el = document.getElementById(`view-${next}`);
  if (RENDER[next]) { el.scrollTop = 0; Promise.resolve(RENDER[next](el, opts)).catch((err) => { el.innerHTML = `<div class="card empty">⚠️ ${esc(err.message)}</div>`; }); }
  if (next === 'chat') setTimeout(() => { $('#transcript').scrollTop = $('#transcript').scrollHeight; if (!isAndroid) $('#chat-input').focus(); }, 30);
  try { history.replaceState(null, '', next === 'home' ? '/' : `/#${next}`); } catch {}
}
document.addEventListener('click', (e) => {
  const g = e.target.closest('[data-go]');
  if (g) { e.preventDefault(); go(g.dataset.go); }
});

// ============================================================ conversa
// Última conversa aberta: guardada por pessoa (cada conta volta para a sua).
const chatKey = () => `pitoquinha.chat.${app.me?.id || 'local'}`;
let chatId = null;
function setChat(id) { chatId = id || null; try { if (chatId) localStorage.setItem(chatKey(), chatId); else localStorage.removeItem(chatKey()); } catch {} }

function addMsg(role, text, { source, actions = false, subject = null, images = null } = {}) {
  const box = $('#transcript');
  const div = document.createElement('div');
  div.className = `msg ${role}`;
  if (role === 'pito') div.innerHTML = md(text);
  else div.textContent = text;
  if (images?.length) { const th = document.createElement('div'); th.className = 'thumbs'; for (const src of images.slice(0, 5)) { const im = document.createElement('img'); im.src = src; im.alt = ''; th.appendChild(im); } div.appendChild(th); }
  if (role === 'pito' && source) { const s = document.createElement('small'); s.className = 'src'; s.textContent = source; div.appendChild(s); }
  if (role === 'pito' && actions) {
    const a = document.createElement('div'); a.className = 'msg-actions';
    a.innerHTML = '<button type="button" data-a="again">🔁 Explica de outro jeito</button><button type="button" data-a="cards">🃏 Flashcards disso</button><button type="button" data-a="quiz">✅ Questões disso</button><button type="button" data-a="speak" aria-label="Ouvir esta resposta">🔊</button>';
    a.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.a === 'again') ask('Explica de outro jeito, mais simples e com um exemplo do dia a dia.');
      if (b.dataset.a === 'cards') ask('Cria flashcards disso');
      if (b.dataset.a === 'quiz') go('quiz', { subject, autoStart: !!subject });
      if (b.dataset.a === 'speak') say(text, { force: true });
    });
    div.appendChild(a);
  }
  box.appendChild(div);
  while (box.children.length > 120) box.firstChild.remove();
  box.scrollTop = box.scrollHeight;
  return div;
}

function welcome() {
  const p = app.profile || {};
  addMsg('pito', `Oi${p.studentName ? `, ${p.studentName}` : ''}! 💚 Eu sou a ${p.aiName || 'Pitoquinha'}. Pode me perguntar qualquer dúvida, falar comigo pelo 🎙 ou tirar uma 📷 foto da questão que eu resolvo passo a passo com você.`);
}

async function restoreChat() {
  try { chatId = localStorage.getItem(chatKey()) || null; } catch { chatId = null; }
  if (!chatId) { welcome(); return; }
  try {
    const c = await api.get(`/api/chats/${chatId}`);
    for (const m of c.messages.slice(-30)) addMsg(m.role === 'user' ? 'user' : 'pito', m.text);
  } catch (e) { if (e.status === 404) setChat(null); welcome(); }
}
function newChat() { setChat(null); $('#transcript').innerHTML = ''; welcome(); }

/** Voz: "sempre" fala as respostas; "voz" só quando a pergunta foi falada; "nunca". */
async function say(text, { force = false, fromVoice = false } = {}) {
  const s = getSettings();
  if (!text || !s?.voice?.enabled) return;
  const mode = s.voice.autoSpeak || 'voz';
  if (!force && (s.voice.silent || mode === 'nunca' || (mode === 'voz' && !fromVoice))) return;
  setState('speaking');
  $('#stop-speech').hidden = false;
  try { await speak(text); } catch { /* sem voz no aparelho */ }
  $('#stop-speech').hidden = true;
  if (getState() === 'speaking') setState('standby');
}
function stopAll() { stopSpeaking(); $('#stop-speech').hidden = true; if (getState() === 'speaking') setState('standby'); }
$('#stop-speech').addEventListener('click', stopAll);

async function ask(text, { source = 'text', media = null, show = true } = {}) {
  text = String(text || '').trim();
  if (!text && !media) return;
  if (busy) { toast('Calma, ainda estou pensando na anterior… 🙂'); return; }
  if (view !== 'chat') go('chat');
  busy = true;
  stopAll();
  if (show) addMsg('user', text || (media?.kind === 'video' ? '🎬 Vídeo' : media?.count > 1 ? `📷 ${media.count} fotos` : '📷 Foto'), { images: media?.images });
  setState('thinking');
  const typing = addMsg('pito', '');
  typing.classList.add('typing');
  typing.innerHTML = `<span class="typing-dots"><i></i><i></i><i></i></span> ${media ? (media.kind === 'video' ? 'assistindo…' : 'olhando a foto…') : ''}`;
  let liveText = '';
  const onToken = (delta) => { liveText += delta; typing.classList.remove('typing'); typing.innerHTML = md(liveText); $('#transcript').scrollTop = $('#transcript').scrollHeight; };
  let res;
  try {
    const payload = { text, chatId, source, method: currentSession()?.method || null };
    if (media) res = await api.post('/api/input/media', { ...payload, media }, { timeout: 150000 });
    else {
      try { res = await api.postStream('/api/input/stream', payload, onToken); }
      catch (err) { if (err.status === 404 || err.status === 405) res = await api.post('/api/input', payload, { timeout: 120000 }); else throw err; }
    }
    if (res?.chatId && res.chatId !== chatId) setChat(res.chatId);
    serverReachable = true; updateBanner();
  } catch (err) {
    busy = false; typing.remove();
    if (err.offline) { serverReachable = false; updateBanner(); }
    setState('error'); sounds.error();
    addMsg('system', `⚠️ ${err.message}`);
    return;
  }
  busy = false;
  typing.remove();
  addMsg('pito', res.text, { source: res.source, actions: /^conversation/.test(res.intent || '') && res.success !== false && (res.text || '').length > 160, subject: res.subject });
  if (res.ui?.panel === 'quiz') go('quiz', { subject: res.ui.subject, area: res.ui.area, topic: res.ui.topic, n: res.ui.n, difficulty: res.ui.difficulty, autoStart: true });
  else if (res.ui?.panel === 'cards') refreshBadges();
  // Outras telas: um botão no balão (não tira ela da conversa sem pedir).
  const PANEL_LABEL = { exam: '📝 Abrir simulados', progress: '📈 Ver meu progresso', methods: '🔬 Ver os métodos', essay: '✍️ Abrir a Redação', plan: '📅 Ver a semana', home: '🏠 Ver a missão de hoje', cards: '🃏 Revisar agora' };
  if (res.ui?.panel && PANEL_LABEL[res.ui.panel]) {
    const msgs = $('#transcript').querySelectorAll('.msg.pito'); const last = msgs[msgs.length - 1];
    if (last) { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn small'; b.style.marginTop = '8px'; b.textContent = PANEL_LABEL[res.ui.panel]; b.onclick = () => go(res.ui.panel); last.appendChild(b); }
  }
  await say(res.speech || '', { fromVoice: source === 'voice' });
  if (getState() !== 'error') setState('standby');
}

// ---------- digitar ----------
const input = $('#chat-input');
input.addEventListener('input', () => { input.style.height = 'auto'; input.style.height = `${Math.min(140, input.scrollHeight)}px`; });
input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !isAndroid) { e.preventDefault(); $('#composer').requestSubmit(); } });
$('#composer').addEventListener('submit', (e) => {
  e.preventDefault();
  const v = input.value; input.value = ''; input.style.height = 'auto';
  if (attached.length) { sendWithMedia(v); return; }
  ask(v);
});

// ---------- microfone (Whisper do Groq, a mesma escuta do JARVIS) ----------
let sttCheckedAt = 0;
async function ensureStt(force = false) {
  const s = getSettings();
  if (s?.hearing?.engine === 'browser') { configureStt({ enabled: false }); return; }
  if (!force && Date.now() - sttCheckedAt < 60000) return;
  sttCheckedAt = Date.now();
  try { const r = await api.get('/api/stt', { timeout: 2500 }); configureStt({ enabled: !!r.available }); } catch { /* mantém */ }
}
bus.on('stt:fallback', ({ reason } = {}) => { sttCheckedAt = 0; addMsg('system', `⚠️ A transcrição pelo Whisper falhou (${reason}). Usando o reconhecimento do Google por 1 minuto. Fale de novo.`); });
let listenStarting = false;
async function startListening() {
  if (isListening()) { if (!finishListening()) { stopListening(); setState('standby'); } return; } // 2º toque: envia
  if (listenStarting) return;
  if (!window.isSecureContext) { addMsg('system', '⚠️ O microfone só funciona em http://localhost (ou HTTPS). Abra a Pitoquinha pelo endereço do Termux.'); return; }
  if (!hearingSupported && !navigator.mediaDevices?.getUserMedia) { addMsg('system', 'Este navegador não deixa usar o microfone. Use o Chrome do celular.'); return; }
  listenStarting = true;
  unlockVoice(); sounds.unlock();
  stopAll();
  if (view !== 'chat') go('chat');
  await ensureStt();
  const s = getSettings();
  const usingTap = s?.hearing?.endMode !== 'silence';
  try {
    sounds.activate();
    if (usingTap) toast('🎙 Pode falar. Toque no microfone de novo para enviar.');
    const p = listenOnce({ lang: s?.hearing?.lang || 'pt-BR', silenceMs: s?.hearing?.silenceMs || 1800, manual: usingTap });
    listenStarting = false;
    const text = await p;
    $('#interim').textContent = '';
    if (!text) {
      setState('standby');
      const o = lastListenOutcome();
      if (o.error !== 'aborted') addMsg('system', `🎙 ${!o.started ? 'O microfone não abriu. Toque de novo.' : !o.speech ? 'Não ouvi sua voz. Fale perto do celular, logo depois do sinal.' : 'Ouvi sua voz, mas não virou texto. Tenta de novo?'}`);
      return;
    }
    if (attached.length) await sendWithMedia(text, 'voice');
    else await ask(text, { source: 'voice' });
  } catch (err) {
    $('#interim').textContent = '';
    setState('error'); sounds.error();
    addMsg('system', `⚠️ ${err.message}`);
  } finally { listenStarting = false; }
}
$('#mic-btn').addEventListener('click', startListening);
bus.on(EVENTS.LISTEN_STARTED, () => setState('listening'));
bus.on(EVENTS.LISTEN_ENDED, () => { if (getState() === 'listening') setState('standby'); });
bus.on(EVENTS.VOICE_INTERIM, ({ text }) => { $('#interim').textContent = text; });
bus.on('mic:set', (s) => setMicState(s));

// ---------- fotos e vídeos (📷 câmera direto / 🖼 galeria) ----------
let attached = [];
function renderAttach() {
  const box = $('#attach-preview');
  box.hidden = !attached.length;
  box.replaceChildren(...attached.map((a, i) => {
    const d = document.createElement('div'); d.className = 'att';
    if (a.kind === 'video') { const v = document.createElement('video'); v.src = a.url; v.muted = true; v.playsInline = true; d.appendChild(v); }
    else if (a.thumb) { const im = document.createElement('img'); im.src = a.thumb; im.alt = ''; d.appendChild(im); }
    else d.append('📷');
    const x = document.createElement('button'); x.type = 'button'; x.textContent = '✕'; x.setAttribute('aria-label', 'Remover anexo');
    x.addEventListener('click', () => { URL.revokeObjectURL(a.url); attached.splice(i, 1); renderAttach(); });
    d.appendChild(x); return d;
  }));
  input.placeholder = attached.length ? 'Quer perguntar algo sobre a foto? (ou só envie ➤)' : 'Pergunte qualquer coisa…';
}
async function pickFiles(e) {
  const el = e.target;
  // Copia NA HORA: no Android a permissão de leitura da foto expira logo depois.
  const { copies, failed } = await attach.copyFiles([...el.files]);
  el.value = '';
  if (failed) toast(attach.READ_HELP);
  if (!copies.length) return;
  const { items, note } = attach.classify(copies, attached);
  for (const a of attached) if (!items.includes(a)) URL.revokeObjectURL(a.url);
  attached = items.map((it) => (it.url ? it : { ...it, url: URL.createObjectURL(it.file) }));
  if (note) toast(note);
  renderAttach();
  for (const a of attached) if (a.kind === 'image' && !a.thumb) attach.thumbnail(a.file).then((t) => { if (t) { a.thumb = t; renderAttach(); } }).catch(() => {});
  if (view !== 'chat') go('chat');
  clientLog('camera', `${copies.length} arquivo(s) anexado(s)`);
}
async function sendWithMedia(text, source = 'text') {
  if (busy) { toast('Calma, ainda estou pensando na anterior… 🙂'); return; }
  const items = attached; attached = []; renderAttach();
  let media;
  try {
    setState('thinking');
    media = await attach.prepare(items, (step) => { $('#interim').textContent = step; });
  } catch (err) { setState('standby'); toast(attach.friendlyError(err)); return; }
  finally { $('#interim').textContent = ''; for (const a of items) URL.revokeObjectURL(a.url); }
  return ask(text, { media, source });
}
$('#camera-btn').addEventListener('click', () => $('#camera-input').click());
$('#gallery-btn').addEventListener('click', () => $('#gallery-input').click());
$('#camera-input').addEventListener('change', pickFiles);
$('#gallery-input').addEventListener('change', pickFiles);
/** Atalho usado pelas outras telas (ex.: "📷 Foto da questão" no Início). */
function openCamera() { go('chat'); $('#camera-input').click(); }

// ============================================================ status, configurações, avisos
function updateBanner() {
  const b = $('#banner');
  if (!serverReachable) { b.textContent = '⚠️ Sem conexão com a Pitoquinha. Ela está ligada no Termux?'; b.hidden = false; }
  else if (!navigator.onLine) { b.textContent = '📡 Sem internet: a IA não responde, mas Revisão, Plano e o banco de questões funcionam.'; b.hidden = false; }
  else if (app.status && !app.status.llm?.configured && app.profile?.onboarded) {
    if ((!app.me || app.me.role === 'admin') && app.status.keysLost) b.innerHTML = '🔑 As chaves da IA salvas não puderam ser abertas (a chave de criptografia do servidor mudou). Cole de novo em <a href="#" data-go="settings">Configurações</a>.';
    else if (!app.me || app.me.role === 'admin') b.innerHTML = '🔑 Conecte a IA grátis em <a href="#" data-go="settings">Configurações</a> para conversar e criar questões.';
    else b.textContent = '🔑 A IA ainda não foi ligada. Peça ao administrador da Pitoquinha para conectar as chaves grátis.';
    b.hidden = false;
  }
  else b.hidden = true;
}
async function refreshStatus() {
  try { app.status = await api.get('/api/status', { timeout: 15000 }); serverReachable = true; } catch { serverReachable = false; }
  updateBanner();
  return app.status;
}
async function refreshBadges() {
  try {
    const d = await api.get('/api/study/dashboard');
    app.profile = d.profile;
    const due = d.cards.due;
    const badge = $('#cards-badge'); badge.hidden = !due; badge.textContent = due > 99 ? '99+' : String(due);
    $('#streak b').textContent = d.streak.streak;
    applyLook(getSettings(), app.profile);
    return d;
  } catch { return null; }
}
function applySettings(s) {
  if (!s) return;
  configureVoice({ rate: s.voice.rate, volume: s.voice.volume, pitch: s.voice.pitch, lang: s.voice.lang, voiceName: s.voice.voiceName, engine: s.voice.engine, neuralVoice: s.voice.neuralVoice });
  setKeepAwake(!!s.ui.keepAwake).catch(() => {});
  applyLook(s, app.profile);
}
bus.on(EVENTS.SETTINGS_CHANGED, (s) => { applySettings(s); sttCheckedAt = 0; });

async function onReminder(evt) {
  toast(`⏰ Lembrete: ${evt.payload.text}`, 7000);
  sounds.activate();
  const shown = await notify(`${app.profile?.aiName || 'Pitoquinha'} — Lembrete`, evt.payload.text);
  if (!shown && document.hidden) clientLog('notificacoes', 'Lembrete sem notificação (permissão não concedida)');
  if (!document.hidden) say(`Lembrete: ${evt.payload.text}`, { force: true });
}

function setupServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  navigator.serviceWorker.register('/sw.js').then((reg) => {
    const offer = (w) => { $('#update-bar').hidden = false; $('#update-btn').onclick = () => w.postMessage('SKIP_WAITING'); };
    if (reg.waiting && navigator.serviceWorker.controller) offer(reg.waiting);
    reg.addEventListener('updatefound', () => { const w = reg.installing; w?.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) offer(w); }); });
  }).catch(() => {});
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!reloaded) { reloaded = true; location.reload(); } });
}

// ============================================================ início
Object.assign(app, {
  go, ask, startSession, openCamera, refreshBadges, refreshStatus, newChat, ensureStt,
  refreshHome: () => { if (view === 'home') renderHome($('#view-home')); refreshBadges(); },
  endChatSession,
  currentView: () => view,
});

async function boot() {
  // Cada pessoa entra na sua conta (uma vez só: fica conectada). Sem conta → tela de entrar/criar.
  try {
    const auth = await api.get('/api/auth');
    if (!auth.me) { showAuth(); return; }
    app.me = auth.me;
  } catch (err) { serverReachable = false; updateBanner(); return; }
  try { applyServerSettings(await api.get('/api/settings')); } catch { serverReachable = false; }
  await Promise.all([refreshStatus(), refreshBadges(), loadCatalog().catch(() => null)]);
  applySettings(getSettings());
  initMicState();
  ensureStt();
  serverEvents((evt) => {
    if (evt.type === 'REMINDER_DUE') onReminder(evt);
    if (evt.type === 'MEMORY_LEARNED') toast('🧠 Anotei isso sobre você.');
  });
  setupServiceWorker();
  restoreChat();
  const start = (location.hash || '').slice(1);
  go(RENDER[start] || start === 'chat' ? start : 'home');
  if (serverReachable && app.profile && !app.profile.onboarded) {
    showOnboarding({ onDone: async () => { await refreshBadges(); await refreshStatus(); ensureStt(true); applySettings(getSettings()); go('home'); newChat(); } });
  }
}
window.addEventListener('pito:login', () => { if (!document.getElementById('onboarding').hidden) return; showAuth(); });
window.addEventListener('online', () => { refreshStatus(); toast('Internet de volta. ✨'); });
window.addEventListener('offline', updateBanner);
document.addEventListener('visibilitychange', () => { if (!document.hidden) { refreshStatus(); refreshBadges(); } });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { if (isSpeaking()) stopAll(); else closeSheet(); } });
boot();
