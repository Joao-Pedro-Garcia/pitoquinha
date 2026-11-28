// Service Worker da Pitoquinha.
// - Interface disponível offline (cache dos arquivos estáticos).
// - Dados (/api/) NUNCA vêm do cache: nada antigo é mostrado como atual.
// - Nova versão: fica "esperando" até o usuário tocar em "Atualizar".
const VERSION = '1.3.1';
const CACHE = `pitoquinha-${VERSION}`;
const ASSETS = ['/', '/index.html', '/css/pitoquinha.css', '/manifest.webmanifest', '/icons/icon.svg', '/icons/icon-192.png', '/icons/icon-512.png', '/icons/maskable-512.png',
  '/js/app.js', '/js/core/bus.js', '/js/core/api.js', '/js/core/state.js', '/js/core/settings.js', '/js/core/logger.js',
  '/js/modules/hearing.js', '/js/modules/voice.js', '/js/modules/sounds.js', '/js/modules/device.js', '/js/modules/attach.js',
  '/js/ui/dom.js', '/js/ui/md.js', '/js/ui/shared.js', '/js/ui/home.js', '/js/ui/quiz.js', '/js/ui/cards.js', '/js/ui/study-views.js', '/js/ui/essay.js', '/js/ui/settings.js', '/js/ui/onboarding.js', '/js/ui/session.js', '/js/ui/auth.js', '/js/ui/exam.js', '/js/ui/official.js', '/js/ui/growth.js', '/js/modules/push.js'];

self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS))); });
self.addEventListener('message', (e) => { if (e.data === 'SKIP_WAITING') self.skipWaiting(); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return;
  // Rede primeiro (até 4 s), cache se offline/lento.
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      // cache: 'no-cache' → sempre revalida com o servidor (nunca mistura versões).
      const res = await Promise.race([fetch(e.request, { cache: 'no-cache' }), new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 4000))]);
      if (res.ok) cache.put(e.request, res.clone());
      return res;
    } catch {
      return (await cache.match(e.request, { ignoreSearch: true })) || (await cache.match('/index.html'));
    }
  })());
});

// Notificação push (lembrete diário, relatório da semana, lembretes): chega mesmo com o app fechado.
self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { body: e.data?.text() }; }
  e.waitUntil(self.registration.showNotification(d.title || 'Pitoquinha', { body: d.body || '', icon: '/icons/icon-192.png', badge: '/icons/icon-192.png', tag: d.tag || 'pitoquinha', data: { url: d.url || '/' }, vibrate: [120, 60, 120] }));
});

// Toque na notificação de lembrete: abre/foca a Pitoquinha.
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = e.notification.data?.url || '/';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    if (list[0]) { list[0].focus(); if (url !== '/') list[0].navigate?.(url).catch(() => {}); return undefined; }
    return self.clients.openWindow(url);
  }));
});
