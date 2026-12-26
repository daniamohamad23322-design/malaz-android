/* Service Worker — منصة ملاذ المعلم
   قاعدة التحديث الآمن: التطبيق يُقدَّم دائماً من «الكاش المعتمد»، ولا ننتقل لكاش أحدث
   إلا بأمر صريح من المعلم (APPLY_UPDATE) بعد أخذ النسخة الاحتياطية. */

// ⚠️ غيّري هذا الاسم مع كل نشر جديد (مثلاً: malaz-v43-2027-01-05) وإلا لن يصل التحديث لمستخدمي الويب.
const CACHE_NAME = 'malaz-v43-2026-12-24';

// كاش صغير يحفظ اسم الكاش المعتمد (يبقى بين الإصدارات)
const META_CACHE = 'malaz-meta';
const ACTIVE_KEY = '/__active_cache__';

const PRECACHE_URLS = [
  '/',
  '/index.html',
  '/app-version.js',
  '/contact-config.js',
  '/export-kit.js',
  '/export-center.js',
  '/app-bridge.js',
  '/net-status.js',
  '/malaz-pro.css',
  '/malaz-pro.js',
  '/manifest.webmanifest',
  '/privacy.html',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-maskable-512.png',
  '/icons/logo.png',
  '/icons/apple-touch-icon.png',
  '/fonts/cairo-400.woff2',
  '/fonts/cairo-600.woff2',
  '/fonts/cairo-800.woff2'
];

const readActive = () => caches.open(META_CACHE)
  .then(c => c.match(ACTIVE_KEY))
  .then(r => (r ? r.text() : null));
const writeActive = name => caches.open(META_CACHE)
  .then(c => c.put(ACTIVE_KEY, new Response(name)));
const dropOtherCaches = keep => caches.keys()
  .then(keys => Promise.all(keys.filter(k => !keep.includes(k)).map(k => caches.delete(k))));

// لا skipWaiting هنا: النسخة الجديدة تنتظر
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const active = await readActive();
    // لا نكتب أبداً فوق الكاش المعتمد (حماية إن نُسي تغيير CACHE_NAME)
    if (active === CACHE_NAME && await caches.has(CACHE_NAME)) return;
    const cache = await caches.open(CACHE_NAME);
    await cache.addAll(PRECACHE_URLS.map(u => new Request(u, { cache: 'reload' })));
    if (!active) await writeActive(CACHE_NAME);   // أول تثبيت
  })());
});

// قد يُفعّل المتصفح النسخة الجديدة وحده بعد إغلاق التطبيق، لذلك نُبقي الكاش المعتمد كما هو
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const active = await readActive();
    await dropOtherCaches([META_CACHE, CACHE_NAME, active]);
    await self.clients.claim();
  })());
});

self.addEventListener('message', event => {
  const type = event.data && event.data.type;
  const port = event.ports && event.ports[0];
  if (type === 'SKIP_WAITING') self.skipWaiting();   // لا يغيّر الكاش المعتمد
  if (type === 'GET_STATE') {
    event.waitUntil(readActive().then(active => port && port.postMessage({ own: CACHE_NAME, serving: active })));
  }
  if (type === 'APPLY_UPDATE') {
    event.waitUntil((async () => {
      if (!await caches.has(CACHE_NAME)) { if (port) port.postMessage({ ok: false }); return; }
      await writeActive(CACHE_NAME);
      await dropOtherCaches([META_CACHE, CACHE_NAME]);
      await self.skipWaiting();
      if (port) port.postMessage({ ok: true });
    })());
  }
});

// الكاش المعتمد أولاً، والشبكة فقط لما ليس فيه
async function fromActiveCache(request) {
  const name = (await readActive()) || CACHE_NAME;
  const cache = await caches.open(name);
  const hit = await cache.match(request, { ignoreSearch: true });
  if (hit) return hit.redirected ? new Response(hit.body, hit) : hit;
  try {
    return await fetch(request);
  } catch (e) {
    const fallback = request.mode === 'navigate' ? await cache.match('/index.html') : undefined;
    return fallback || Response.error();
  }
}

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  // ملف الإصدار يُقرأ من الشبكة دائماً ولا يُخزَّن
  if (url.pathname === '/version.json' || url.pathname === '/sw.js') return;
  event.respondWith(fromActiveCache(request));
});
