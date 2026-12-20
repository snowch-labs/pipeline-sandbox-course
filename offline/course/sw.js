// SANDBOX SPIKE ONLY (offline facts, course-and-lab-shared issue 46).
// The course's own service worker, scoped to one course path.
// - Its own files: network first (revalidated), saved copy when that fails.
// - Option B: runtime files under /pipeline-sandbox-shared/ from the course's
//   own saved copy of the runtime, when the course saved one.
// Everything else goes to the network untouched.
const REV = 'course-sw-REV';
const SCOPE = new URL('./', self.location).href;
const COURSE = new URL(SCOPE).pathname.split('/').at(-2);
const SHELL = 'course-' + COURSE + '-shell';
const RUNTIME = 'course-' + COURSE + '-runtime-';
const RUNTIME_SITE = new URL('/pipeline-sandbox-shared/', self.location).href;
const OWN = ['./', 'index.html', 'course.mjs', 'offline-lib.mjs', 'lesson.txt'];
let stats;
const reset = () => { stats = {rev: REV, scope: SCOPE, ownFromNetwork: 0, ownFromCache: 0,
  runtimeFromCache: 0, runtimeToNetwork: 0, fresh: 0, other: 0, examples: []}; };
reset();

self.addEventListener('install', (event) => event.waitUntil((async () => {
  const cache = await caches.open(SHELL);
  await cache.addAll(OWN.map((path) => new Request(path, {cache: 'no-cache'})));
  await self.skipWaiting();
})()));
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

async function own(request) {
  const cache = await caches.open(SHELL);
  try {
    const response = await fetch(request, {cache: 'no-cache'});
    if (response.ok) await cache.put(request.url.split('?')[0], response.clone());
    stats.ownFromNetwork++;
    return response;
  } catch (error) {
    const hit = await cache.match(request, {ignoreSearch: true});
    if (!hit) throw error;
    stats.ownFromCache++;
    return hit;
  }
}

async function runtime(request, url) {
  for (const name of await caches.keys()) {
    if (!name.startsWith(RUNTIME)) continue;
    const hit = await (await caches.open(name)).match(url.origin + url.pathname);
    if (hit) { stats.runtimeFromCache++; return hit; }
  }
  stats.runtimeToNetwork++;
  return fetch(request);
}

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  const note = (kind) => { if (stats.examples.length < 12) stats.examples.push(kind + ' ' + url.pathname); };
  if (event.request.method !== 'GET') return;
  if (url.searchParams.has('fresh')) { stats.fresh++; return; }
  if (url.href.startsWith(SCOPE)) { note('own'); return event.respondWith(own(event.request)); }
  if (url.href.startsWith(RUNTIME_SITE)) { note('runtime'); return event.respondWith(runtime(event.request, url)); }
  stats.other++;
  note('other');
});

self.addEventListener('message', (event) => {
  if (event.data?.cmd !== 'stats') return;
  event.ports[0]?.postMessage(stats);
  if (event.data.reset) reset();
});
