// CONFIGURAÇÕES — perfil da estudante, IA grátis (Groq + Gemini, ou as chaves do JARVIS),
// voz e microfone, aparência, lembretes, memória e backup.
import { api } from '../core/api.js';
import { getSettings, saveSettings } from '../core/settings.js';
import { listVoices, speak, waitVoices } from '../modules/voice.js';
import { notificationState, NOTIFICATION_HELP } from '../modules/device.js';
import { enablePush, pushState } from '../modules/push.js';
import { $, esc, toast, confirmButton } from './dom.js';
import { app, cat, loadCatalog, loadingHTML } from './shared.js';

const WD = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

/** Cores pela trilha, tema claro/escuro e o nome no topo. */
export function applyLook(s, profile) {
  const c = cat();
  const p = profile || app.profile;
  if (p && c) {
    const t = c.tracks[p.track] || c.tracks.medicina;
    document.body.dataset.track = s?.ui?.accent && s.ui.accent !== 'trilha' ? s.ui.accent : t.theme;
    $('#brand-sub').textContent = `Rumo à ${p.track === 'outro' && p.customCourse ? p.customCourse : t.name} ${t.emoji}`;
    $('#ai-name').textContent = p.aiName || 'Pitoquinha';
    document.title = p.aiName || 'Pitoquinha';
  }
  if (s?.ui) {
    if (s.ui.theme === 'claro' || s.ui.theme === 'escuro') document.body.dataset.theme = s.ui.theme; else delete document.body.dataset.theme;
    document.body.dataset.font = s.ui.fontSize === 'grande' ? 'grande' : 'normal';
  }
}

export function profileForm(p, c, { compact = false } = {}) {
  return `
    <label class="field">Seu nome<input class="input" id="pf-name" maxlength="40" value="${esc(p.studentName)}" placeholder="Como você quer ser chamada?"></label>
    ${compact ? '' : `<label class="field">Nome da IA<input class="input" id="pf-ai" maxlength="30" value="${esc(p.aiName)}"></label>`}
    <div class="field"><span>Curso que você quer</span><div class="track-grid">${Object.entries(c.tracks).map(([id, t]) => `<button type="button" class="track ${id === 'medicina' ? 'main' : ''} ${p.track === id ? 'on' : ''}" data-track="${id}"><span>${t.emoji}</span><span><b>${esc(t.name)}</b>${id === 'medicina' ? `<br><small class="muted">${esc(t.hint)}</small>` : ''}</span></button>`).join('')}</div></div>
    <label class="field" id="pf-custom-wrap" ${p.track === 'outro' ? '' : 'hidden'}>Qual curso?<input class="input" id="pf-custom" maxlength="50" value="${esc(p.customCourse)}"></label>
    <label class="field">⭐ Prova mais importante<select class="input" id="pf-main">${c.targets.map((t) => `<option value="${t.id}" ${p.mainTarget === t.id ? 'selected' : ''}>${esc(t.name)}${t.state ? ` (${esc(t.state)})` : ''}</option>`).join('')}</select></label>
    <div class="field"><span>Outras onde quer tentar</span>
      ${[['nacional', ''], ['federal', 'Federais'], ['estadual', 'Estaduais']].map(([g, label]) => `${label ? `<small class="muted">${label}</small>` : ''}<div class="chips">${c.targets.filter((t) => t.group === g).map((t) => `<button type="button" class="chip ${p.targets.includes(t.id) ? 'on' : ''}" data-target="${t.id}" title="${esc(t.info)}">${esc(t.name)}</button>`).join('')}</div>`).join('')}
      <input class="input" id="pf-other" maxlength="120" value="${esc(p.otherTargets)}" placeholder="Outras (digite)"></div>
    <div class="grid2">
      <label class="field">Data da prova<input class="input" type="date" id="pf-date" value="${esc(p.examDate)}"></label>
      <label class="field">Horas por dia<select class="input" id="pf-hours">${[1, 1.5, 2, 3, 4, 5, 6, 8, 10].map((h) => `<option value="${h}" ${Number(p.hoursPerDay) === h ? 'selected' : ''}>${String(h).replace('.', ',')} h</option>`).join('')}</select></label>
    </div>
    <div class="field"><span>Dias de estudo</span><div class="chips">${WD.map((d, i) => `<button type="button" class="chip ${p.studyDays.includes(i) ? 'on' : ''}" data-day="${i}">${d}</button>`).join('')}</div></div>
    <div class="grid2">
      <label class="field">Língua estrangeira<select class="input" id="pf-lang"><option value="ingles" ${p.language !== 'espanhol' ? 'selected' : ''}>🇺🇸 Inglês</option><option value="espanhol" ${p.language === 'espanhol' ? 'selected' : ''}>🇪🇸 Espanhol</option></select></label>
      <label class="field">Seu nível hoje<select class="input" id="pf-level">${[['iniciante', 'Começando'], ['intermediario', 'Intermediário'], ['avancado', 'Avançado']].map(([v, l]) => `<option value="${v}" ${p.level === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    </div>`;
}

export function bindProfileForm(root) {
  root.querySelectorAll('[data-track]').forEach((b) => b.addEventListener('click', () => { root.querySelectorAll('[data-track]').forEach((x) => x.classList.toggle('on', x === b)); root.querySelector('#pf-custom-wrap').hidden = b.dataset.track !== 'outro'; }));
  root.querySelectorAll('[data-target],[data-day]').forEach((b) => b.addEventListener('click', () => b.classList.toggle('on')));
}

export function readProfileForm(root) {
  const v = (id) => root.querySelector(id)?.value;
  const out = {
    studentName: v('#pf-name'), track: root.querySelector('[data-track].on')?.dataset.track || 'medicina', customCourse: v('#pf-custom') || '',
    targets: [...root.querySelectorAll('[data-target].on')].map((b) => b.dataset.target), mainTarget: v('#pf-main'), otherTargets: v('#pf-other') || '',
    examDate: v('#pf-date') || '', hoursPerDay: Number(v('#pf-hours')), studyDays: [...root.querySelectorAll('[data-day].on')].map((b) => Number(b.dataset.day)),
    language: v('#pf-lang'), level: v('#pf-level'),
  };
  if (root.querySelector('#pf-ai')) out.aiName = v('#pf-ai');
  return out;
}

/** Bloco da IA grátis (usado aqui e no primeiro acesso). */
export async function aiBlockHTML() {
  const [groq, gem, jarvis] = await Promise.all([api.get('/api/ai/online').catch(() => null), api.get('/api/ai/gemini').catch(() => null), api.get('/api/ai/jarvis').catch(() => ({ found: false }))]);
  return `
    ${jarvis.found ? `<div class="card soft"><b>🤖 Achei o JARVIS neste celular</b> com ${[jarvis.groq && 'Groq', jarvis.gemini && 'Gemini'].filter(Boolean).join(' e ')}. Quer usar as mesmas chaves grátis aqui? (O JARVIS continua igualzinho.)<br><button class="btn small" type="button" id="ai-jarvis" style="margin-top:8px">Usar as chaves do JARVIS</button></div>` : ''}
    <div class="status-line"><span class="dot ${groq?.configured ? 'ok' : ''}"></span><b>Groq</b> — conversa, microfone (Whisper) e questões <span class="muted small" id="groq-state">${groq?.configured ? `· conectado (${esc(groq.model)})` : '· não conectado'}</span></div>
    <details class="help"><summary>Como pegar a chave grátis do Groq</summary><ol class="small"><li>No Chrome, abra <b>console.groq.com</b> e entre com a conta Google.</li><li>Toque em <b>API Keys</b> → <b>Create API Key</b>, dê o nome Pitoquinha e <b>copie</b>.</li><li>Cole abaixo e toque em <b>Salvar</b>.</li></ol></details>
    <div class="key-box"><input class="input" id="groq-key" type="password" placeholder="Cole a chave do Groq (gsk_…)" autocomplete="off" spellcheck="false"><button class="btn small" type="button" id="groq-save">Salvar</button></div>
    <div class="status-line" style="margin-top:12px"><span class="dot ${gem?.configured ? 'ok' : ''}"></span><b>Google Gemini</b> — enxerga FOTOS (questões, redação à mão) <span class="muted small" id="gem-state">${gem?.configured ? `· conectado (${esc(gem.model)})` : '· não conectado'}</span></div>
    <details class="help"><summary>Como pegar a chave grátis do Gemini</summary><ol class="small"><li>No Chrome, abra <b>aistudio.google.com</b> e entre com a conta Google (aceite os termos).</li><li>Toque em <b>Get API key</b> → <b>Create API key</b> e <b>copie</b>.</li><li>Cole abaixo e toque em <b>Salvar</b>.</li></ol></details>
    <div class="key-box"><input class="input" id="gem-key" type="password" placeholder="Cole a chave do Gemini" autocomplete="off" spellcheck="false"><button class="btn small" type="button" id="gem-save">Salvar</button></div>
    <p class="small muted">Tudo grátis, sem cartão. As chaves ficam só no celular, criptografadas. As perguntas e fotos passam pelos servidores do Groq/Google para a IA responder.</p>`;
}

export function bindAiBlock(root, onChange = () => {}) {
  const save = async (btnId, inputId, url, stateId) => {
    const btn = root.querySelector(btnId); const inp = root.querySelector(inputId);
    btn.onclick = async () => {
      if (!inp.value.trim()) { toast('Cole a chave primeiro.'); return; }
      btn.disabled = true; btn.innerHTML = '<span class="spinner"></span>';
      try { const r = await api.post(url, { key: inp.value }, { timeout: 30000 }); inp.value = ''; root.querySelector(stateId).textContent = `· conectado (${r.model})`; root.querySelector(stateId).previousElementSibling.previousElementSibling.classList.add('ok'); toast('Conectado! ✨'); onChange(); }
      catch (err) { toast(err.message, 6000); }
      btn.disabled = false; btn.textContent = 'Salvar';
    };
  };
  save('#groq-save', '#groq-key', '/api/ai/online', '#groq-state');
  save('#gem-save', '#gem-key', '/api/ai/gemini', '#gem-state');
  root.querySelector('#ai-jarvis')?.addEventListener('click', async (e) => {
    const b = e.currentTarget; b.disabled = true; b.innerHTML = '<span class="spinner"></span> Testando…';
    try {
      const r = await api.post('/api/ai/jarvis', {}, { timeout: 40000 });
      if (r.groq) { root.querySelector('#groq-state').textContent = `· conectado (${r.groq})`; root.querySelector('#groq-state').parentElement.querySelector('.dot').classList.add('ok'); }
      if (r.gemini) { root.querySelector('#gem-state').textContent = `· conectado (${r.gemini})`; root.querySelector('#gem-state').parentElement.querySelector('.dot').classList.add('ok'); }
      toast(r.errors?.length ? `Parcial: ${r.errors.join('; ')}` : 'Chaves do JARVIS conectadas! ✨', 6000);
      b.closest('.card').remove();
      onChange();
    } catch (err) { toast(err.message, 6000); b.disabled = false; b.textContent = 'Usar as chaves do JARVIS'; }
  });
}

export async function renderSettings(el) {
  await loadCatalog();
  el.innerHTML = loadingHTML();
  const c = cat();
  const admin = !app.me || app.me.role === 'admin';
  const [p, s, aiHTML] = await Promise.all([api.get('/api/profile'), Promise.resolve(getSettings()), admin ? aiBlockHTML() : Promise.resolve('')]);
  await waitVoices(800).catch(() => {});
  const voices = listVoices('pt');
  el.innerHTML = `
    <div class="view-title"><h2>⚙️ Configurações</h2></div>
    <div class="card"><h3>👩‍🎓 Perfil</h3>${profileForm(p, c)}<button class="btn block" type="button" id="pf-save" style="margin-top:12px">Salvar perfil</button><button class="btn ghost block" type="button" id="pf-redo" style="margin-top:8px">↺ Refazer as perguntas do começo</button></div>
    ${app.me ? `<div class="card"><h3>🔐 Minha conta</h3><p style="margin-top:0">Você entrou como <b>${esc(app.me.name)}</b>${admin ? ' (administrador)' : ''}. Tudo seu fica salvo nesta conta.</p><button class="btn small ghost" type="button" id="acc-out">Sair da conta</button></div>` : ''}
    ${admin ? `<div class="card"><h3>🧠 Inteligência (grátis) <span class="pill warn">só administrador</span></h3>${aiHTML}</div>` : ''}
    ${admin && app.me ? '<div class="card"><h3>👥 Pessoas <span class="pill warn">só administrador</span></h3><div class="list" id="ppl-list"></div><label class="row" style="margin-top:10px"><input type="checkbox" id="ppl-signup"> Deixar pessoas novas criarem conta</label><p class="small muted" id="ppl-cloud"></p><p class="small muted">Você só vê o resumo de quem permitir em Configurações. As conversas de ninguém aparecem aqui.</p></div>' : ''}
    <div class="card"><h3>🎙️ Voz e microfone</h3>
      <label class="field">Falar as respostas<select class="input" data-k="voice.autoSpeak">${[['voz', 'Só quando eu falar pelo microfone'], ['sempre', 'Sempre'], ['nunca', 'Nunca (só na tela)']].map(([v, l]) => `<option value="${v}" ${s.voice.autoSpeak === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <label class="field" style="margin-top:10px">Voz<select class="input" data-k="voice.voiceName"><option value="">Automática</option>${voices.map((v) => `<option ${s.voice.voiceName === v.name ? 'selected' : ''}>${esc(v.name)}</option>`).join('')}</select></label>
      <div class="grid2" style="margin-top:10px">
        <label class="field">Velocidade<input type="range" min="0.7" max="1.5" step="0.05" value="${s.voice.rate}" data-k="voice.rate" data-num></label>
        <label class="field">Tom<input type="range" min="0.6" max="1.6" step="0.05" value="${s.voice.pitch}" data-k="voice.pitch" data-num></label>
      </div>
      <button class="btn small ghost" type="button" id="v-test" style="margin-top:8px">🔊 Testar voz</button>
      <label class="field" style="margin-top:12px">Microfone termina quando…<select class="input" data-k="hearing.endMode"><option value="tap" ${s.hearing.endMode !== 'silence' ? 'selected' : ''}>Eu tocar de novo (melhor para perguntas longas)</option><option value="silence" ${s.hearing.endMode === 'silence' ? 'selected' : ''}>Eu parar de falar</option></select></label>
      <label class="field" style="margin-top:10px">Quem transcreve a voz<select class="input" data-k="hearing.engine"><option value="auto" ${s.hearing.engine !== 'browser' ? 'selected' : ''}>Whisper do Groq (entende voz baixa — recomendado)</option><option value="browser" ${s.hearing.engine === 'browser' ? 'selected' : ''}>Reconhecimento do Google</option></select></label>
    </div>
    <div class="card"><h3>⏱️ Sessões</h3><div class="grid2">
      <label class="field">Foco (Pomodoro)<select class="input" data-k="study.focusMin" data-num>${[15, 20, 25, 30, 40, 50].map((m) => `<option value="${m}" ${s.study.focusMin === m ? 'selected' : ''}>${m} min</option>`).join('')}</select></label>
      <label class="field">Pausa<select class="input" data-k="study.breakMin" data-num>${[3, 5, 10, 15].map((m) => `<option value="${m}" ${s.study.breakMin === m ? 'selected' : ''}>${m} min</option>`).join('')}</select></label></div>
      <label class="row" style="margin-top:10px"><input type="checkbox" data-k="ui.keepAwake" ${s.ui.keepAwake ? 'checked' : ''}> Manter a tela ligada com a Pitoquinha aberta</label>
    </div>
    <div class="card"><h3>🎨 Aparência</h3>
      <div class="grid2"><label class="field">Tema<select class="input" data-k="ui.theme">${[['auto', 'Automático'], ['claro', 'Claro'], ['escuro', 'Escuro']].map(([v, l]) => `<option value="${v}" ${s.ui.theme === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <label class="field">Letra<select class="input" data-k="ui.fontSize"><option value="normal">Normal</option><option value="grande" ${s.ui.fontSize === 'grande' ? 'selected' : ''}>Grande</option></select></label></div>
      <label class="field" style="margin-top:10px">Cores<select class="input" data-k="ui.accent">${[['trilha', 'Do meu curso'], ['medicina', 'Verde-água (Medicina)'], ['direito', 'Azul e dourado'], ['engenharia', 'Laranja'], ['humanas', 'Roxo'], ['neutro', 'Índigo']].map(([v, l]) => `<option value="${v}" ${(s.ui.accent || 'trilha') === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    </div>
    <div class="card"><h3>🔔 Avisos no celular</h3>
      <div class="switch-row"><span>Lembrete diário para estudar</span><input type="checkbox" id="nt-daily" ${s.notifications?.daily ? 'checked' : ''}></div>
      <label class="field">Horário<input class="input" type="time" id="nt-time" value="${esc(s.notifications?.dailyTime || '19:00')}"></label>
      <div class="switch-row"><span>Aviso do relatório da semana (domingo, 18h)</span><input type="checkbox" id="nt-weekly" ${s.notifications?.weekly !== false ? 'checked' : ''}></div>
      <p class="small" id="n-state"></p>
      <div class="row"><button class="btn small" type="button" id="n-ask">Ativar notificações neste celular</button><button class="btn small ghost" type="button" id="n-test">Testar</button></div>
      <p class="small muted">As notificações chegam mesmo com a Pitoquinha fechada, desde que o servidor esteja ligado (no Termux ou na internet).</p>
    </div>
    <div class="card"><h3>⏰ Lembretes</h3><p class="small muted" style="margin-top:0">Diga na conversa: “me lembra de revisar genética amanhã às 19h”.</p><div class="list" id="t-list"></div></div>
    ${app.me && !admin ? `<div class="card"><h3>🤝 Administrador</h3><div class="switch-row"><span>Deixar o administrador ver o resumo do meu progresso (dias seguidos, tempo, questões). Nunca as conversas.</span><input type="checkbox" id="pf-share" ${p.shareProgress ? 'checked' : ''}></div></div>` : ''}
    <div class="card"><h3>🧠 O que eu sei sobre você</h3><div class="list" id="mem-list"></div><label class="row" style="margin-top:10px"><input type="checkbox" data-k="privacy.autoMemory" ${s.privacy.autoMemory ? 'checked' : ''}> Aprender sozinha com as conversas</label></div>
    ${admin ? `<div class="card"><h3>💾 Backup</h3><p class="small muted" style="margin-top:0">Todo dia eu guardo uma cópia do seu progresso (sem as chaves). Com <code>termux-setup-storage</code>, a cópia vai também para Documentos/PITOQUINHA-backups.</p><div class="list" id="b-list"></div><button class="btn small ghost" type="button" id="b-now" style="margin-top:8px">Fazer backup agora</button></div>` : ''}
    <p class="small muted" style="text-align:center">Pitoquinha v${esc(app.status?.version || '')} · feita com a mesma tecnologia do JARVIS 💚</p>`;
  bindProfileForm(el);
  el.querySelector('#pf-save').onclick = async () => {
    try { app.profile = await api.put('/api/profile', readProfileForm(el)); applyLook(getSettings(), app.profile); toast('Perfil salvo! O plano foi ajustado. ✨'); app.refreshBadges(); } catch (err) { toast(err.message); }
  };
  if (admin) bindAiBlock(el, () => { app.refreshStatus(); app.ensureStt(true); });
  el.querySelector('#pf-redo').onclick = async () => { await api.put('/api/profile', { onboarded: false }); location.reload(); };
  el.querySelector('#acc-out')?.addEventListener('click', async () => { await api.post('/api/auth/logout').catch(() => {}); location.reload(); });
  const drawPeople = async () => {
    const box = el.querySelector('#ppl-list'); if (!box) return;
    const r = await api.get('/api/admin/overview');
    el.querySelector('#ppl-signup').checked = r.signupAllowed;
    const cl = el.querySelector('#ppl-cloud');
    if (cl) cl.textContent = r.cloud.enabled ? `☁️ Cópia na nuvem: ${r.cloud.repo}${r.cloud.lastPushAt ? ` · última ${new Date(r.cloud.lastPushAt).toLocaleString('pt-BR')}` : ''}${r.cloud.lastError ? ` · ⚠️ ${r.cloud.lastError}` : ''}` : '☁️ Cópia na nuvem desligada (veja docs/HOSPEDAGEM.md para ligar).';
    box.innerHTML = r.users.map((u) => `<div class="list-item"><div><b>${esc(u.name)}${u.role === 'admin' ? ' ⭐' : ''}</b><small>${u.lastLoginAt ? `entrou ${new Date(u.lastLoginAt).toLocaleDateString('pt-BR')}` : `criada ${new Date(u.createdAt).toLocaleDateString('pt-BR')}`}</small><small>${u.shared ? `🔥 ${u.streak} dia(s) · ${Math.round(u.weekMinutes / 6) / 10}h e ${u.weekQuestions} questões nesta semana${u.accuracy != null ? ` · ${u.accuracy}% de acertos` : ''}${u.lastActive ? ` · ativa em ${u.lastActive.split('-').reverse().join('/')}` : ''}` : '🔒 progresso não compartilhado'}</small></div>${u.role === 'admin' ? '' : `<span class="row"><button class="btn small ghost" type="button" data-pin="${esc(u.id)}">Nova senha</button><button class="icon-btn" type="button" data-rm="${esc(u.id)}" aria-label="Apagar conta de ${esc(u.name)}">🗑️</button></span>`}</div>`).join('');
    box.querySelectorAll('[data-pin]').forEach((b) => b.addEventListener('click', async () => {
      const pin = window.prompt('Nova senha (4 a 8 números) para esta pessoa:');
      if (!pin) return;
      try { await api.post(`/api/admin/users/${b.dataset.pin}/pin`, { pin }); toast('Senha trocada. Avise a pessoa. 🔑'); } catch (err) { toast(err.message); }
    }));
    box.querySelectorAll('[data-rm]').forEach((b) => confirmButton(b, async () => { try { await api.del(`/api/admin/users/${b.dataset.rm}?confirm=true`); toast('Conta apagada (os dados ficaram guardados no backup).'); drawPeople(); } catch (err) { toast(err.message); } }, 'Apagar?'));
  };
  drawPeople().catch(() => {});
  el.querySelector('#ppl-signup')?.addEventListener('change', async (e) => { await api.put('/api/admin/signup', { allow: e.target.checked }); toast(e.target.checked ? 'Novas contas liberadas.' : 'Novas contas fechadas.'); });
  el.querySelectorAll('[data-k]').forEach((inp) => inp.addEventListener('change', async () => {
    const [a, b] = inp.dataset.k.split('.');
    let v = inp.type === 'checkbox' ? inp.checked : inp.value;
    if (inp.dataset.num !== undefined) v = Number(v);
    await saveSettings({ [a]: { [b]: v } });
  }));
  el.querySelector('#v-test').onclick = () => speak(`Oi${p.studentName ? `, ${p.studentName}` : ''}! Eu sou a ${p.aiName}. Bora estudar?`).catch(() => toast('Este aparelho não tem voz em português.'));
  // lembretes
  const drawTasks = async () => {
    const { tasks } = await api.get('/api/tasks');
    el.querySelector('#t-list').innerHTML = tasks.length ? tasks.map((t) => `<div class="list-item"><div><b>${esc(t.text)}</b><small>${t.dueAt ? new Date(t.dueAt).toLocaleString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : 'sem horário'}</small></div><button class="btn small ghost" type="button" data-done="${esc(t.id)}">✓</button></div>`).join('') : '<p class="muted small">Nenhum lembrete.</p>';
    el.querySelectorAll('[data-done]').forEach((b) => b.addEventListener('click', async () => { await api.patch(`/api/tasks/${b.dataset.done}`, { action: 'done' }); drawTasks(); }));
  };
  drawTasks().catch(() => {});
  const ns = async () => {
    const st = await pushState();
    el.querySelector('#n-state').textContent = st.subscribed ? '✅ Notificações ativas neste celular.' : st.supported ? (NOTIFICATION_HELP[notificationState()] || '') : 'Este navegador não recebe notificações com o app fechado; os avisos aparecem quando a Pitoquinha estiver aberta.';
    el.querySelector('#n-ask').hidden = st.subscribed || !st.supported || notificationState() === 'denied';
  };
  ns();
  el.querySelector('#n-ask').onclick = async (e) => { e.currentTarget.disabled = true; try { await enablePush(); toast('Notificações ativadas! 🔔'); } catch (err) { toast(err.message, 6000); } e.currentTarget.disabled = false; ns(); };
  el.querySelector('#n-test').onclick = async () => { try { const r = await api.post('/api/push/test'); toast(r.sent ? 'Enviei uma notificação de teste. 🔔' : 'Nenhum aparelho com notificação ativa. Toque em "Ativar" primeiro.'); } catch (err) { toast(err.message); } };
  const saveN = () => saveSettings({ notifications: { daily: el.querySelector('#nt-daily').checked, dailyTime: el.querySelector('#nt-time').value || '19:00', weekly: el.querySelector('#nt-weekly').checked } });
  el.querySelector('#nt-daily').onchange = async (e) => { await saveN(); if (e.target.checked) { const st = await pushState(); if (!st.subscribed && st.supported) { try { await enablePush(); toast('Lembrete diário ligado! 🔔'); } catch (err) { toast(err.message, 6000); } ns(); } else toast('Lembrete diário ligado! 🔔'); } };
  el.querySelector('#nt-time').onchange = saveN; el.querySelector('#nt-weekly').onchange = saveN;
  el.querySelector('#pf-share')?.addEventListener('change', async (e) => { await api.put('/api/profile', { shareProgress: e.target.checked }); toast(e.target.checked ? 'O administrador poderá ver o resumo do seu progresso.' : 'Resumo do progresso agora é só seu.'); });
  // memória
  const drawMem = async () => {
    const m = await api.get('/api/memory');
    const items = [...m.facts, ...m.preferences];
    el.querySelector('#mem-list').innerHTML = items.length ? items.map((x) => `<div class="list-item"><div><b>${esc(x.secret ? '🔒 protegido' : x.text)}</b><small>${x.source === 'auto' ? 'aprendido na conversa' : 'anotado'}</small></div><button class="icon-btn" type="button" data-mem="${esc(x.id)}" aria-label="Apagar">🗑️</button></div>`).join('') : '<p class="muted small">Ainda não anotei nada. Conte sobre você na conversa!</p>';
    el.querySelectorAll('[data-mem]').forEach((b) => confirmButton(b, async () => { await api.del(`/api/memory/${b.dataset.mem}`); drawMem(); }, 'Apagar?'));
  };
  drawMem().catch(() => {});
  // backup
  const drawBackups = async () => {
    const r = await api.get('/api/backups');
    el.querySelector('#b-list').innerHTML = r.backups.slice(0, 5).map((b) => `<div class="list-item"><div><b>${esc(b.name)}</b><small>${Math.round(b.bytes / 1024)} KB</small></div><button class="btn small ghost" type="button" data-restore="${esc(b.name)}">Restaurar</button></div>`).join('') || '<p class="muted small">Nenhum backup ainda.</p>';
    el.querySelectorAll('[data-restore]').forEach((b) => confirmButton(b, async () => { try { await api.post(`/api/backups/restore?confirm=true`, { name: b.dataset.restore }); toast('Backup restaurado. Recarregando…'); setTimeout(() => location.reload(), 1200); } catch (err) { toast(err.message); } }, 'Tem certeza?'));
  };
  if (admin) drawBackups().catch(() => {});
  if (admin) el.querySelector('#b-now').onclick = async () => { await api.post('/api/backups'); toast('Backup feito! 💾'); drawBackups(); };
}
