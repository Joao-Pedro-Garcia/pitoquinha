// AVISOS AUTOMÁTICOS (rodam a cada minuto, para cada pessoa, "como" ela):
//   • lembrete diário de estudo no horário que ela escolheu (com o plano do dia e os flashcards);
//   • no domingo, às 18h, aviso de que o relatório da semana está pronto;
//   • os lembretes da agenda ("me lembra de… às 19h") também viram notificação no celular.
// Vai pela tela (se estiver aberta) e por notificação push (mesmo com o app fechado).
import { load, save } from '../core/store.js';
import { localDate } from '../core/time.js';
import { zonedParts } from '../core/when.js';
import { getSettings } from '../core/settings.js';
import { bus, EVENTS } from '../core/events.js';
import { log } from '../core/logger.js';
import * as push from '../core/webpush.js';
import * as planner from './planner.js';
import * as cards from './flashcards.js';
import { getProfile } from './profile.js';

const FILE = 'notify';
const state = () => load(FILE, { lastDaily: null, lastWeekly: null });

const toMin = (hhmm) => { const m = String(hhmm || '').match(/^(\d{1,2}):(\d{2})$/); return m ? Number(m[1]) * 60 + Number(m[2]) : null; };

/** Texto do lembrete diário (com o que tem para hoje). */
export function dailyMessage(now = new Date()) {
  const p = getProfile();
  const day = planner.todayBlocks(now);
  const due = cards.stats(now).due;
  const study = day.blocks.filter((b) => !b.done && b.kind !== 'review');
  const title = `Hora de estudar${p.studentName ? `, ${p.studentName}` : ''}! 📚`;
  let body;
  if (day.rest || !day.blocks.length) body = due ? `Hoje é descanso no plano. Que tal só ${due} flashcard(s) de revisão? 🃏` : 'Hoje é descanso no plano. Aproveite! 💚';
  else if (!study.length) body = 'Missão de hoje cumprida! 🎉 Só falta revisar, se quiser.';
  else body = `Hoje: ${study[0].title}${study[0].subject && study[0].kind === 'study' ? ` — ${study[0].topic}` : ''} (${study[0].methodName}, ${study[0].minutes} min)${study.length > 1 ? ` + ${study.length - 1} bloco(s)` : ''}${due ? ` · ${due} flashcard(s) para revisar` : ''}.`;
  return { title, body, url: '/', tag: 'diario' };
}

async function deliver(msg, { kind }) {
  bus.emitEvent(EVENTS.REMINDER_DUE, { text: `${msg.title} ${msg.body}`, kind });
  const r = await push.notifyCurrent(msg).catch(() => ({ sent: 0 }));
  log.info('notificacoes', `Aviso ${kind}: tela + ${r.sent} notificação(ões) push`);
  return r;
}

/** Confere os avisos da pessoa atual. Só manda até 3 h depois do horário (servidor desligado na hora não acorda ninguém tarde da noite). */
export async function tick(now = new Date()) {
  const s = getSettings();
  const n = s.notifications || {};
  const st = state();
  const today = localDate(now);
  const z = zonedParts(now);
  const minNow = z.h * 60 + z.mi;
  const sent = [];
  const t = toMin(n.dailyTime);
  if (n.daily && t != null && minNow >= t && minNow - t < 180 && st.lastDaily !== today) {
    st.lastDaily = today; save(FILE, st);
    await deliver(dailyMessage(now), { kind: 'diario' }); sent.push('diario');
  }
  const week = planner.weekStart(now);
  if (n.weekly !== false && z.wd === 0 && minNow >= 18 * 60 && st.lastWeekly !== week) {
    st.lastWeekly = week; save(FILE, st);
    await deliver({ title: 'Seu relatório da semana está pronto 📊', body: 'Veja o que melhorou, o que reforçar e o foco da próxima semana.', url: '/#progress', tag: 'semanal' }, { kind: 'semanal' }); sent.push('semanal');
  }
  return sent;
}

/** Lembrete da agenda que acabou de vencer → também vai para o celular. */
export async function reminderPush(task) {
  return push.notifyCurrent({ title: `${getProfile().aiName || 'Pitoquinha'} — Lembrete ⏰`, body: task.text, url: '/', tag: `lembrete-${task.id}` }).catch(() => ({ sent: 0 }));
}
