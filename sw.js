// 手書きノート service worker
// 自分のファイルはネット優先（更新がすぐ反映される）、オフラインの時だけ保存しておいたものを使う。
// Firebaseやフォントなどバージョン固定の外部ファイルは保存したものを優先。
const CACHE = 'note-v1';
const SHARE = 'note-share'; // 他のアプリから共有されたPDFの一時置き場
const SHELL = ['./', './index.html', './manifest.webmanifest', './firebase-config.js', './icon-192.png', './icon-512.png'];
const CDN = ['www.gstatic.com', 'cdn.jsdelivr.net', 'fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(SHELL.map(u => c.add(u).catch(() => {})))));
  self.skipWaiting();
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE && k !== SHARE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method === 'POST' && new URL(r.url).pathname === new URL('./share', location).pathname) {
    e.respondWith((async () => {
      try {
        const fs = (await r.formData()).getAll('pdf').filter(f => f && f.size);
        const c = await caches.open(SHARE);
        for (const k of await c.keys()) await c.delete(k);
        for (let i = 0; i < fs.length; i++) await c.put('./shared-' + String(i).padStart(3, '0'), new Response(fs[i], {headers: {'content-type': 'application/pdf', 'x-name': encodeURIComponent(fs[i].name || 'PDF')}}));
      } catch (err) { console.error(err); }
      return Response.redirect('./?share=1', 303);
    })());
    return;
  }
  if (r.method !== 'GET') return;
  const u = new URL(r.url);
  if (u.origin === location.origin) {
    e.respondWith(fetch(r).then(res => {
      if (res.ok) { const cp = res.clone(); caches.open(CACHE).then(c => c.put(r, cp)); }
      return res;
    }).catch(() => caches.match(r, {ignoreSearch: true}).then(m => m || caches.match('./index.html'))));
    return;
  }
  const cdn = CDN.includes(u.hostname) && !(u.hostname === 'www.gstatic.com' && !u.pathname.startsWith('/firebasejs/'));
  if (cdn) {
    e.respondWith(caches.match(r).then(m => m || fetch(r).then(res => {
      if (res.ok || res.type === 'opaque') { const cp = res.clone(); caches.open(CACHE).then(c => c.put(r, cp)); }
      return res;
    })));
  }
});
