// ファイルを変えたら VERSION と app.js の APP_VERSION を上げる（上げないと iPad に古い版が残る）
const VERSION = 'skg-10';
const FILES = ['./', 'index.html', 'style.css', 'logic.js', 'yard-levels.js', 'app.js', 'balloon.js', 'manifest.json', 'icon-180.png', 'icon-512.png', 'img/balloon-0.png', 'img/balloon-1.png', 'img/balloon-2.png', 'img/food-0.png', 'img/food-1.png', 'img/food-2.png', 'img/food-3.png', 'img/food-4.png', 'img/food-5.png', 'img/food-6.png', 'img/food-7.png', 'img/food-8.png', 'img/food-9.png', 'img/home.jpg', 'img/koma-0.png', 'img/koma-1.png', 'img/koma-2.png', 'img/koma-3.png', 'img/train-0.png', 'img/train-2.png', 'img/train-3.png'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' }))))));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('skg-') && k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => { if (e.request.method === 'GET') e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((r) => r || fetch(e.request))); });
// 新しい版は、全部閉じるか「きりかえる」が押されるまで待つ。途中で替わると新旧のファイルが混ざるため
self.addEventListener('message', (e) => { if (e.data === 'go') self.skipWaiting(); });
