// REVISÃO — flashcards com repetição espaçada. Revisar os do dia, criar à mão ou pela IA.
import { api } from '../core/api.js';
import { esc, toast, confirmButton } from './dom.js';
import { app, cat, loadCatalog, subjectSelect, loadingHTML, openSheet, closeSheet } from './shared.js';

let queue = []; let idx = 0; let reviewed = 0;

export async function renderCards(el) {
  await loadCatalog();
  el.innerHTML = loadingHTML();
  const { cards, stats } = await api.get('/api/cards');
  const c = cat();
  const due = cards.filter((x) => Date.parse(x.due) <= Date.now());
  el.innerHTML = `
    <div class="view-title"><h2>🃏 Revisão</h2><button class="btn small" type="button" id="c-new">＋ Criar</button></div>
    <div class="grid3">
      <div class="card" style="text-align:center"><div class="score-big" style="font-size:1.8rem">${stats.due}</div><small class="muted">para hoje</small></div>
      <div class="card" style="text-align:center"><div class="score-big" style="font-size:1.8rem">${stats.total}</div><small class="muted">no total</small></div>
      <div class="card" style="text-align:center"><div class="score-big" style="font-size:1.8rem">${stats.mature}</div><small class="muted">já fixados</small></div>
    </div>
    ${stats.due ? `<button class="btn block accent" type="button" id="c-start">▶ Revisar ${stats.due} cartão(ões) agora</button>` : `<div class="card soft">${stats.total ? '🎉 Nada para revisar hoje. Os cartões voltam no dia certo — é isso que grava na memória.' : 'Você ainda não tem flashcards. Crie à mão, peça para a IA ou, na conversa, toque em “🃏 Flashcards disso”.'}</div>`}
    <div class="card">
      <h3>✨ Criar com a IA</h3>
      <div class="grid2"><label class="field">Matéria${subjectSelect('c-subj', { value: 'biologia' })}</label><label class="field">Quantos<select class="input" id="c-n"><option>5</option><option selected>8</option><option>12</option></select></label></div>
      <label class="field" style="margin-top:8px">Assunto<input class="input" id="c-topic" placeholder="Ex.: ciclo de Krebs, leis de Newton, Era Vargas"></label>
      <button class="btn block" type="button" id="c-gen" style="margin-top:10px">Criar flashcards</button>
    </div>
    <div class="card"><h3>Meus cartões</h3>
      <input class="input" id="c-search" placeholder="Procurar…" type="search" style="margin-bottom:10px">
      <div class="list" id="c-list"></div>
    </div>`;
  const drawList = (q = '') => {
    const n = q.toLowerCase();
    const items = cards.filter((x) => !n || x.front.toLowerCase().includes(n) || x.back.toLowerCase().includes(n)).slice().reverse().slice(0, 200);
    el.querySelector('#c-list').innerHTML = items.length ? items.map((x) => `<div class="list-item"><div><b>${esc(x.front)}</b><small>${esc(c.subjects[x.subject]?.name || 'Geral')} · volta ${relDue(x.due)}${x.lapses ? ` · errou ${x.lapses}×` : ''}</small></div><button class="icon-btn" type="button" data-del="${esc(x.id)}" aria-label="Apagar cartão">🗑️</button></div>`).join('') : '<p class="muted">Nenhum cartão.</p>';
    el.querySelectorAll('[data-del]').forEach((b) => confirmButton(b, async () => { await api.del(`/api/cards/${b.dataset.del}`); toast('Cartão apagado.'); renderCards(el); app.refreshBadges(); }, 'Apagar?'));
  };
  drawList();
  el.querySelector('#c-search').oninput = (e) => drawList(e.target.value);
  el.querySelector('#c-start')?.addEventListener('click', () => { queue = due.sort(() => Math.random() - 0.5); idx = 0; reviewed = 0; review(el); });
  el.querySelector('#c-new').onclick = () => newCard(el);
  el.querySelector('#c-gen').onclick = async (e) => {
    const b = e.currentTarget; b.disabled = true; b.innerHTML = '<span class="spinner"></span> Criando…';
    try {
      const r = await api.post('/api/cards/generate', { subject: el.querySelector('#c-subj').value, topic: el.querySelector('#c-topic').value, n: Number(el.querySelector('#c-n').value) }, { timeout: 120000 });
      toast(`✨ ${r.cards.length} cartões criados!`);
      renderCards(el); app.refreshBadges();
    } catch (err) { toast(err.message, 5000); b.disabled = false; b.textContent = 'Criar flashcards'; }
  };
}

function relDue(iso) {
  const d = Math.ceil((Date.parse(iso) - Date.now()) / 86400000);
  return d <= 0 ? 'hoje' : d === 1 ? 'amanhã' : `em ${d} dias`;
}
const NEXT = { errei: 'amanhã', dificil: 'em breve', bom: 'mais tarde', facil: 'bem depois' };

function review(el) {
  if (idx >= queue.length) {
    el.innerHTML = `<div class="view-title"><h2>🃏 Revisão</h2></div><div class="card" style="text-align:center"><div class="score-big">🎉</div><h3>Revisão concluída!</h3><p>${reviewed} cartão(ões) revisado(s). Amanhã tem mais — constância é tudo.</p><button class="btn" type="button" id="c-done">Voltar</button></div>`;
    el.querySelector('#c-done').onclick = () => renderCards(el);
    app.refreshBadges();
    return;
  }
  const card = queue[idx];
  const c = cat();
  el.innerHTML = `
    <div class="view-title"><h2>🃏 ${idx + 1} de ${queue.length}</h2><button class="btn small ghost" type="button" id="c-stop">Parar</button></div>
    <div class="flash" id="flash" role="button" tabindex="0" aria-label="Virar cartão">
      <div class="flash-inner">
        <div class="flash-face"><small>${esc(c.subjects[card.subject]?.name || 'Pergunta')}</small>${esc(card.front)}<p class="small muted" style="margin-top:16px">Pense na resposta e toque para virar</p></div>
        <div class="flash-face flash-back"><small>Resposta</small>${esc(card.back)}</div>
      </div>
    </div>
    <div class="grades" id="grades" hidden>
      ${['errei', 'dificil', 'bom', 'facil'].map((g) => `<button type="button" class="g-${g}" data-g="${g}">${{ errei: 'Errei', dificil: 'Difícil', bom: 'Bom', facil: 'Fácil' }[g]}<small>${NEXT[g]}</small></button>`).join('')}
    </div>`;
  const flip = () => { el.querySelector('#flash').classList.add('flipped'); el.querySelector('#grades').hidden = false; };
  el.querySelector('#flash').onclick = flip;
  el.querySelector('#flash').onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); flip(); } };
  el.querySelector('#c-stop').onclick = () => renderCards(el);
  el.querySelectorAll('[data-g]').forEach((b) => b.addEventListener('click', async () => {
    try { await api.post(`/api/cards/${card.id}/review`, { grade: b.dataset.g }); } catch (err) { toast(err.message); }
    if (b.dataset.g === 'errei') queue.push(card); // volta no fim da fila de hoje
    reviewed++; idx++; review(el);
  }));
}

function newCard(el) {
  const body = openSheet('Novo flashcard', `
    <label class="field">Frente (pergunta)<textarea class="input" id="n-front" rows="3" style="min-height:80px" placeholder="Ex.: Qual organela faz a respiração celular?"></textarea></label>
    <label class="field">Verso (resposta)<textarea class="input" id="n-back" rows="3" style="min-height:80px" placeholder="Ex.: A mitocôndria."></textarea></label>
    <label class="field">Matéria${subjectSelect('n-subj', { value: 'biologia' })}</label>
    <button class="btn block" type="button" id="n-save">Salvar</button>`);
  body.querySelector('#n-save').onclick = async () => {
    try {
      await api.post('/api/cards', { front: body.querySelector('#n-front').value, back: body.querySelector('#n-back').value, subject: body.querySelector('#n-subj').value });
      closeSheet(); toast('Cartão criado! 🃏'); renderCards(el); app.refreshBadges();
    } catch (err) { toast(err.message); }
  };
}
