// Coisas usadas por várias telas: catálogo (matérias, métodos…), ponte de navegação e folhas.
import { api } from '../core/api.js';
import { $, esc } from './dom.js';

let catalog = null;
export async function loadCatalog() {
  if (!catalog) catalog = await api.get('/api/study/catalog');
  return catalog;
}
export const cat = () => catalog;

/** Ponte entre as telas (preenchida pelo app.js): evita importações circulares. */
export const app = {
  go: () => {}, ask: () => {}, startSession: () => {}, refreshHome: () => {}, refreshBadges: () => {}, profile: null, status: null,
};

export function subjectSelect(id, { value = '', withAll = false, exclude = [] } = {}) {
  const c = catalog;
  const groups = Object.entries(c.areas).map(([a, area]) => {
    const subs = Object.entries(c.subjects).filter(([sid, s]) => s.area === a && !exclude.includes(sid));
    if (!subs.length) return '';
    return `<optgroup label="${esc(area.name)}">${subs.map(([sid, s]) => `<option value="${sid}" ${sid === value ? 'selected' : ''}>${s.emoji} ${esc(s.name)}</option>`).join('')}</optgroup>`;
  }).join('');
  return `<select class="input" id="${id}">${withAll ? `<option value="">🎲 Misturar (área toda)</option>` : ''}${groups}</select>`;
}

export function topicOptions(subject, value = '') {
  const s = catalog?.subjects[subject];
  return `<option value="">✨ Automático (a Pitoquinha escolhe)</option>${(s?.topics || []).map((t) => `<option ${t === value ? 'selected' : ''}>${esc(t)}</option>`).join('')}`;
}

// ---------- folha sobreposta ----------
let onClose = null;
export function openSheet(title, html) {
  $('#sheet-title').textContent = title;
  const body = $('#sheet-body');
  body.innerHTML = html;
  $('#overlay').hidden = false;
  return body;
}
export function closeSheet() { if ($('#overlay').hidden) return; $('#overlay').hidden = true; const cb = onClose; onClose = null; cb?.(); }
export function onSheetClose(cb) { onClose = cb; }
$('#sheet-close').addEventListener('click', closeSheet);
$('#overlay').addEventListener('click', (e) => { if (e.target.id === 'overlay') closeSheet(); });

export const loadingHTML = (t = 'Carregando…') => `<div class="loading"><span class="spinner"></span>${esc(t)}</div>`;
export const pct = (v) => (v == null ? '—' : `${Math.round(v)}%`);
