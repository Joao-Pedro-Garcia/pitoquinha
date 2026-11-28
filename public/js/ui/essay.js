// REDAÇÃO — escrever (ou fotografar a folha) e receber a correção pelas 5 competências do ENEM.
import { api } from '../core/api.js';
import { esc, toast } from './dom.js';
import { md } from './md.js';
import { loadingHTML, openSheet } from './shared.js';
import * as attach from '../modules/attach.js';

let draft = { theme: '', text: '' };
let photos = []; // data URLs já preparadas

export async function renderEssay(el) {
  try { draft = { ...draft, ...JSON.parse(localStorage.getItem('pitoquinha.essay') || '{}') }; } catch {}
  const { essays } = await api.get('/api/essay').catch(() => ({ essays: [] }));
  el.innerHTML = `
    <div class="view-title"><h2>✍️ Redação</h2></div>
    <div class="card">
      <label class="field">Tema<div class="key-box"><input class="input" id="e-theme" placeholder="Digite o tema ou peça uma sugestão" value="${esc(draft.theme)}"><button class="btn small ghost" type="button" id="e-suggest">✨ Sugerir</button></div></label>
      <div id="e-motiv"></div>
      <div class="seg" style="margin-top:12px"><button type="button" class="on" data-m="text">⌨️ Digitar</button><button type="button" data-m="photo">📷 Foto da folha</button></div>
      <div id="e-text-wrap" style="margin-top:10px"><textarea class="input" id="e-text" rows="14" style="min-height:300px" placeholder="Escreva sua redação aqui (mínimo 7 linhas; o ideal são 25 a 30).">${esc(draft.text)}</textarea><p class="small muted" id="e-count"></p></div>
      <div id="e-photo-wrap" hidden style="margin-top:10px">
        <p class="small muted" style="margin-top:0">Fotografe a folha inteira, com boa luz e de cima. Até 3 fotos (uma por página).</p>
        <div class="row"><button class="btn ghost" type="button" id="e-cam">📷 Tirar foto</button><button class="btn ghost" type="button" id="e-gal">🖼️ Galeria</button></div>
        <input type="file" id="e-cam-in" accept="image/*" capture="environment" hidden><input type="file" id="e-gal-in" accept="image/*" multiple hidden>
        <div class="attach-preview" id="e-prev" style="background:none;padding:8px 0 0"></div>
      </div>
      <button class="btn block accent" type="button" id="e-go" style="margin-top:12px">Corrigir pelas 5 competências</button>
    </div>
    <div id="e-result"></div>
    <div class="card"><h3>Minhas redações</h3>${essays.length ? `<div class="list">${essays.map((x) => `<button type="button" class="list-item" data-id="${esc(x.id)}" style="border:0;width:100%;text-align:left"><div><b>${x.total}/1000</b><small>${esc(x.theme || 'Tema livre')} · ${new Date(x.at).toLocaleDateString('pt-BR')}${x.byPhoto ? ' · 📷' : ''}</small></div><span>›</span></button>`).join('')}</div>` : '<p class="muted">As redações corrigidas aparecem aqui, com a evolução da nota.</p>'}</div>
    <div class="card soft small"><b>As 5 competências:</b> 1) norma culta · 2) tema e repertório · 3) argumentação · 4) coesão · 5) proposta de intervenção (agente, ação, modo/meio, finalidade e detalhamento). A correção é feita pela IA como treino — use como guia, não como nota oficial.</div>`;
  let mode = 'text';
  const text = el.querySelector('#e-text'); const theme = el.querySelector('#e-theme');
  const count = () => { const w = text.value.trim().split(/\s+/).filter(Boolean).length; el.querySelector('#e-count').textContent = `${w} palavras · ~${Math.max(0, Math.round(w / 11))} linhas`; };
  const keep = () => { draft = { theme: theme.value, text: text.value }; try { localStorage.setItem('pitoquinha.essay', JSON.stringify(draft)); } catch {} };
  count();
  text.oninput = () => { count(); keep(); }; theme.oninput = keep;
  el.querySelectorAll('[data-m]').forEach((b) => b.addEventListener('click', () => {
    mode = b.dataset.m;
    el.querySelectorAll('[data-m]').forEach((x) => x.classList.toggle('on', x === b));
    el.querySelector('#e-text-wrap').hidden = mode !== 'text'; el.querySelector('#e-photo-wrap').hidden = mode !== 'photo';
  }));
  const drawPhotos = () => { el.querySelector('#e-prev').innerHTML = photos.map((p, i) => `<div class="att"><img src="${p}" alt=""><button type="button" data-x="${i}" aria-label="Remover">✕</button></div>`).join(''); el.querySelectorAll('[data-x]').forEach((b) => b.addEventListener('click', () => { photos.splice(Number(b.dataset.x), 1); drawPhotos(); })); };
  drawPhotos();
  const pick = async (e) => {
    const { copies, failed } = await attach.copyFiles([...e.target.files]); e.target.value = '';
    if (failed) toast(attach.READ_HELP);
    for (const f of copies.filter((x) => /^image\//.test(x.type) || /\.(heic|heif)$/i.test(x.name)).slice(0, 3 - photos.length)) {
      try { photos.push(await attach.imageToDataUrl(f, 1800)); } catch (err) { toast(attach.friendlyError(err)); }
    }
    drawPhotos();
  };
  el.querySelector('#e-cam').onclick = () => el.querySelector('#e-cam-in').click();
  el.querySelector('#e-gal').onclick = () => el.querySelector('#e-gal-in').click();
  el.querySelector('#e-cam-in').onchange = pick; el.querySelector('#e-gal-in').onchange = pick;
  el.querySelector('#e-suggest').onclick = async (e) => {
    const b = e.currentTarget; b.disabled = true; b.innerHTML = '<span class="spinner"></span>';
    try {
      const t = await api.post('/api/essay/theme', {}, { timeout: 90000 });
      theme.value = t.tema; keep();
      el.querySelector('#e-motiv').innerHTML = `<div class="explain small">${t.motivadores.map((m, i) => `<p><b>Texto ${i + 1}.</b> ${esc(m)}</p>`).join('')}${t.dica ? `<p class="muted">💡 ${esc(t.dica)}</p>` : ''}<p class="muted">Proposta criada pela IA para treino (não é de prova oficial).</p></div>`;
    } catch (err) { toast(err.message, 5000); }
    b.disabled = false; b.textContent = '✨ Sugerir';
  };
  el.querySelector('#e-go').onclick = async (e) => {
    const b = e.currentTarget;
    if (mode === 'photo' && !photos.length) { toast('Tire a foto da folha primeiro. 📷'); return; }
    b.disabled = true;
    el.querySelector('#e-result').innerHTML = `<div class="card">${loadingHTML(mode === 'photo' ? 'Lendo a sua letra e corrigindo… (até 1 minuto)' : 'Corrigindo com o olhar da banca… (até 1 minuto)')}</div>`;
    el.querySelector('#e-result').scrollIntoView({ behavior: 'smooth' });
    try {
      const body = { theme: theme.value };
      if (mode === 'photo') body.media = { kind: 'image', images: photos, count: photos.length }; else body.text = text.value;
      const r = await api.post('/api/essay/correct', body, { timeout: 180000 });
      el.querySelector('#e-result').innerHTML = resultHTML(r);
      if (mode === 'photo') photos = [];
    } catch (err) { el.querySelector('#e-result').innerHTML = `<div class="card empty">⚠️ ${esc(err.message)}</div>`; }
    b.disabled = false;
  };
  el.querySelectorAll('[data-id]').forEach((b) => b.addEventListener('click', async () => {
    const r = await api.get(`/api/essay/${b.dataset.id}`);
    openSheet(`Redação · ${r.total}/1000`, `${resultHTML(r)}${r.text ? `<div class="card"><h3>Texto</h3><p class="small" style="white-space:pre-wrap">${esc(r.text)}</p></div>` : ''}`);
  }));
}

const IV = { agente: 'Agente', acao: 'Ação', modo: 'Modo/meio', finalidade: 'Finalidade', detalhamento: 'Detalhamento' };
export function resultHTML(r) {
  return `<div class="card">
    <div class="row between"><div><div class="score-big">${r.total}</div><small class="muted">de 1000</small></div><span class="pill ${r.total >= 800 ? 'ok' : r.total >= 600 ? 'prim' : 'warn'}">${r.total >= 900 ? 'Excelente!' : r.total >= 800 ? 'Muito boa' : r.total >= 600 ? 'Boa base' : 'Vamos evoluir'}</span></div>
    ${r.resumo ? `<p>${esc(r.resumo)}</p>` : ''}
    ${r.competencias.map((c) => `<div class="comp"><div class="row between"><span>C${c.n} · ${esc(c.name)}</span><b>${c.nota}</b></div><div class="bar"><i style="width:${c.nota / 2}%"></i></div><div class="small" style="margin-top:6px">${md(c.comentario)}</div></div>`).join('')}
    <h3 style="margin-top:12px">Proposta de intervenção</h3><div class="iv">${Object.entries(IV).map(([k, l]) => `<span class="pill ${r.intervencao?.[k] ? 'ok' : 'bad'}">${r.intervencao?.[k] ? '✓' : '✗'} ${l}</span>`).join('')}</div>
    ${r.pontosFortes?.length ? `<h3 style="margin-top:12px">👍 Pontos fortes</h3><ul class="steps">${r.pontosFortes.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
    ${r.melhorias?.length ? `<h3 style="margin-top:12px">🎯 Para subir a nota</h3><ul class="steps">${r.melhorias.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
    ${r.reescrita ? `<h3 style="margin-top:12px">✏️ Exemplo de reescrita</h3><div class="explain small">${esc(r.reescrita)}</div>` : ''}
  </div>`;
}
