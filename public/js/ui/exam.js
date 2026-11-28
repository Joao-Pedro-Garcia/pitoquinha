// SIMULADO ENEM (tela) — escolher o tipo, fazer a prova com cronômetro (as questões chegam aos
// poucos enquanto ela responde), marcar para revisar, navegar pela grade, entregar e ver o relatório.
// Cada resposta já fica salva no servidor: fechar o app não perde a prova.
import { api } from '../core/api.js';
import { esc, toast } from './dom.js';
import { md } from './md.js';
import { app, cat, loadCatalog, loadingHTML, openSheet, closeSheet } from './shared.js';

const L = ['A', 'B', 'C', 'D', 'E'];
let ex = null; let i = 0; let timer = null; let loadingMore = false;

export async function renderExam(el, opts = {}) {
  await loadCatalog();
  clearInterval(timer);
  const data = await api.get('/api/exams');
  if (opts.id || data.current) {
    ex = opts.id ? await api.get(`/api/exams/${opts.id}`) : data.current;
    if (ex.finishedAt) return report(el);
    i = Math.min(i, Math.max(0, ex.questions.length - 1));
    return play(el);
  }
  menu(el, data);
}

function menu(el, data) {
  const order = ['mini', 'natureza', 'matematica', 'linguagens', 'humanas', 'dia2', 'dia1'];
  el.innerHTML = `
    <div class="view-title"><h2>📝 Simulado ENEM</h2><button class="btn small ghost" type="button" data-go="quiz">‹ Questões</button></div>
    <div class="card soft small">Questões inéditas no estilo ENEM, com o tempo de prova (${data.minPerQuestion} min por questão). Elas vão sendo criadas enquanto você responde. No fim: relatório por área e matéria, os assuntos para estudar e uma <b>nota estimada</b> (só para acompanhar sua evolução — o ENEM usa TRI).</div>
    <div class="list">${order.map((k) => { const t = data.types[k]; return `<button type="button" class="method" data-t="${k}"><span class="ic">${k === 'mini' ? '⚡' : k.startsWith('dia') ? '🗓️' : cat().areas[k]?.emoji || '📝'}</span><span><b>${esc(t.title)}</b><small>${t.n} questões · ${Math.floor((t.n * data.minPerQuestion) / 60)}h${String((t.n * data.minPerQuestion) % 60).padStart(2, '0')}${t.note ? ` · ${esc(t.note)}` : ''}</small></span><span class="sc">›</span></button>`; }).join('')}</div>
    ${data.history.length ? `<div class="card"><h3>Meus simulados</h3><div class="list">${data.history.map((h) => `<button type="button" class="list-item" data-h="${esc(h.id)}" style="border:0;width:100%;text-align:left"><div><b>${esc(h.title)}</b><small>${new Date(h.finishedAt).toLocaleDateString('pt-BR')} · ${h.correct}/${h.total} certas · ${Object.entries(h.byArea).map(([a, g]) => `${esc(cat().areas[a]?.short || a)} ~${g.estimate}`).join(' · ')}</small></div><span>›</span></button>`).join('')}</div></div>` : ''}`;
  el.querySelectorAll('[data-t]').forEach((b) => b.addEventListener('click', async () => {
    const t = data.types[b.dataset.t];
    const body = openSheet(t.title, `<p>${t.n} questões · tempo: <b>${Math.floor((t.n * data.minPerQuestion) / 60)}h${String((t.n * data.minPerQuestion) % 60).padStart(2, '0')}</b>.</p><p class="small muted">Dica: faça num lugar calmo, sem consultar nada, como no dia da prova. Dá para pausar fechando o app: a prova fica salva e o tempo continua contando.</p><button class="btn block" type="button" id="ex-go">Começar agora</button>`);
    body.querySelector('#ex-go').onclick = async (e) => {
      e.currentTarget.disabled = true; e.currentTarget.innerHTML = '<span class="spinner"></span> Preparando as primeiras questões…';
      try { ex = await api.post('/api/exams', { type: b.dataset.t }, { timeout: 150000 }); i = 0; closeSheet(); play(el); } catch (err) { toast(err.message, 5000); closeSheet(); }
    };
  }));
  el.querySelectorAll('[data-h]').forEach((b) => b.addEventListener('click', async () => { ex = await api.get(`/api/exams/${b.dataset.h}`); report(el); }));
}

/** Busca o próximo lote em segundo plano até completar a prova. */
async function fillUp(el) {
  if (loadingMore || !ex || ex.finishedAt || !ex.remaining) return;
  loadingMore = true;
  try {
    while (ex && !ex.finishedAt && ex.remaining > 0) {
      const next = await api.post(`/api/exams/${ex.id}/more`, {}, { timeout: 150000 });
      if (!ex || next.id !== ex.id) break;
      const answers = ex.answers; const flags = ex.flags;
      ex = { ...next, answers, flags };
      if (next.warning && !ex.warned) { ex.warned = true; toast(next.warning, 6000); }
      updateCounter(el);
      if (el.querySelector('#ex-wait')) drawQuestion(el);
    }
  } catch (err) { toast(`Não consegui criar mais questões agora (${err.message}). Tente de novo em instantes.`, 6000); }
  loadingMore = false;
}

const fmt = (ms) => { const s = Math.max(0, Math.round(ms / 1000)); const h = Math.floor(s / 3600); return `${h ? `${h}:` : ''}${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };
function updateCounter(el) {
  const c = el.querySelector('#ex-count');
  if (c) c.textContent = `${Object.keys(ex.answers).length}/${ex.n} respondidas${ex.remaining ? ` · criando ${ex.remaining}…` : ''}`;
}

function play(el) {
  el.innerHTML = `
    <div class="view-title"><h2 style="font-size:1.05rem">${esc(ex.title)}</h2><span class="pill warn timer-pill" id="ex-timer">--:--</span></div>
    <div class="row between small"><span class="muted" id="ex-count"></span><span class="row"><button class="btn small ghost" type="button" id="ex-grid">▦ Questões</button><button class="btn small accent" type="button" id="ex-end">Entregar</button></span></div>
    <div id="ex-q"></div>`;
  const tick = () => {
    const left = Date.parse(ex.deadline) - Date.now();
    const t = el.querySelector('#ex-timer'); if (!t) { clearInterval(timer); return; }
    t.textContent = left > 0 ? fmt(left) : `+${fmt(-left)}`;
    t.className = `pill timer-pill ${left > 0 ? (left < 10 * 60000 ? 'bad' : 'warn') : 'bad'}`;
  };
  tick(); clearInterval(timer); timer = setInterval(tick, 1000);
  updateCounter(el);
  el.querySelector('#ex-grid').onclick = () => grid(el);
  el.querySelector('#ex-end').onclick = () => confirmEnd(el);
  drawQuestion(el);
  fillUp(el);
}

function drawQuestion(el) {
  const box = el.querySelector('#ex-q'); if (!box) return;
  const q = ex.questions[i];
  if (!q) { box.innerHTML = `<div class="card" id="ex-wait">${loadingHTML('Criando a próxima questão…')}</div>`; return; }
  const c = cat();
  const mine = ex.answers[q.id];
  const flagged = ex.flags.includes(q.id);
  box.innerHTML = `
    <div class="card qcard">
      <div class="qmeta"><span class="pill prim">${i + 1}</span><span class="pill">${esc(c.subjects[q.subject]?.emoji || '')} ${esc(q.subjectName || '')}</span>${flagged ? '<span class="pill warn">⚑ revisar</span>' : ''}</div>
      <div class="statement">${esc(q.statement)}</div>
      <div class="opts">${q.options.map((o, k) => `<button type="button" class="opt ${mine === L[k] ? 'sel' : ''}" data-l="${L[k]}"><span class="l">${L[k]}</span><span>${esc(o)}</span></button>`).join('')}</div>
    </div>
    <div class="row between">
      <button class="btn ghost" type="button" id="ex-prev" ${i === 0 ? 'disabled' : ''}>‹</button>
      <button class="btn ghost small" type="button" id="ex-flag">${flagged ? '⚑ Desmarcar' : '⚑ Marcar p/ revisar'}</button>
      <button class="btn" type="button" id="ex-next" ${i >= ex.n - 1 ? 'disabled' : ''}>Próxima ›</button>
    </div>`;
  box.querySelectorAll('.opt').forEach((b) => b.addEventListener('click', async () => {
    const choice = ex.answers[q.id] === b.dataset.l ? null : b.dataset.l; // tocar de novo desmarca
    if (choice) ex.answers[q.id] = choice; else delete ex.answers[q.id];
    box.querySelectorAll('.opt').forEach((x) => x.classList.toggle('sel', x.dataset.l === choice));
    updateCounter(el);
    try { await api.post(`/api/exams/${ex.id}/answer`, { qid: q.id, choice }); } catch (err) { toast(`Não salvou: ${err.message}`); }
  }));
  box.querySelector('#ex-prev').onclick = () => { i--; drawQuestion(el); el.scrollTop = 0; };
  box.querySelector('#ex-next').onclick = () => { i++; drawQuestion(el); el.scrollTop = 0; };
  box.querySelector('#ex-flag').onclick = async () => {
    const on = !ex.flags.includes(q.id);
    ex.flags = on ? [...ex.flags, q.id] : ex.flags.filter((x) => x !== q.id);
    drawQuestion(el);
    try { await api.post(`/api/exams/${ex.id}/answer`, { qid: q.id, choice: ex.answers[q.id] ?? null, flag: on }); } catch { /* segue */ }
  };
}

function grid(el) {
  const body = openSheet('Questões', `<p class="small muted" style="margin-top:0">Verde = respondida · ⚑ = marcada para revisar · cinza = em branco.</p>
    <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(44px,1fr));gap:6px">${Array.from({ length: ex.n }, (_, k) => { const q = ex.questions[k]; const a = q && ex.answers[q.id]; const f = q && ex.flags.includes(q.id); return `<button type="button" class="chip ${a ? 'on' : ''}" data-k="${k}" ${q ? '' : 'disabled'} style="padding:8px 0">${k + 1}${f ? '⚑' : ''}</button>`; }).join('')}</div>`);
  body.querySelectorAll('[data-k]').forEach((b) => b.addEventListener('click', () => { i = Number(b.dataset.k); closeSheet(); drawQuestion(el); }));
}

function confirmEnd(el) {
  const blank = ex.n - Object.keys(ex.answers).length;
  const body = openSheet('Entregar o simulado?', `<p>${blank ? `Você deixou <b>${blank}</b> em branco${ex.remaining ? ` (${ex.remaining} ainda nem foram criadas)` : ''}. No ENEM, em branco conta como erro — vale chutar.` : 'Todas respondidas. 👏'}</p><div class="grid2"><button class="btn ghost" type="button" id="ex-back">Voltar à prova</button><button class="btn accent" type="button" id="ex-ok">Entregar</button></div><button class="link" type="button" id="ex-quit" style="margin-top:8px">Desistir deste simulado</button>`);
  body.querySelector('#ex-back').onclick = closeSheet;
  body.querySelector('#ex-ok').onclick = async (e) => {
    e.currentTarget.disabled = true;
    try { ex = await api.post(`/api/exams/${ex.id}/finish`, {}, { timeout: 60000 }); closeSheet(); clearInterval(timer); report(el); app.refreshBadges(); } catch (err) { toast(err.message); }
  };
  body.querySelector('#ex-quit').onclick = async () => { await api.post(`/api/exams/${ex.id}/abandon`, {}); ex = null; closeSheet(); clearInterval(timer); renderExam(el); };
}

function report(el) {
  const r = ex.result; const c = cat();
  const pct = (g) => (g.total ? Math.round((g.correct / g.total) * 100) : 0);
  el.innerHTML = `
    <div class="view-title"><h2>📊 Resultado</h2><button class="btn small ghost" type="button" id="ex-menu">‹ Simulados</button></div>
    <div class="card" style="text-align:center"><div class="score-big">${r.correct}/${r.total}</div><p style="margin:6px 0 0">${esc(ex.title)}</p><p class="small muted">${r.usedMin} min${r.overtime ? ' (passou do tempo de prova)' : ''} · ${r.minPerQuestion ?? '—'} min por questão${r.blank ? ` · ${r.blank} em branco` : ''}</p></div>
    <div class="card"><h3>Por área · nota estimada</h3>${Object.entries(r.byArea).map(([a, g]) => `<div class="meter-row"><span>${esc(c.areas[a]?.emoji || '')} ${esc(c.areas[a]?.short || a)}</span><div class="bar"><i style="width:${pct(g)}%"></i></div><b>${g.correct}/${g.total}</b></div><p class="small" style="margin:0 0 8px">Nota estimada: <b>~${g.estimate}</b></p>`).join('')}<p class="small muted" style="margin-bottom:0">${esc(r.estimateNote)}</p></div>
    <div class="card"><h3>Por matéria</h3>${Object.entries(r.bySubject).sort((a, b) => pct(a[1]) - pct(b[1])).map(([s, g]) => `<div class="meter-row"><span>${esc(c.subjects[s]?.name || s)}</span><div class="bar"><i style="width:${pct(g)}%"></i></div><b>${pct(g)}%</b></div>`).join('')}</div>
    <div class="card"><h3>Por dificuldade</h3>${['facil', 'media', 'dificil'].filter((d) => r.byDifficulty[d]).map((d) => `<div class="meter-row"><span>${{ facil: 'Fáceis', media: 'Médias', dificil: 'Difíceis' }[d]}</span><div class="bar"><i style="width:${pct(r.byDifficulty[d])}%"></i></div><b>${pct(r.byDifficulty[d])}%</b></div>`).join('')}<p class="small muted" style="margin-bottom:0">Na TRI, errar fáceis e acertar difíceis derruba a nota: garanta primeiro as fáceis.</p></div>
    ${r.study.length ? `<div class="card"><h3>🎯 Estudar agora</h3><div class="list">${r.study.map((t) => `<div class="list-item"><div><b>${esc(t.topic)}</b><small>${esc(c.subjects[t.subject]?.name || '')} · errou ${t.wrong}</small></div><button class="btn small" type="button" data-train="${esc(t.subject)}|${esc(t.topic)}">Treinar</button></div>`).join('')}</div></div>` : ''}
    <div class="card"><h3>Revisar as questões</h3><div class="list">${ex.questions.map((q, k) => { const a = ex.answers[q.id]; const ok = a && a === q.answer; return `<button type="button" class="list-item" data-q="${k}" style="border:0;width:100%;text-align:left"><div><b>${ok ? '✅' : a ? '❌' : '⬜'} ${k + 1}. ${esc(q.subjectName || '')}</b><small>${esc(q.topic || '')} · você: ${a || '—'} · certa: ${esc(q.answer || '?')}</small></div><span>›</span></button>`; }).join('')}</div></div>`;
  el.querySelector('#ex-menu').onclick = () => { ex = null; renderExam(el); };
  el.querySelectorAll('[data-train]').forEach((b) => b.addEventListener('click', () => { const [subject, topic] = b.dataset.train.split('|'); app.go('quiz', { subject, topic, autoStart: true, n: 5 }); }));
  el.querySelectorAll('[data-q]').forEach((b) => b.addEventListener('click', () => {
    const q = ex.questions[Number(b.dataset.q)]; const a = ex.answers[q.id];
    openSheet(`Questão ${Number(b.dataset.q) + 1}`, `<div class="statement">${esc(q.statement)}</div><div class="opts">${q.options.map((o, k) => `<div class="opt ${L[k] === q.answer ? 'right' : L[k] === a ? 'wrong' : ''}"><span class="l">${L[k]}</span><span>${esc(o)}</span></div>`).join('')}</div>${q.explanation ? `<div class="explain">${md(q.explanation)}</div>` : ''}<button class="btn ghost block" type="button" id="ex-ask">💬 Perguntar sobre esta</button>`)
      .querySelector('#ex-ask').onclick = () => { closeSheet(); app.ask(`Sobre esta questão do simulado (${q.subjectName}):\n${q.statement}\n${q.options.map((o, k) => `${L[k]}) ${o}`).join('\n')}\nEu marquei ${a || 'nada'} e a certa é ${q.answer}. Me explica com calma.`); };
  }));
}
