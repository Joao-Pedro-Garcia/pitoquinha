// INÍCIO — saudação, contagem para a prova, missão do dia (blocos do plano) e atalhos.
import { api } from '../core/api.js';
import { esc } from './dom.js';
import { app, cat, loadingHTML } from './shared.js';
import { goalsHTML, celebrate } from './growth.js';

const ICON = { review: '🃏', simulado: '⏱️', essay: '✍️' };
function greeting(name) {
  const h = new Date().getHours();
  return `${h < 5 ? 'Boa madrugada' : h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite'}${name ? `, ${name}` : ''}!`;
}
const PHRASES = ['Um bloco de cada vez. Constância vence talento. 💪', 'Cada questão errada hoje é uma a menos errada no dia da prova.', 'Revisar é o que transforma estudo em nota. 🃏', 'Você está construindo a sua vaga, dia após dia. 🩺', 'Pausa também faz parte do método. Respira e volta. 🌿'];

export async function renderHome(el) {
  if (!el.innerHTML) el.innerHTML = loadingHTML();
  const d = await api.get('/api/study/dashboard');
  app.profile = d.profile;
  const c = cat();
  const subj = (id) => c?.subjects[id];
  const done = d.today.blocks.filter((b) => b.done).length;
  const total = d.today.blocks.length;
  const phrase = PHRASES[new Date().getDate() % PHRASES.length];
  el.innerHTML = `
    <div class="card hero">
      <h2>${esc(greeting(d.profile.studentName))}</h2>
      <p>${esc(phrase)}</p>
      <div class="row">
        ${d.daysToExam != null ? `<span class="count"><b>${d.daysToExam}</b> dias para a prova</span>` : '<span class="count">📅 <a href="#" data-go="settings" style="color:#fff">Informe a data da prova</a></span>'}
        <span class="count">🔥 <b>${d.streak.streak}</b> ${d.streak.streak === 1 ? 'dia seguido' : 'dias seguidos'}</span>
      </div>
    </div>

    <div class="grid2">
      <button class="action primary" type="button" id="h-photo"><span class="ic">📷</span><b>Foto da questão</b><small>Tire a foto e eu resolvo com você</small></button>
      <button class="action" type="button" id="h-ask"><span class="ic">🎙️</span><b>Tirar dúvida</b><small>Fale ou escreva</small></button>
      <button class="action" type="button" id="h-quiz"><span class="ic">✅</span><b>Questões rápidas</b><small>Estilo ENEM, na hora</small></button>
      <button class="action" type="button" data-go="cards"><span class="ic">🃏</span><b>Revisar</b><small>${d.cards.due ? `${d.cards.due} cartão(ões) para hoje` : d.cards.total ? 'Nada vencendo hoje 🎉' : 'Crie seus flashcards'}</small></button>
    </div>

    ${d.exam ? `<button class="card soft" type="button" data-go="exam" style="text-align:left;width:100%;border:0"><b>📝 Simulado em andamento</b><br><span class="small">${esc(d.exam.title)} · ${d.exam.answered}/${d.exam.n} respondidas — toque para continuar</span></button>` : ''}
    ${[0, 1, 2].includes(new Date().getDay()) ? '<button class="card soft" type="button" data-go="progress" style="text-align:left;width:100%;border:0"><b>📊 Seu relatório da semana está pronto</b><br><span class="small">O que melhorou, o que reforçar e o foco da semana.</span></button>' : ''}
    <div class="card">
      <div class="row between"><h3>Missão de hoje · ${esc(d.today.name)}</h3><span class="pill ${done === total && total ? 'ok' : 'prim'}">${done}/${total}</span></div>
      ${d.today.rest || !total ? '<p class="muted">Hoje é descanso no seu plano. Se quiser, faça só a revisão de flashcards (15 min). 💤</p>' : `<div class="blocks">${d.today.blocks.map((b) => `
        <button type="button" class="pblock ${b.done ? 'done' : ''}" data-block="${esc(b.id)}">
          <span class="ic">${b.kind === 'study' ? esc(subj(b.subject)?.emoji || '📘') : ICON[b.kind] || '📘'}</span>
          <span><b>${esc(b.title)}</b><small>${esc(b.subject && b.kind === 'study' ? b.topic : b.topic)}</small><small>${esc(b.methodEmoji || '')} ${esc(b.methodName || '')} · ${b.minutes} min</small></span>
          <span class="go">${b.done ? '✓ Feito' : 'Começar ›'}</span>
        </button>`).join('')}</div>`}
      <div class="row" style="margin-top:10px"><button class="link" type="button" data-go="plan">Ver a semana toda ›</button></div>
    </div>

    ${d.methods.discovery ? `<div class="card soft">
      <h3>🔬 Descobrindo o seu método</h3>
      <p class="small" style="margin:0 0 8px">Estou testando os 10 métodos de estudo com você para descobrir qual faz você aprender mais. Faltam <b>${d.methods.untested}</b> para testar. Depois de cada sessão, dê sua nota — é assim que eu aprendo.</p>
      <div class="bar"><i style="width:${Math.round(((10 - d.methods.untested) / 10) * 100)}%"></i></div>
      ${!d.methods.quizDone ? '<button class="btn small" type="button" data-go="methods" style="margin-top:10px">Responder "Como eu aprendo melhor?"</button>' : ''}
    </div>` : `<div class="card soft"><h3>🏆 Seu método ideal até agora</h3><p style="margin:0">${d.methods.top.slice(0, 2).map((m) => `${esc(c?.methods.find((x) => x.id === m.id)?.emoji || '')} <b>${esc(c?.methods.find((x) => x.id === m.id)?.name || m.id)}</b> (${m.score}/100)`).join(' · ')}</p><button class="link" type="button" data-go="methods">Ver todos os métodos ›</button></div>`}

    ${d.goals?.list?.length ? `<div class="card"><div class="row between"><h3>🎯 Metas</h3><button class="link" type="button" data-go="progress">Ver ›</button></div>${goalsHTML(d.goals.list, { compact: true })}</div>` : ''}
    <div class="card">
      <div class="row between"><h3>Como você está</h3><button class="link" type="button" data-go="progress">Detalhes ›</button></div>
      ${d.areas.map((a) => `<div class="meter-row"><span>${esc(c?.areas[a.area]?.emoji || '')} ${esc(c?.areas[a.area]?.short || a.name)}</span><div class="bar ${a.area === 'redacao' ? 'accent' : ''}"><i style="width:${a.mastery ?? 0}%"></i></div><b>${a.mastery == null ? '—' : `${a.mastery}%`}</b></div>`).join('')}
      <p class="small muted" style="margin:6px 0 0">${d.streak.today.q ? `Hoje: ${d.streak.today.q} questões (${d.streak.today.ok} certas) · ${d.streak.today.min} min de sessão.` : 'As barras enchem conforme você faz questões.'}${d.errors ? ` · <a href="#" id="h-errors">${d.errors} no caderno de erros</a>` : ''}</p>
    </div>`;
  if (d.goals?.fresh?.length) celebrate(d.goals.fresh);
  el.querySelector('#h-photo').onclick = () => app.openCamera();
  el.querySelector('#h-ask').onclick = () => app.go('chat');
  el.querySelector('#h-quiz').onclick = () => app.go('quiz', { autoStart: true, n: 5 });
  el.querySelector('#h-errors')?.addEventListener('click', (e) => { e.preventDefault(); app.go('quiz', { tab: 'errors' }); });
  el.querySelectorAll('[data-block]').forEach((b) => b.addEventListener('click', () => {
    const block = d.today.blocks.find((x) => x.id === b.dataset.block);
    if (block) app.startSession(block);
  }));
}
