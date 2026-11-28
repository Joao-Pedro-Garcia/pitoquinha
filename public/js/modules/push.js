// NOTIFICAÇÕES PUSH no navegador: pede permissão, inscreve este aparelho no serviço de push do
// Chrome com a chave pública do servidor e manda a inscrição para a conta de quem está logado.
import { api } from '../core/api.js';

const b64uToBytes = (s) => { const p = '='.repeat((4 - (s.length % 4)) % 4); const raw = atob((s + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(raw, (c) => c.charCodeAt(0)); };
export const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window && window.isSecureContext;

export async function pushState() {
  if (!pushSupported()) return { supported: false, subscribed: false };
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = await reg?.pushManager.getSubscription();
    return { supported: true, subscribed: !!sub && Notification.permission === 'granted' };
  } catch { return { supported: true, subscribed: false }; }
}

export async function enablePush() {
  if (!pushSupported()) throw new Error('Este navegador não aceita notificações com o app fechado. Use o Chrome do celular.');
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') throw new Error('As notificações foram bloqueadas. Toque no cadeado (ou ⓘ) ao lado do endereço → Notificações → Permitir.');
  const reg = await navigator.serviceWorker.ready;
  const { publicKey } = await api.get('/api/push');
  let sub = await reg.pushManager.getSubscription();
  // chave do servidor mudou (outro servidor): refaz a inscrição
  if (sub && sub.options?.applicationServerKey) {
    const cur = new Uint8Array(sub.options.applicationServerKey);
    const want = b64uToBytes(publicKey);
    if (cur.length !== want.length || cur.some((b, i) => b !== want[i])) { await sub.unsubscribe(); sub = null; }
  }
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64uToBytes(publicKey) });
  await api.post('/api/push/subscribe', { subscription: sub.toJSON() });
  return true;
}
