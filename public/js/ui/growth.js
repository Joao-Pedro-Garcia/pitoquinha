// METAS, CONQUISTAS, EVOLUÇÃO DA REDAÇÃO e RELATÓRIO DA SEMANA (pedaços da tela Progresso/Início).
import { api } from '../core/api.js';
import { esc, toast, confirmButton } from './dom.js';
import { cat, openSheet, closeSheet, loadingHTML, subjectSelect } from './shared.js';

const fmtH = (min) => `${Math.floor(min / 60)}h${String(min % 60).padStart(2, '0')}`;

// ---------------------------------------------------------------- metas
export function goalsHTML(goals, { compact = false } = {}) {
  if (!goals.length) return compact ? '' : '<p class="muted small">Nenhuma meta ainda. Metas pequenas e claras ajudam muito a manter o ritmo.</p>';
  return goals.map((g) => `<div style="margin:8px 0"><div class="row between small"><span>${esc(g.emoji)} ${esc(g.label)}</span><b>${g.done}/${g.target}${g.complete ? ' 🎉' : ''}</b></div><div class="bar ${g.complete ? '' : 'accent'}"><i style="width:${g.pct}%"></i></div>${compact ? '' : `<button class="link small" type="button" data-del-goal="${esc(g.id)}">apagar</button>`}</div>`).join('');
}

export async function goalsCard(box, onChange) {
  const r = await api.get('/api/goals');
  box.innerHTML = `<div class="row between"><h3>🎯 Minhas metas</h3><button class="btn small" type="button" id="g-new">＋ Meta</button></div>${goalsHTML(r.goals)}`;
  box.querySelectorAll('[data-del-goal]').forEach((b) => confirmButton(b, async () => { await api.del(`/api/goals/${b.dataset.delGoal}`); goalsCard(box, onChange); onChange?.(); }, 'apagar?'));
  box.querySelector('#g-new').onclick = () => {
    const body = openSheet('Nova meta', `
      <label class="field">Quero fazer<select class="input" id="g-type">${Object.entries(r.types).map(([k, t]) => `<option value="${k}">${t.emoji} ${esc(t.label)}</option>`).join('')}</select></label>
      <label class="field" id="g-subj-wrap">Matéria (opcional)${subjectSelect('g-subj', { withAll: true, exclude: ['redacao'] }).replace('🎲 Misturar (área toda)', 'Todas as matérias')}</label>
      <div class="grid2"><label class="field">Quantidade<input class="input" id="g-target" type="number" min="1" value="50"></label>
      <label class="field">Até<select class="input" id="g-period">${Object.entries(r.periods).map(([k, l]) => `<option value="${k}">${esc(l)}</option>`).join('')}</select></label></div>
      <p class="small muted">Sugestões: 100 questões de Biologia este mês · 300 minutos esta semana · 2 redações este mês.</p>
      <button class="btn block" type="button" id="g-save">Criar meta</button>`);
    const sync = () => { body.querySelector('#g-subj-wrap').hidden = !r.types[body.querySelector('#g-type').value].subject; };
    sync(); body.querySelector('#g-type').onchange = sync;
    body.querySelector('#g-save').onclick = async () => {
      try { await api.post('/api/goals', { type: body.querySelector('#g-type').value, subject: body.querySelector('#g-subj').value || null, target: body.querySelector('#g-target').value, period: body.querySelector('#g-period').value }); closeSheet(); toast('Meta criada! 🎯'); goalsCard(box, onChange); onChange?.(); } catch (err) { toast(err.message); }
    };
  };
  return r;
}

// ---------------------------------------------------------------- medalhas
export function badgesHTML(badges) {
  const earned = badges.filter((b) => b.earnedAt).length;
  return `<div class="row between"><h3>🏅 Conquistas</h3><span class="pill prim">${earned}/${badges.length}</span></div>
    <div class="badges">${badges.map((b) => `<div class="badge-item ${b.earnedAt ? 'on' : ''}" title="${esc(b.desc)}"><span>${esc(b.emoji)}</span><b>${esc(b.name)}</b><small>${b.earnedAt ? new Date(b.earnedAt).toLocaleDateString('pt-BR') : esc(b.desc)}</small></div>`).join('')}</div>`;
}
export function celebrate(fresh = []) {
  for (const [k, b] of fresh.entries()) setTimeout(() => toast(`🏅 Nova conquista: ${b.emoji} ${b.name}!`, 4500), k * 4800);
}

// ---------------------------------------------------------------- gráfico da redação (uma série: nota total)
export function essayChartHTML(essays) {
  const pts = essays.slice().reverse().filter((e) => Number.isFinite(e.total));
  if (pts.length < 2) return '<p class="muted small">Corrija pelo menos 2 redações para ver a evolução da nota.</p>';
  const W = 320; const H = 150; const pl = 34; const pr = 10; const pt = 10; const pb = 22;
  const x = (k) => pl + (k * (W - pl - pr)) / (pts.length - 1);
  const y = (v) => pt + (1 - v / 1000) * (H - pt - pb);
  const grid = [0, 200, 400, 600, 800, 1000].map((v) => `<line x1="${pl}" x2="${W - pr}" y1="${y(v)}" y2="${y(v)}" class="ch-grid"/><text x="${pl - 6}" y="${y(v) + 3}" class="ch-ax" text-anchor="end">${v}</text>`).join('');
  const path = pts.map((p, k) => `${k ? 'L' : 'M'}${x(k).toFixed(1)},${y(p.total).toFixed(1)}`).join(' ');
  const dots = pts.map((p, k) => `<g class="ch-pt"><circle cx="${x(k)}" cy="${y(p.total)}" r="12" fill="transparent"/><circle cx="${x(k)}" cy="${y(p.total)}" r="4.5" class="ch-dot"/><title>${new Date(p.at).toLocaleDateString('pt-BR')}: ${p.total} pontos${p.theme ? ` — ${p.theme}` : ''}</title></g>`).join('');
  const last = pts[pts.length - 1]; const first = pts[0];
  return `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="Nota da redação ao longo do tempo: de ${first.total} para ${last.total}">${grid}<path d="${path}" class="ch-line"/>${dots}<text x="${x(pts.length - 1)}" y="${y(last.total) - 9}" class="ch-lab" text-anchor="end">${last.total}</text></svg>
    <p class="small muted" style="margin:4px 0 0">${pts.length} redações · primeira ${first.total} → última ${last.total} (${last.total - first.total >= 0 ? '+' : ''}${last.total - first.total}). Toque num ponto para ver a data.</p>`;
}

// ---------------------------------------------------------------- relatório da semana
export function weeklyHTML(r) {
  const w = r.week; const p = r.previous;
  const delta = (a, b, suf = '') => (b == null || a == null || a === b ? '' : ` <small class="${a >= b ? 'pill ok' : 'pill bad'}">${a >= b ? '▲' : '▼'} ${Math.abs(a - b)}${suf}</small>`);
  const range = `${r.weekStart.split('-').reverse().slice(0, 2).join('/')} a ${r.weekEnd.split('-').reverse().slice(0, 2).join('/')}`;
  return `<div class="row between"><h3>📊 Semana ${esc(range)}${r.current ? ' (em andamento)' : ''}</h3></div>
    <p style="margin-top:0">${esc(r.text)}</p>
    <div class="grid3 small">
      <div><b>${w.activeDays}/7</b><br><span class="muted">dias ativos</span>${delta(w.activeDays, p.activeDays)}</div>
      <div><b>${fmtH(w.minutes)}</b><br><span class="muted">de sessões</span>${delta(w.minutes, p.minutes, 'min')}</div>
      <div><b>${w.questions}</b><br><span class="muted">questões</span>${delta(w.questions, p.questions)}</div>
      <div><b>${w.accuracy == null ? '—' : `${w.accuracy}%`}</b><br><span class="muted">de acertos</span>${delta(w.accuracy, p.accuracy, ' pts')}</div>
      <div><b>${w.flashcards}</b><br><span class="muted">flashcards</span></div>
      <div><b>${w.essays}${w.essayAvg ? ` · ${w.essayAvg}` : ''}</b><br><span class="muted">redações${w.essayAvg ? ' · média' : ''}</span></div>
    </div>
    ${r.improved.length ? `<p class="small" style="margin-bottom:4px"><b>Melhorou:</b> ${r.improved.map((x) => `${esc(x.name)} ${x.before}%→${x.now}%`).join(' · ')}</p>` : ''}
    ${r.declined.length ? `<p class="small" style="margin:4px 0"><b>Caiu:</b> ${r.declined.map((x) => `${esc(x.name)} ${x.before}%→${x.now}%`).join(' · ')}</p>` : ''}
    ${r.weak.length ? `<p class="small" style="margin:4px 0"><b>Reforçar:</b> ${r.weak.map((t) => `${esc(t.topic)} (${esc(t.name)})`).join(' · ')}</p>` : ''}
    ${r.bestMethod ? `<p class="small" style="margin:4px 0"><b>Seu melhor método:</b> ${esc(r.bestMethod.emoji)} ${esc(r.bestMethod.name)}</p>` : ''}
    ${r.goals.length ? `<p class="small" style="margin:4px 0"><b>Metas:</b> ${r.goals.map((g) => `${esc(g.label)} ${g.pct}%${g.complete ? ' ✓' : ''}`).join(' · ')}</p>` : ''}
    <p class="small muted" style="margin-bottom:0">O plano da próxima semana já se ajusta sozinho aos seus pontos fracos. ${r.by === 'ia' ? 'Resumo escrito pela IA a partir dos seus números.' : ''}</p>
    <div class="row" style="margin-top:8px"><button class="btn small ghost" type="button" data-week="prev">‹ Semana anterior</button>${r.current ? '' : '<button class="btn small ghost" type="button" data-week="next">Próxima ›</button>'}</div>`;
}

export async function weeklyCard(box, start = null) {
  box.innerHTML = loadingHTML('Montando o relatório…');
  const r = await api.get(`/api/weekly${start ? `?start=${start}` : ''}`, { timeout: 40000 });
  box.innerHTML = weeklyHTML(r);
  const shift = (d) => new Date(Date.parse(`${r.weekStart}T12:00:00Z`) + d * 86400000).toISOString().slice(0, 10);
  box.querySelector('[data-week="prev"]')?.addEventListener('click', () => weeklyCard(box, shift(-7)));
  box.querySelector('[data-week="next"]')?.addEventListener('click', () => weeklyCard(box, shift(7)));
}
