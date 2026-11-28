// QUESTÕES — treino (corrige na hora, com explicação) ou simulado (cronômetro de 3 min por
// questão, correção no fim). Erros vão para o Caderno de Erros, que dá para refazer.
import { api } from '../core/api.js';
import { esc, toast } from './dom.js';
import { md } from './md.js';
import { app, cat, loadCatalog, subjectSelect, topicOptions, loadingHTML } from './shared.js';
import { sounds } from '../modules/sounds.js';

const L = ['A', 'B', 'C', 'D', 'E'];
let st = null; // { questions, i, answers: {id: {choice, correct, answer, explanation}}, simulado, deadline, timer, meta }
let last = { subject: '', area: '', topic: '', difficulty: 'auto', n: 5, simulado: false };

export async function renderQuiz(el, opts = {}) {
  await loadCatalog();
  if (opts.tab === 'errors') return renderErrors(el);
  if (opts.subject !== undefined || opts.topic || opts.area) last = { ...last, subject: opts.subject || '', topic: opts.topic || '', area: opts.area || '' };
  if (opts.difficulty) last.difficulty = opts.difficulty; else if (opts.autoStart) last.difficulty = 'auto';
  if (opts.n) last.n = opts.n;
  if (opts.simulado !== undefined) last.simulado = !!opts.simulado;
  if (opts.autoStart) return start(el, last);
  if (st && !st.finished) return renderQuestion(el);
  renderSetup(el);
}

function renderSetup(el) {
  const c = cat();
  el.innerHTML = `
    <div class="view-title"><h2>✅ Questões</h2><button class="btn small ghost" type="button" id="q-errors">📕 Caderno de erros</button></div>
    <div class="entry-grid">
      <button class="action primary" type="button" data-go="exam"><span class="ic">📝</span><b>Simulado ENEM</b><small>Área completa, dia de prova ou mini</small></button>
      <button class="action" type="button" data-go="official"><span class="ic">📄</span><b>Provas oficiais</b><small>INEP + correção pelo gabarito</small></button>
    </div>
    <div class="card"><h3>Treino rápido</h3>
      <div class="seg" role="tablist"><button type="button" class="${last.simulado ? '' : 'on'}" data-mode="treino">Treino</button><button type="button" class="${last.simulado ? 'on' : ''}" data-mode="simulado">Simulado ⏱️</button></div>
      <p class="small muted" id="q-mode-help">${last.simulado ? 'Sem ajuda e com tempo de prova (3 min por questão). Correção no final.' : 'Corrijo na hora e explico cada questão.'}</p>
      <label class="field">Área<select class="input" id="q-area"><option value="">Escolher a matéria ↓</option>${Object.entries(c.areas).filter(([a]) => a !== 'redacao').map(([a, x]) => `<option value="${a}" ${last.area === a ? 'selected' : ''}>${x.emoji} ${esc(x.name)} (misturado)</option>`).join('')}</select></label>
      <label class="field" id="q-subj-wrap">Matéria${subjectSelect('q-subject', { value: last.subject || 'biologia', exclude: ['redacao'] })}</label>
      <label class="field" id="q-topic-wrap">Assunto<select class="input" id="q-topic">${topicOptions(last.subject || 'biologia', last.topic)}</select></label>
      <div class="grid2">
        <label class="field">Dificuldade<select class="input" id="q-diff">${[['auto', '✨ Se adapta a você'], ['facil', 'Fácil'], ['media', 'Média'], ['dificil', 'Difícil']].map(([v, l]) => `<option value="${v}" ${last.difficulty === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
        <label class="field">Quantidade<select class="input" id="q-n">${[3, 5, 10].map((n) => `<option ${last.n === n ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
      </div>
      <button class="btn block" type="button" id="q-go" style="margin-top:12px">Começar</button>
      <p class="small muted" style="margin-bottom:0">As questões são inéditas, criadas pela IA no estilo do ENEM (não são de provas oficiais). Sem internet, uso o banco próprio da Pitoquinha.</p>
    </div>`;
  const area = el.querySelector('#q-area'); const subj = el.querySelector('#q-subject');
  const sync = () => { el.querySelector('#q-subj-wrap').hidden = !!area.value; el.querySelector('#q-topic-wrap').hidden = !!area.value; };
  sync();
  area.onchange = sync;
  subj.onchange = () => { el.querySelector('#q-topic').innerHTML = topicOptions(subj.value); };
  el.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => {
    last.simulado = b.dataset.mode === 'simulado';
    el.querySelectorAll('[data-mode]').forEach((x) => x.classList.toggle('on', x === b));
    el.querySelector('#q-mode-help').textContent = last.simulado ? 'Sem ajuda e com tempo de prova (3 min por questão). Correção no final.' : 'Corrijo na hora e explico cada questão.';
  }));
  el.querySelector('#q-errors').onclick = () => renderErrors(el);
  el.querySelector('#q-go').onclick = () => {
    last = { ...last, area: area.value, subject: area.value ? '' : subj.value, topic: area.value ? '' : el.querySelector('#q-topic').value, difficulty: el.querySelector('#q-diff').value, n: Number(el.querySelector('#q-n').value) };
    start(el, last);
  };
}

async function start(el, o) {
  clearInterval(st?.timer);
  el.innerHTML = `<div class="view-title"><h2>✅ Questões</h2></div><div class="card">${loadingHTML('Criando questões inéditas para você… (pode levar uns segundos)')}</div>`;
  let r;
  try { r = await api.post('/api/quiz/generate', { subject: o.subject || null, area: o.area || null, topic: o.topic || null, difficulty: o.difficulty, n: o.n }, { timeout: 150000 }); }
  catch (err) { el.innerHTML = `<div class="card empty">⚠️ ${esc(err.message)}<br><br><button class="btn" type="button" id="q-back">Voltar</button></div>`; el.querySelector('#q-back').onclick = () => renderSetup(el); return; }
  if (r.warning) toast(r.warning, 6000);
  st = { questions: r.questions, i: 0, answers: {}, picks: {}, simulado: !!o.simulado, meta: r, startedAt: Date.now() };
  if (st.simulado) {
    st.deadline = Date.now() + st.questions.length * 180000;
    st.timer = setInterval(() => { const t = el.querySelector('#q-timer'); if (!t) return; const left = st.deadline - Date.now(); if (left <= 0) { clearInterval(st.timer); finish(el); return; } t.textContent = fmt(left); }, 1000);
  }
  renderQuestion(el);
}
const fmt = (ms) => { const s = Math.max(0, Math.round(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

function renderQuestion(el) {
  const q = st.questions[st.i];
  const ans = st.answers[q.id];
  const pick = st.picks[q.id];
  const c = cat();
  el.innerHTML = `
    <div class="view-title"><h2>${st.simulado ? '⏱️ Simulado' : '✅ Treino'}</h2>${st.simulado ? `<span class="pill warn timer-pill" id="q-timer">${fmt(st.deadline - Date.now())}</span>` : `<button class="btn small ghost" type="button" id="q-quit">Sair</button>`}</div>
    <div class="progress-dots">${st.questions.map((x, i) => `<i class="${i === st.i ? 'cur' : st.answers[x.id] ? (st.answers[x.id].correct ? 'ok' : 'bad') : st.picks[x.id] ? 'cur' : ''}"></i>`).join('')}</div>
    <div class="card qcard">
      <div class="qmeta"><span class="pill prim">${esc(c.subjects[q.subject]?.emoji || '')} ${esc(q.subjectName || '')}</span>${q.topic ? `<span class="pill">${esc(q.topic)}</span>` : ''}${q.difficulty ? `<span class="pill">${esc({ facil: 'fácil', media: 'média', dificil: 'difícil' }[q.difficulty] || q.difficulty)}</span>` : ''}${q.verified ? '<span class="pill ok" title="Outra IA resolveu sem ver o gabarito e chegou na mesma resposta">✓ conferida</span>' : ''}<span class="pill">${st.i + 1}/${st.questions.length}</span></div>
      <div class="statement">${esc(q.statement)}</div>
      <div class="opts">${q.options.map((o, i) => {
        const l = L[i];
        let cls = '';
        if (ans) cls = l === ans.answer ? 'right' : l === ans.choice ? 'wrong' : '';
        else if (pick === l) cls = 'sel';
        return `<button type="button" class="opt ${cls}" data-l="${l}" ${ans ? 'disabled' : ''}><span class="l">${l}</span><span>${esc(o)}</span></button>`;
      }).join('')}</div>
      ${ans ? `<div class="explain"><b>${ans.correct ? '🎉 Acertou!' : `❌ A resposta é ${ans.answer}.`}</b>${ans.explanation ? `<div>${md(ans.explanation)}</div>` : ''}</div>` : ''}
    </div>
    <div class="row between">
      <button class="btn ghost" type="button" id="q-prev" ${st.i === 0 ? 'disabled' : ''}>‹ Anterior</button>
      ${ans && !st.simulado ? '<button class="btn ghost small" type="button" id="q-why">💬 Perguntar sobre esta</button>' : ''}
      ${st.i < st.questions.length - 1 ? `<button class="btn" type="button" id="q-next" ${!st.simulado && !ans ? 'disabled' : ''}>Próxima ›</button>` : `<button class="btn accent" type="button" id="q-end" ${!st.simulado && !ans ? 'disabled' : ''}>${st.simulado ? 'Entregar' : 'Ver resultado'}</button>`}
    </div>`;
  el.querySelectorAll('.opt').forEach((b) => b.addEventListener('click', () => choose(el, q, b.dataset.l)));
  el.querySelector('#q-prev').onclick = () => { st.i--; renderQuestion(el); };
  el.querySelector('#q-next')?.addEventListener('click', () => { st.i++; renderQuestion(el); });
  el.querySelector('#q-end')?.addEventListener('click', () => finish(el));
  el.querySelector('#q-quit')?.addEventListener('click', () => { st = null; renderSetup(el); });
  el.querySelector('#q-why')?.addEventListener('click', () => {
    const a = st.answers[q.id];
    app.ask(`Sobre esta questão de ${q.subjectName}:\n${q.statement}\n${q.options.map((o, i) => `${L[i]}) ${o}`).join('\n')}\nEu marquei ${a.choice} e a resposta é ${a.answer}. Me explica com calma onde eu errei e como pensar numa questão assim.`);
  });
}

async function choose(el, q, l) {
  if (st.simulado) { st.picks[q.id] = l; renderQuestion(el); return; }
  if (st.answers[q.id]) return;
  try {
    const r = await api.post('/api/quiz/answer', { id: q.id, choice: l });
    st.answers[q.id] = { choice: l, ...r };
    r.correct ? sounds.done() : sounds.error();
    renderQuestion(el);
  } catch (err) { toast(err.message); }
}

async function finish(el) {
  clearInterval(st.timer);
  if (st.simulado) {
    for (const q of st.questions) {
      if (st.answers[q.id]) continue;
      const l = st.picks[q.id];
      if (!l) { st.answers[q.id] = { choice: null, correct: false, answer: '?', explanation: '' }; continue; }
      try { const r = await api.post('/api/quiz/answer', { id: q.id, choice: l }); st.answers[q.id] = { choice: l, ...r }; } catch { /* segue */ }
    }
  }
  st.finished = true;
  const total = st.questions.length;
  const ok = st.questions.filter((q) => st.answers[q.id]?.correct).length;
  const mins = Math.round((Date.now() - st.startedAt) / 60000);
  const pctOk = Math.round((ok / total) * 100);
  el.innerHTML = `
    <div class="view-title"><h2>Resultado</h2></div>
    <div class="card" style="text-align:center">
      <div class="score-big">${ok}/${total}</div>
      <p style="margin:6px 0 0">${pctOk >= 80 ? 'Mandou muito bem! 🎉' : pctOk >= 50 ? 'Bom caminho! Vamos revisar os erros. 💪' : 'Errar aqui é ótimo: é aqui que se aprende. Bora revisar! 🌱'}</p>
      <p class="small muted">${mins} min${st.simulado ? ` · ${total * 3} min de tempo de prova` : ''}</p>
    </div>
    <div class="card"><h3>Revisão</h3><div class="list">${st.questions.map((q, i) => { const a = st.answers[q.id] || {}; return `<button type="button" class="list-item" data-i="${i}" style="border:0;text-align:left;width:100%"><div><b>${a.correct ? '✅' : '❌'} Questão ${i + 1}</b><small>${esc(q.topic || q.subjectName || '')} · você: ${a.choice || '—'} · certa: ${esc(a.answer || '?')}</small></div><span>›</span></button>`; }).join('')}</div></div>
    <div class="grid2"><button class="btn ghost" type="button" id="q-again">Fazer outras</button><button class="btn" type="button" id="q-errs">📕 Caderno de erros</button></div>`;
  el.querySelectorAll('[data-i]').forEach((b) => b.addEventListener('click', () => { st.simulado = false; st.i = Number(b.dataset.i); renderQuestion(el); }));
  el.querySelector('#q-again').onclick = () => { st = null; renderSetup(el); };
  el.querySelector('#q-errs').onclick = () => { st = null; renderErrors(el); };
  app.refreshBadges();
}

async function renderErrors(el) {
  el.innerHTML = `<div class="view-title"><h2>📕 Caderno de erros</h2><button class="btn small ghost" type="button" id="e-back">‹ Questões</button></div>${loadingHTML()}`;
  el.querySelector('#e-back').onclick = () => { st = null; renderSetup(el); };
  const { errors } = await api.get('/api/quiz/errors');
  const c = cat();
  const body = errors.length ? `<p class="small muted">Refaça cada questão. Acertando 2 vezes seguidas, ela sai do caderno. 🎯</p><div class="list">${errors.map((e) => `<div class="list-item"><div><b>${esc(c.subjects[e.subject]?.emoji || '')} ${esc(e.question.subjectName || '')}${e.topic ? ` · ${esc(e.topic)}` : ''}</b><small>${esc(e.question.statement.slice(0, 120))}…</small><small>Tentativas: ${e.attempts} · acertos seguidos: ${e.streak}/2</small></div>${e.question.options?.length ? `<button class="btn small" type="button" data-redo="${esc(e.qid)}">Refazer</button>` : `<button class="btn small ghost" type="button" data-del="${esc(e.qid)}">Remover</button>`}</div>`).join('')}</div>` : '<div class="card empty">Seu caderno de erros está vazio. 🎉<br>As questões que você errar aparecem aqui para revisar.</div>';
  el.innerHTML = `<div class="view-title"><h2>📕 Caderno de erros</h2><button class="btn small ghost" type="button" id="e-back">‹ Questões</button></div>${body}`;
  el.querySelector('#e-back').onclick = () => { st = null; renderSetup(el); };
  el.querySelectorAll('[data-redo]').forEach((b) => b.addEventListener('click', () => redo(el, errors.find((x) => x.qid === b.dataset.redo))));
  el.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', async () => { await api.del(`/api/quiz/errors/${b.dataset.del}`); renderErrors(el); }));
}

function redo(el, e) {
  const q = e.question;
  el.innerHTML = `<div class="view-title"><h2>📕 Refazer</h2><button class="btn small ghost" type="button" id="e-back">‹ Caderno</button></div>
    <div class="card qcard"><div class="qmeta"><span class="pill prim">${esc(q.subjectName || '')}</span>${q.topic ? `<span class="pill">${esc(q.topic)}</span>` : ''}</div><div class="statement">${esc(q.statement)}</div>
    <div class="opts">${q.options.map((o, i) => `<button type="button" class="opt" data-l="${L[i]}"><span class="l">${L[i]}</span><span>${esc(o)}</span></button>`).join('')}</div><div id="e-res"></div></div>`;
  el.querySelector('#e-back').onclick = () => renderErrors(el);
  el.querySelectorAll('.opt').forEach((b) => b.addEventListener('click', async () => {
    const r = await api.post('/api/quiz/answer', { id: q.id, choice: b.dataset.l, review: true });
    el.querySelectorAll('.opt').forEach((x) => { x.disabled = true; if (x.dataset.l === r.answer) x.classList.add('right'); else if (x === b) x.classList.add('wrong'); });
    el.querySelector('#e-res').innerHTML = `<div class="explain"><b>${r.correct ? (r.inErrors ? '🎉 Acertou! Mais uma vez certa e ela sai do caderno.' : '🎉 Acertou de novo! Saiu do caderno.') : `❌ A resposta é ${r.answer}.`}</b>${r.explanation ? `<div>${md(r.explanation)}</div>` : ''}</div><button class="btn block" type="button" id="e-next" style="margin-top:10px">Voltar ao caderno</button>`;
    el.querySelector('#e-next').onclick = () => renderErrors(el);
  }));
}
