// Estado da Pitoquinha: em espera, ouvindo, pensando, falando, erro (vai para <body data-state>).
import { bus, EVENTS } from './bus.js';

export const STATES = { standby: 'Em espera', listening: 'Ouvindo', thinking: 'Pensando', speaking: 'Falando', error: 'Erro' };

let state = 'standby';
let errorTimer = null;
export const getState = () => state;

export function setState(next, detail = '') {
  if (!STATES[next]) return;
  clearTimeout(errorTimer);
  const prev = state;
  state = next;
  document.body.dataset.state = next;
  bus.emit(EVENTS.STATE_CHANGED, { prev, next, detail });
  if (next === 'error') errorTimer = setTimeout(() => state === 'error' && setState('standby'), 4500);
}
