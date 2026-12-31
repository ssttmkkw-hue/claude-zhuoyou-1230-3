/* 离线缓存：打开过一次后，断网也能重新打开。
   页面先走网络，连不上或 3 秒没回应再用缓存；css 和 js 网址带版本号，缓存里有就直接用。
   要缓存哪些文件从首页里读出，不另列清单。只有新版文件全部到齐才替换旧版。 */
'use strict';
const CACHE = 'tubiao-fanyishe'; // 同一域名下还有别的项目，只碰自己的这一份
const HOME = new URL('./', self.location).href;

async function store(res) {
  const html = await res.clone().text();
  const files = [...html.matchAll(/(?:src|href)="((?:css|js)\/[^"]+)"/g)].map(m => new URL(m[1], HOME).href);
  if (!files.length) return; // 不是本游戏的首页，例如网络登录页
  const cache = await caches.open(CACHE);
  await Promise.all(files.map(async url => { if (!(await cache.match(url))) await cache.add(url); }));
  await cache.put(HOME, res);
  const keep = new Set([HOME, ...files]);
  await Promise.all((await cache.keys()).filter(q => !keep.has(q.url)).map(q => cache.delete(q)));
}

self.addEventListener('install', e => e.waitUntil(
  fetch(HOME, { cache: 'no-cache' }).then(res => { if (!res.ok) throw new Error('首页读取失败'); return store(res); }).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

async function page(e) {
  const old = await (await caches.open(CACHE)).match(HOME);
  const live = fetch(e.request).then(res => {
    if (res.ok) e.waitUntil(store(res.clone()).catch(() => {})); // 存不下就保留旧版
    return res;
  });
  if (!old) return live;
  e.waitUntil(live.catch(() => {}));
  const slow = new Promise(r => setTimeout(r, 3000, old));
  return Promise.race([live.then(res => (res.ok ? res : old)), slow]).catch(() => old);
}
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || !url.href.startsWith(HOME)) return;
  if (e.request.mode === 'navigate') {
    if (url.pathname === new URL(HOME).pathname || url.pathname.endsWith('/index.html')) e.respondWith(page(e));
  } else if (url.searchParams.has('v')) {
    e.respondWith(caches.open(CACHE).then(c => c.match(e.request)).catch(() => null).then(hit => hit || fetch(e.request)));
  }
});
