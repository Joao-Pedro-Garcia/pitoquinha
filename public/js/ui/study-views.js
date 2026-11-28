// Telas: MAIS (menu), PLANO da semana, MÉTODOS (os 10 e qual funciona para ela), PROGRESSO.
import { api } from '../core/api.js';
import { esc, toast } from './dom.js';
import { app, cat, loadCatalog, loadingHTML, openSheet, closeSheet } from './shared.js';
import { goalsCard, badgesHTML, essayChartHTML, weeklyCard, celebrate } from './growth.js';

// ---------------------------------------------------------------- MAIS
export function renderMore(el) {
  el.innerHTML = `
    <div class="view-title"><h2>Mais</h2></div>
    <div class="more-grid">
      <button class="action" type="button" data-go="plan"><span class="ic">📅</span><b>Plano da semana</b><small>Montado para você</small></button>
      <button class="action" type="button" data-go="methods"><span class="ic">🔬</span><b>Métodos de estudo</b><small>Os 10 e o seu ideal</small></button>
      <button class="action" type="button" data-go="essay"><span class="ic">✍️</span><b>Redação</b><small>Correção pelas 5 competências</small></button>
      <button class="action" type="button" data-go="progress"><span class="ic">📈</span><b>Progresso</b><small>Relatório da semana, metas e conquistas</small></button>
      <button class="action" type="button" data-go="exam"><span class="ic">📝</span><b>Simulado ENEM</b><small>Com tempo de prova e relatório</small></button>
      <button class="action" type="button" data-go="official"><span class="ic">📄</span><b>Provas oficiais</b><small>INEP + gabarito</small></button>
      <button class="action" type="button" id="m-errors"><span class="ic">📕</span><b>Caderno de erros</b><small>Refazer o que errou</small></button>
      <button class="action" type="button" id="m-new-chat"><span class="ic">🗨️</span><b>Nova conversa</b><small>Começar do zero</small></button>
      <button class="action" type="button" data-go="settings"><span class="ic">⚙️</span><b>Configurações</b><small>Perfil, IA grátis, voz, tema</small></button>
    </div>`;
  el.querySelector('#m-errors').onclick = () => app.go('quiz', { tab: 'errors' });
  el.querySelector('#m-new-chat').onclick = () => { app.newChat(); app.go('chat'); };
}

// ---------------------------------------------------------------- PLANO
const KIND_IC = { review: '🃏', simulado: '⏱️', essay: '✍️' };
export async function renderPlan(el) {
  await loadCatalog();
  el.innerHTML = loadingHTML();
  const [plan, methods] = await Promise.all([api.get('/api/plan'), api.get('/api/methods')]);
  const c = cat();
  const todayWd = new Date().getDay();
  const mins = {};
  for (const d of plan.days) for (const b of d.blocks) { const k = b.subject || b.kind; mins[k] = (mins[k] || 0) + b.minutes; }
  const label = (k) => c.subjects[k]?.name || { review: 'Revisão', simulado: 'Simulado' }[k] || k;
  const top = Object.entries(mins).sort((a, b) => b[1] - a[1]).slice(0, 6);
  el.innerHTML = `
    <div class="view-title"><h2>📅 Plano da semana</h2><button class="btn small ghost" type="button" id="p-rebuild">↻ Refazer</button></div>
    <div class="card soft small">
      Montei sua semana pela ênfase de <b>${esc(c.tracks[app.profile?.track]?.name || 'Medicina')}</b> (${esc(c.tracks[app.profile?.track]?.hint || '')}), pelo que mais cai no ENEM e pelos assuntos em que você está mais fraca.
      ${methods.discovery ? ' Os métodos variam de propósito: estou testando qual funciona melhor para você.' : ' Os métodos seguem o que mais funciona para você.'}
    </div>
    <div class="card"><h3>Tempo por matéria</h3>${top.map(([k, m]) => `<div class="meter-row"><span>${esc(label(k))}</span><div class="bar"><i style="width:${Math.round((m / top[0][1]) * 100)}%"></i></div><b>${Math.round(m / 6) / 10}h</b></div>`).join('')}</div>
    ${plan.days.map((d) => `<div class="day ${d.weekday === todayWd ? 'today' : ''}"><h4><span>${esc(d.name)}${d.weekday === todayWd ? ' · hoje' : ''}</span><small class="muted">${Math.round(d.minutes / 6) / 10}h</small></h4>
      <div class="blocks">${d.blocks.map((b) => `<button type="button" class="pblock ${b.done ? 'done' : ''}" data-b="${esc(b.id)}"><span class="ic">${b.kind === 'study' ? esc(c.subjects[b.subject]?.emoji || '📘') : KIND_IC[b.kind] || '📘'}</span><span><b>${esc(b.title)}</b><small>${esc(b.topic || '')}</small><small>${esc(c.methods.find((m) => m.id === b.method)?.emoji || '')} ${esc(c.methods.find((m) => m.id === b.method)?.name || '')} · ${b.minutes} min</small></span><span class="go">${b.done ? '✓' : '›'}</span></button>`).join('')}</div></div>`).join('')}
    <p class="small muted">Dias de descanso e horas por dia: Configurações → Perfil.</p>`;
  el.querySelector('#p-rebuild').onclick = async () => { await api.post('/api/plan/rebuild'); toast('Plano refeito! ✨'); renderPlan(el); };
  el.querySelectorAll('[data-b]').forEach((b) => b.addEventListener('click', () => {
    for (const d of plan.days) { const blk = d.blocks.find((x) => x.id === b.dataset.b); if (blk) app.startSession({ ...blk, methodName: c.methods.find((m) => m.id === blk.method)?.name }); }
  }));
}

// ---------------------------------------------------------------- MÉTODOS
export async function renderMethods(el) {
  await loadCatalog();
  el.innerHTML = loadingHTML();
  const r = await api.get('/api/methods');
  const c = cat();
  const det = (id) => r.details.find((m) => m.id === id);
  const best = r.methods.find((m) => m.n > 0);
  el.innerHTML = `
    <div class="view-title"><h2>🔬 Métodos de estudo</h2></div>
    <div class="card hero">
      ${best && !r.discovery ? `<h2>${esc(det(best.id).emoji)} ${esc(det(best.id).name)}</h2><p>É o método que mais está funcionando para você (${best.score}/100, ${best.n} sessões). Continue avaliando as sessões para eu ajustar.</p>`
        : `<h2>Descobrindo o seu jeito de aprender</h2><p>Testados: ${10 - r.untested} de 10 · ${r.totalSessions} sessões avaliadas. Cada sessão que você termina e avalia me ensina o que funciona para você.</p>`}
    </div>
    <div class="card">
      <div class="row between"><h3>Como você aprende melhor?</h3>${r.quizDone ? '<span class="pill ok">respondido</span>' : '<span class="pill warn">2 min</span>'}</div>
      <p class="small muted" style="margin-top:0">Oito perguntas rápidas dão o ponto de partida. Quem decide de verdade são os seus resultados nas sessões.</p>
      <button class="btn ${r.quizDone ? 'ghost' : ''} block" type="button" id="m-quiz">${r.quizDone ? 'Refazer questionário' : 'Responder agora'}</button>
    </div>
    <div class="card"><h3>Ranking para você</h3><div class="list">${r.methods.map((m) => `<button type="button" class="method" data-m="${esc(m.id)}"><span class="ic">${esc(det(m.id).emoji)}</span><span><b>${esc(det(m.id).name)}</b><small>${esc(det(m.id).short)}</small><small>${m.n ? `${m.n} sessão(ões) · nota média ${m.avgRating ?? '—'}/5${m.accuracy != null ? ` · acertos ${m.accuracy}%` : ''}` : 'ainda não testado'} · confiança ${esc(m.confidence)}</small><span class="bar" style="margin-top:6px;display:block"><i style="width:${m.score}%"></i></span></span><span class="sc">${m.score}</span></button>`).join('')}</div></div>
    <p class="small muted">A pontuação junta a nota que você dá à sessão (como se sentiu e quanto aprendeu) e os acertos no teste rápido do fim.</p>`;
  el.querySelector('#m-quiz').onclick = () => styleQuiz(() => renderMethods(el));
  el.querySelectorAll('[data-m]').forEach((b) => b.addEventListener('click', () => {
    const m = det(b.dataset.m);
    const body = openSheet(`${m.emoji} ${m.name}`, `<p>${esc(m.short)}</p><p class="small muted">${esc(m.why)}</p><h3>Passo a passo</h3><ol class="steps">${m.steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol><button class="btn block" type="button" id="m-go">Estudar com este método agora</button>`);
    body.querySelector('#m-go').onclick = () => { closeSheet(); app.startSession({ kind: 'study', method: m.id, minutes: m.minutes, title: m.name, topic: '', subject: null, free: true }); };
  }));
  void c;
}

/** Questionário "Como você aprende melhor?" (também usado no primeiro acesso). */
export function styleQuiz(onDone, { container = null } = {}) {
  const qs = cat().styleQuiz;
  const answers = [];
  let i = 0;
  const host = container || openSheet('Como você aprende melhor?', '');
  const draw = () => {
    const q = qs[i];
    host.innerHTML = `<div class="ob-steps">${qs.map((_, k) => `<i class="${k <= i ? 'on' : ''}"></i>`).join('')}</div>
      <p class="quiz-q">${i + 1}. ${esc(q.q)}</p>
      <div class="list">${q.options.map((o, k) => `<button type="button" class="chip" style="text-align:left;border-radius:14px;padding:12px" data-k="${k}">${esc(o)}</button>`).join('')}</div>
      ${i > 0 ? '<button class="link" type="button" id="sq-back">‹ Voltar</button>' : ''}`;
    host.querySelectorAll('[data-k]').forEach((b) => b.addEventListener('click', async () => {
      answers[i] = Number(b.dataset.k);
      if (i < qs.length - 1) { i++; draw(); return; }
      host.innerHTML = loadingHTML('Calculando…');
      try { await api.post('/api/methods/quiz', { answers }); toast('Pronto! Já ajustei seu plano. ✨'); } catch (err) { toast(err.message); }
      if (!container) closeSheet();
      onDone?.();
    }));
    host.querySelector('#sq-back')?.addEventListener('click', () => { i--; draw(); });
  };
  draw();
}

// ---------------------------------------------------------------- PROGRESSO
export async function renderProgress(el) {
  await loadCatalog();
  el.innerHTML = loadingHTML();
  const p = await api.get('/api/progress');
  const c = cat();
  const maxMin = Math.max(30, ...p.streak.week.map((d) => d.min + d.q * 2));
  const wd = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
  el.innerHTML = `
    <div class="view-title"><h2>📈 Progresso</h2></div>
    <div class="card" id="pg-week"></div>
    <div class="card" id="pg-goals"></div>
    <div class="card" id="pg-badges"></div>
    <div class="grid3">
      <div class="card" style="text-align:center"><div class="score-big" style="font-size:1.8rem">🔥${p.streak.streak}</div><small class="muted">dias seguidos</small></div>
      <div class="card" style="text-align:center"><div class="score-big" style="font-size:1.8rem">${p.streak.totalQuestions}</div><small class="muted">questões</small></div>
      <div class="card" style="text-align:center"><div class="score-big" style="font-size:1.8rem">${p.streak.accuracy == null ? '—' : `${p.streak.accuracy}%`}</div><small class="muted">de acertos</small></div>
    </div>
    <div class="card"><h3>Últimos 7 dias</h3><div class="week">${p.streak.week.map((d) => `<div><i style="height:${Math.round(((d.min + d.q * 2) / maxMin) * 90)}%"></i>${wd[new Date(`${d.date}T12:00:00`).getDay()]}</div>`).join('')}</div><p class="small muted" style="margin-bottom:0">Minutos de sessão + questões feitas. Total: ${Math.round(p.streak.totalMinutes / 6) / 10}h de sessões.</p></div>
    <div class="card"><h3>Domínio por área</h3>${p.mastery.areas.map((a) => `<div class="meter-row"><span>${esc(c.areas[a.area].emoji)} ${esc(c.areas[a.area].short)}</span><div class="bar"><i style="width:${a.mastery ?? 0}%"></i></div><b>${a.mastery == null ? '—' : `${a.mastery}%`}</b></div>`).join('')}</div>
    <div class="card"><h3>Por matéria</h3>${p.mastery.subjects.length ? p.mastery.subjects.sort((a, b) => a.mastery - b.mastery).map((s) => `<div class="meter-row"><span>${esc(c.subjects[s.subject]?.emoji || '')} ${esc(s.name)}</span><div class="bar"><i style="width:${s.mastery}%"></i></div><b>${s.mastery}%</b></div>`).join('') : '<p class="muted">Faça questões para ver seu domínio por matéria.</p>'}</div>
    <div class="card"><h3>🎯 Assuntos para reforçar</h3>${p.mastery.weak.length ? `<div class="list">${p.mastery.weak.map((t) => `<div class="list-item"><div><b>${esc(t.topic)}</b><small>${esc(c.subjects[t.subject]?.name || '')} · ${t.correct}/${t.seen} certas · domínio ${t.mastery}%</small></div><button class="btn small" type="button" data-train="${esc(t.subject)}|${esc(t.topic)}">Treinar</button></div>`).join('')}</div>` : '<p class="muted">Ainda não há dados suficientes (2 questões por assunto).</p>'}</div>
    <div class="card"><h3>✍️ Evolução da redação</h3>${essayChartHTML(p.essays)}</div>
    <div class="card"><h3>✍️ Redações</h3>${p.essays.length ? `<div class="list">${p.essays.slice(0, 8).map((e) => `<div class="list-item"><div><b>${e.total}/1000</b><small>${esc(e.theme || 'Tema livre')} · ${new Date(e.at).toLocaleDateString('pt-BR')}</small></div></div>`).join('')}</div>` : '<p class="muted">Nenhuma redação corrigida ainda.</p>'}</div>
    <div class="card"><h3>Sessões recentes</h3>${p.sessions.length ? `<div class="list">${p.sessions.map((s) => `<div class="list-item"><div><b>${esc(c.methods.find((m) => m.id === s.method)?.emoji || '')} ${esc(c.methods.find((m) => m.id === s.method)?.name || s.method)}</b><small>${esc(c.subjects[s.subject]?.name || 'Livre')}${s.topic ? ` · ${esc(s.topic)}` : ''} · ${s.minutes} min${s.rating ? ` · nota ${s.rating}/5` : ''}${s.quiz ? ` · teste ${s.quiz.correct}/${s.quiz.total}` : ''}</small></div><small class="muted">${new Date(s.at).toLocaleDateString('pt-BR')}</small></div>`).join('')}</div>` : '<p class="muted">Comece um bloco da Missão de hoje.</p>'}</div>`;
  el.querySelectorAll('[data-train]').forEach((b) => b.addEventListener('click', () => { const [subject, topic] = b.dataset.train.split('|'); app.go('quiz', { subject, topic, autoStart: true, n: 5 }); }));
  const badges = el.querySelector('#pg-badges');
  goalsCard(el.querySelector('#pg-goals'), () => app.refreshBadges()).then((r) => { badges.innerHTML = badgesHTML(r.badges); celebrate(r.fresh); }).catch((err) => { badges.innerHTML = `<p class="muted">${esc(err.message)}</p>`; });
  weeklyCard(el.querySelector('#pg-week')).catch((err) => { el.querySelector('#pg-week').innerHTML = `<p class="muted">Relatório indisponível: ${esc(err.message)}</p>`; });
}
