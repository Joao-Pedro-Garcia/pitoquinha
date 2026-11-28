// NOTIFICAÇÕES NO CELULAR (Web Push) — chegam mesmo com a Pitoquinha fechada (desde que o
// servidor esteja ligado e com internet). Padrão aberto, grátis e sem conta: o Chrome entrega
// pelo serviço de push dele. Implementado só com o Node (sem bibliotecas):
//   • RFC 8291 (criptografia aes128gcm da mensagem) e RFC 8188;
//   • RFC 8292 (VAPID: identificação do servidor com chave própria, guardada em data/vapid.json).
// Cada pessoa guarda as suas inscrições (um aparelho = uma inscrição) em data/users/<id>/push.json.
import crypto from 'node:crypto';
import { load, save } from './store.js';
import { log } from './logger.js';

const b64u = (buf) => Buffer.from(buf).toString('base64url');
const fromB64u = (s) => Buffer.from(String(s), 'base64url');

/** Chaves VAPID do servidor (P-256), criadas na primeira vez. */
export function vapid() {
  const v = load('vapid', {});
  if (v.publicKey && v.privateJwk) return v;
  const ecdh = crypto.createECDH('prime256v1');
  ecdh.generateKeys();
  const pub = ecdh.getPublicKey();
  const privateJwk = { kty: 'EC', crv: 'P-256', d: b64u(ecdh.getPrivateKey()), x: b64u(pub.subarray(1, 33)), y: b64u(pub.subarray(33, 65)) };
  const out = { publicKey: b64u(pub), privateJwk, createdAt: new Date().toISOString() };
  save('vapid', out);
  return out;
}

/** Cabeçalho Authorization VAPID (JWT ES256) para o endereço do serviço de push. */
export function vapidAuth(endpoint, { subject = process.env.PITOQUINHA_VAPID_SUBJECT || 'mailto:pitoquinha@example.com', now = Date.now() } = {}) {
  const v = vapid();
  const aud = new URL(endpoint).origin;
  const header = b64u(JSON.stringify({ typ: 'JWT', alg: 'ES256' }));
  const payload = b64u(JSON.stringify({ aud, exp: Math.floor(now / 1000) + 12 * 3600, sub: subject }));
  const key = crypto.createPrivateKey({ key: v.privateJwk, format: 'jwk' });
  const sig = crypto.sign('sha256', Buffer.from(`${header}.${payload}`), { key, dsaEncoding: 'ieee-p1363' });
  return `vapid t=${header}.${payload}.${b64u(sig)}, k=${v.publicKey}`;
}

const hmac = (key, data) => crypto.createHmac('sha256', key).update(data).digest();

/**
 * Criptografa a mensagem para UMA inscrição (RFC 8291, um único registro).
 * `p256dh` e `auth` vêm da inscrição do navegador. Devolve o corpo binário.
 */
export function encrypt(payload, { p256dh, auth }, { salt = crypto.randomBytes(16), asKeys = null } = {}) {
  const uaPublic = fromB64u(p256dh);
  const authSecret = fromB64u(auth);
  const ecdh = asKeys || crypto.createECDH('prime256v1');
  if (!asKeys) ecdh.generateKeys();
  const asPublic = ecdh.getPublicKey();
  const shared = ecdh.computeSecret(uaPublic);
  const prkKey = hmac(authSecret, shared);
  const keyInfo = Buffer.concat([Buffer.from('WebPush: info\0'), uaPublic, asPublic]);
  const ikm = hmac(prkKey, Buffer.concat([keyInfo, Buffer.from([1])]));
  const prk = hmac(salt, ikm);
  const cek = hmac(prk, Buffer.concat([Buffer.from('Content-Encoding: aes128gcm\0'), Buffer.from([1])])).subarray(0, 16);
  const nonce = hmac(prk, Buffer.concat([Buffer.from('Content-Encoding: nonce\0'), Buffer.from([1])])).subarray(0, 12);
  const cipher = crypto.createCipheriv('aes-128-gcm', cek, nonce);
  const body = Buffer.concat([cipher.update(Buffer.concat([Buffer.from(payload), Buffer.from([2])])), cipher.final(), cipher.getAuthTag()]);
  const rs = Buffer.alloc(4); rs.writeUInt32BE(4096);
  return Buffer.concat([salt, rs, Buffer.from([asPublic.length]), asPublic, body]);
}

/** Decifra (lado do navegador) — usado só nos testes para conferir a criptografia. */
export function decrypt(body, { uaKeys, auth }) {
  const salt = body.subarray(0, 16);
  const idlen = body[20];
  const asPublic = body.subarray(21, 21 + idlen);
  const data = body.subarray(21 + idlen);
  const uaPublic = uaKeys.getPublicKey();
  const shared = uaKeys.computeSecret(asPublic);
  const prkKey = hmac(fromB64u(auth), shared);
  const ikm = hmac(prkKey, Buffer.concat([Buffer.from('WebPush: info\0'), uaPublic, asPublic, Buffer.from([1])]));
  const prk = hmac(salt, ikm);
  const cek = hmac(prk, Buffer.concat([Buffer.from('Content-Encoding: aes128gcm\0'), Buffer.from([1])])).subarray(0, 16);
  const nonce = hmac(prk, Buffer.concat([Buffer.from('Content-Encoding: nonce\0'), Buffer.from([1])])).subarray(0, 12);
  const d = crypto.createDecipheriv('aes-128-gcm', cek, nonce);
  d.setAuthTag(data.subarray(data.length - 16));
  const plain = Buffer.concat([d.update(data.subarray(0, data.length - 16)), d.final()]);
  return plain.subarray(0, plain.lastIndexOf(2)).toString('utf8');
}

// ---------------------------------------------------------------- inscrições da pessoa (arquivo dela)
const subsDb = () => load('push', { subs: [] });
export function subscribe(sub, { label = '' } = {}) {
  if (!sub || typeof sub.endpoint !== 'string' || !/^https:\/\//.test(sub.endpoint) || !sub.keys?.p256dh || !sub.keys?.auth) throw Object.assign(new Error('Inscrição de notificação inválida'), { status: 400 });
  if (fromB64u(sub.keys.p256dh).length !== 65 || fromB64u(sub.keys.auth).length < 16) throw Object.assign(new Error('Chaves da inscrição inválidas'), { status: 400 });
  const d = subsDb();
  d.subs = d.subs.filter((s) => s.endpoint !== sub.endpoint);
  d.subs.push({ endpoint: sub.endpoint, keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth }, label: String(label).slice(0, 60), at: new Date().toISOString() });
  if (d.subs.length > 5) d.subs.splice(0, d.subs.length - 5);
  save('push', d);
  return d.subs.length;
}
export function unsubscribe(endpoint) { const d = subsDb(); const n = d.subs.length; d.subs = d.subs.filter((s) => s.endpoint !== endpoint); save('push', d); return d.subs.length < n; }
export const subscriptions = () => subsDb().subs;

/** Manda uma notificação para todos os aparelhos da pessoa atual. Inscrição expirada (404/410) sai sozinha. */
export async function notifyCurrent({ title, body, url = '/', tag = 'pitoquinha' }) {
  const subs = subscriptions();
  if (!subs.length) return { sent: 0 };
  const payload = JSON.stringify({ title, body, url, tag });
  let sent = 0;
  for (const s of subs) {
    try {
      const res = await fetch(s.endpoint, { method: 'POST', headers: { 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: '86400', Urgency: 'normal', Authorization: vapidAuth(s.endpoint) }, body: encrypt(payload, s.keys) });
      if (res.status === 404 || res.status === 410) { unsubscribe(s.endpoint); continue; }
      if (res.ok) sent++; else log.warn('notificacoes', `Push recusado (HTTP ${res.status})`);
    } catch (err) { log.warn('notificacoes', `Push falhou: ${err.message}`); }
  }
  return { sent };
}
