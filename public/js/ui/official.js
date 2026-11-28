// PROVAS OFICIAIS DO ENEM (tela) — abrir a prova no site do INEP, marcar as respostas numa folha
// digital e corrigir pelo gabarito oficial (digitado ou por foto). Mostra acertos por área e a
// lista das questões erradas para perguntar à Pitoquinha (tirando foto da questão).
import { api } from '../core/api.js';
import { esc, toast, confirmButton } from './dom.js';
import { app, cat, loadCatalog, loadingHTML, openSheet, closeSheet } from './shared.js';
import * as attach from '../modules/attach.js';

const L = ['A', 'B', 'C', 'D', 'E'];
let info = null;
const drafts = {}; // gabarito sendo digitado (não se perde quando a folha se redesenha)

export async function renderOfficial(el, opts = {}) {
  await loadCatalog();
  info = await api.get('/api/official');
  if (opts.id) return sheet(el, await api.get(`/api/official/${opts.id}`));
  const year = new Date().getFullYear() - 1;
  el.innerHTML = `
    <div class="view-title"><h2>📄 Provas oficiais</h2><button class="btn small ghost" type="button" data-go="quiz">‹ Questões</button></div>
    <div class="card soft">
      <b>Treine com as provas de verdade do ENEM.</b>
      <ol class="steps small"><li>Abra o site oficial do INEP e baixe a prova e o gabarito do ano (PDF).</li><li>Resolva a prova marcando aqui na folha de respostas (com cronômetro, se quiser).</li><li>Digite ou fotografe o gabarito oficial: eu corrijo por área.</li><li>Errou uma? Tire foto da questão na Conversa que eu explico.</li></ol>
      <a class="btn block" href="${esc(info.inep)}" target="_blank" rel="noopener">Abrir provas e gabaritos no site do INEP ↗</a>
      <p class="small muted" style="margin-bottom:0">Se o link mudar, pesquise “INEP provas e gabaritos ENEM”.</p>
    </div>
    <div class="card"><h3>Nova folha de respostas</h3>
      <div class="grid2"><label class="field">Ano<input class="input" id="of-year" type="number" min="2009" max="2100" value="${year}"></label>
      <label class="field">Dia<select class="input" id="of-day"><option value="1">1º dia (1–90)</option><option value="2">2º dia (91–180)</option></select></label></div>
      <label class="field" style="margin-top:8px">Cor do caderno (opcional)<input class="input" id="of-color" maxlength="20" placeholder="Ex.: azul"></label>
      <button class="btn block" type="button" id="of-new" style="margin-top:10px">Criar folha</button>
    </div>
    ${info.sheets.length ? `<div class="card"><h3>Minhas folhas</h3><div class="list">${info.sheets.map((s) => `<button type="button" class="list-item" data-s="${esc(s.id)}" style="border:0;width:100%;text-align:left"><div><b>ENEM ${s.year} · ${s.day}º dia${s.color ? ` · ${esc(s.color)}` : ''}</b><small>${s.answered} respondidas · ${s.result ? `${s.result.correct}/${s.result.total} certas` : s.hasKey ? 'corrigida' : 'sem gabarito ainda'}</small></div><span>›</span></button>`).join('')}</div></div>` : ''}`;
  el.querySelector('#of-new').onclick = async () => {
    try { const s = await api.post('/api/official', { year: el.querySelector('#of-year').value, day: Number(el.querySelector('#of-day').value), color: el.querySelector('#of-color').value, language: app.profile?.language }); sheet(el, s); } catch (err) { toast(err.message); }
  };
  el.querySelectorAll('[data-s]').forEach((b) => b.addEventListener('click', async () => sheet(el, await api.get(`/api/official/${b.dataset.s}`))));
}

function areaOf(n, day) { return info.days[day].areas.find(([, a, b]) => n >= a && n <= b)?.[0]; }

function sheet(el, s) {
  const c = cat();
  const { first, last } = info.days[s.day];
  const r = s.result;
  const status = (n) => { const k = s.official[n]; const m = s.mine[n]; if (!k) return ''; if (k === 'X') return 'anulada'; return !m ? 'branco' : m === k ? 'certa' : 'errada'; };
  const rows = [];
  for (let n = first; n <= last; n++) {
    const st = status(n);
    const head = info.days[s.day].areas.find(([, a]) => a === n);
    if (head) rows.push(`<h4 style="margin:14px 0 6px">${esc(c.areas[head[0]]?.emoji || '')} ${esc(c.areas[head[0]]?.name || head[0])} (${head[1]}–${head[2]})${s.day === 1 && n === 1 ? ' · 1 a 5: língua estrangeira' : ''}</h4>`);
    rows.push(`<div class="row" style="gap:6px;flex-wrap:nowrap;margin:3px 0"><b style="width:34px;text-align:right;font-variant-numeric:tabular-nums">${n}</b>${L.map((l) => `<button type="button" class="chip ${s.mine[n] === l ? 'on' : ''}" data-n="${n}" data-l="${l}" style="padding:5px 0;width:36px;${s.official[n] === l && st ? 'outline:2px solid var(--ok);' : ''}">${l}</button>`).join('')}<small class="${st === 'certa' ? 'pill ok' : st === 'errada' || st === 'branco' ? 'pill bad' : st === 'anulada' ? 'pill' : ''}">${st ? (st === 'certa' ? '✓' : st === 'anulada' ? 'anul.' : `✗ ${s.official[n]}`) : ''}</small></div>`);
  }
  el.innerHTML = `
    <div class="view-title"><h2 style="font-size:1.1rem">ENEM ${s.year} · ${s.day}º dia</h2><button class="btn small ghost" type="button" id="of-back">‹ Folhas</button></div>
    ${r ? `<div class="card"><h3>Resultado: ${r.correct}/${r.total}</h3>${r.areas.map((a) => `<div class="meter-row"><span>${esc(c.areas[a.area]?.short || a.area)}</span><div class="bar"><i style="width:${a.total ? Math.round((a.correct / a.total) * 100) : 0}%"></i></div><b>${a.correct}/${a.total}</b></div>${a.annulled ? `<p class="small muted" style="margin:0">${a.annulled} anulada(s) não contam.</p>` : ''}`).join('')}
      ${r.areas.some((a) => a.wrong.length) ? `<p class="small">Erradas/em branco: ${r.areas.flatMap((a) => a.wrong).slice(0, 40).join(', ')}${r.areas.flatMap((a) => a.wrong).length > 40 ? '…' : ''}</p><button class="btn small" type="button" id="of-photo-q">📷 Tirar foto de uma questão que errei</button>` : ''}</div>` : ''}
    <div class="card"><h3>Gabarito oficial</h3>
      <p class="small muted" style="margin-top:0">Copie do gabarito do INEP (do caderno da sua cor). Pode digitar só as letras em ordem (“CADEB…”) ou “${first} C, ${first + 1} A…”. Anulada: X.</p>
      <textarea class="input" id="of-key" rows="3" style="min-height:70px" placeholder="Ex.: ${s.day === 1 ? '1 C 2 A 3 E…' : '91 B 92 D…'}">${esc(drafts[s.id] ?? (Object.keys(s.official).length ? Object.entries(s.official).map(([n, l]) => `${n} ${l}`).join(' ') : ''))}</textarea>
      <div class="grid2" style="margin-top:8px"><button class="btn" type="button" id="of-key-save">Corrigir</button><button class="btn ghost" type="button" id="of-key-photo">📷 Foto do gabarito</button></div>
      <input type="file" id="of-file" accept="image/*" capture="environment" hidden>
    </div>
    <div class="card"><div class="row between"><h3>Minhas respostas</h3><small class="muted">${Object.keys(s.mine).length}/${last - first + 1}</small></div><p class="small muted" style="margin-top:0">Toque na letra que você marcou (toque de novo para apagar).</p>${rows.join('')}
      <button class="btn ghost small" type="button" id="of-del" style="margin-top:12px">🗑️ Apagar esta folha</button></div>`;
  el.querySelector('#of-back').onclick = () => renderOfficial(el);
  el.querySelectorAll('[data-n]').forEach((b) => b.addEventListener('click', async () => {
    const n = b.dataset.n; const l = b.dataset.l;
    try {
      const upd = s.mine[n] === l ? await api.del(`/api/official/${s.id}/answer/${n}`) : await api.patch(`/api/official/${s.id}`, { mine: { [n]: l } });
      const keepScroll = el.scrollTop; sheet(el, upd); el.scrollTop = keepScroll;
    } catch (err) { toast(err.message); }
  }));
  el.querySelector('#of-key').addEventListener('input', (e) => { drafts[s.id] = e.target.value; });
  el.querySelector('#of-key-save').onclick = async () => {
    try { const upd = await api.patch(`/api/official/${s.id}`, { official: el.querySelector('#of-key').value }); delete drafts[s.id]; toast(upd.result ? `Corrigido: ${upd.result.correct}/${upd.result.total} ✨` : 'Não achei letras no que você digitou.'); sheet(el, upd); el.scrollTop = 0; } catch (err) { toast(err.message); }
  };
  const fileIn = el.querySelector('#of-file');
  el.querySelector('#of-key-photo').onclick = () => fileIn.click();
  fileIn.onchange = async (e) => {
    const { copies } = await attach.copyFiles([...e.target.files]); e.target.value = '';
    if (!copies.length) return;
    const box = el.querySelector('#of-key-photo'); box.disabled = true; box.innerHTML = '<span class="spinner"></span> Lendo…';
    try {
      const img = await attach.imageToDataUrl(copies[0], 2000);
      const res = await api.post(`/api/official/${s.id}/photo`, { which: 'official', media: { kind: 'image', images: [img], count: 1 } }, { timeout: 120000 });
      toast(`Li ${res.read} resposta(s) do gabarito${res.unreadable.length ? `; ilegíveis: ${res.unreadable.join(', ')}` : ''}. Confira antes de confiar!`, 7000);
      sheet(el, res.sheet); el.scrollTop = 0;
    } catch (err) { toast(err.message, 6000); box.disabled = false; box.textContent = '📷 Foto do gabarito'; }
  };
  el.querySelector('#of-photo-q')?.addEventListener('click', () => app.openCamera());
  confirmButton(el.querySelector('#of-del'), async () => { await api.del(`/api/official/${s.id}`); renderOfficial(el); }, 'Apagar mesmo?');
  void areaOf; void closeSheet; void openSheet; void loadingHTML;
}
