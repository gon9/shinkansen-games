// ファイルを変えたら VERSION を上げる（上げないと iPad に古い版が残る）
const VERSION = 'skg-4';
const FILES = ['./', 'index.html', 'style.css', 'logic.js', 'yard-levels.js', 'app.js', 'manifest.json', 'icon-180.png', 'icon-512.png'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' }))))));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('skg-') && k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => { if (e.request.method === 'GET') e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((r) => r || fetch(e.request))); });
// 新しい版は、全部閉じるか「きりかえる」が押されるまで待つ。途中で替わると新旧のファイルが混ざるため
self.addEventListener('message', (e) => { if (e.data === 'go') self.skipWaiting(); });
