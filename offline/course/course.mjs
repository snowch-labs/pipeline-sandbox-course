// SANDBOX SPIKE ONLY (offline facts, course-and-lab-shared issue 46).
// A course page that can start the sibling runtime two ways:
//   frame   option C: a same-origin frame at the runtime's own path (runtime saves itself)
//   direct  option B, or route (b) of C: this page imports the runtime's modules itself
// The test driver calls window.api.* and reads the results.
import * as lib from './offline-lib.mjs';

const params = new URLSearchParams(location.search);
const version = params.get('v') || 'v0.2.0-rc.1';
const RT = new URL(`/pipeline-sandbox-shared/${version}/`, location.origin).href;
const COURSE = location.pathname.split('/').at(-2);
const B_CACHE = `course-${COURSE}-runtime-${version}`;
const log = (text) => { document.getElementById('log').textContent += text + '\n'; };

const registered = (async () => {
  if (!navigator.serviceWorker) throw Error('navigator.serviceWorker is ' + typeof navigator.serviceWorker);
  await navigator.serviceWorker.register('sw.js', {scope: './'});
  return navigator.serviceWorker.ready;
})().catch((e) => { throw Error('course worker: ' + e); });
registered.catch(() => {});

// The runtime frame, reached over a MessageChannel.
let framePort, nextId = 1;
const pending = new Map();
function openFrame() {
  return framePort ??= new Promise((resolve, reject) => {
    const frame = document.createElement('iframe');
    frame.src = RT + 'frame.html';
    frame.title = 'Runtime';
    const timer = setTimeout(() => reject(Error('frame did not connect in 30 s')), 30000);
    frame.addEventListener('load', () => {
      const channel = new MessageChannel();
      channel.port1.onmessage = ({data}) => {
        if (data.id === 0) { clearTimeout(timer); return resolve(channel.port1); }
        if (data.progress) { window.__progress = data.progress; return; }
        const p = pending.get(data.id);
        pending.delete(data.id);
        data.ok ? p?.resolve(data.result) : p?.reject(Error(data.error));
      };
      frame.contentWindow.postMessage({type: 'connect'}, location.origin, [channel.port2]);
    });
    frame.addEventListener('error', () => reject(Error('frame error')));
    document.body.append(frame);
  });
}
async function frame(cmd, args) {
  const port = await openFrame();
  const id = nextId++;
  return new Promise((resolve, reject) => {
    pending.set(id, {resolve, reject});
    port.postMessage({id, cmd, args});
  });
}

async function runtimeWorker() {
  const registration = await navigator.serviceWorker?.getRegistration(RT);
  return registration && registration.scope === RT ? registration.active : null;
}

let bFiles;
window.api = {
  async info() {
    let lesson = null;
    try { lesson = (await (await fetch('lesson.txt')).text()).trim(); } catch (e) { lesson = 'error ' + e; }
    document.getElementById('lesson').textContent = lesson;
    let courseWorkerError = null;
    try { await registered; } catch (e) { courseWorkerError = String(e); }
    const regs = await navigator.serviceWorker?.getRegistrations?.() || [];
    return {course: COURSE, lesson, serviceWorkerApi: typeof navigator.serviceWorker, cacheStorageApi: typeof caches, isolated: crossOriginIsolated, secure: isSecureContext,
      controller: navigator.serviceWorker?.controller?.scriptURL || null, courseWorkerError,
      registrations: regs.map((r) => r.scope), userAgent: navigator.userAgent};
  },
  frame,
  // Option B: this course saves the runtime into its own cache.
  async saveB() {
    const m = await lib.manifest(RT);
    bFiles = m.files;
    return {manifestSha256: m.sha256, ...await lib.save(B_CACHE, RT, m.files, {by: 'course-' + COURSE,
      progress: (d, t) => { window.__progress = [d, t]; }})};
  },
  async verifyB() { bFiles ??= (await lib.manifest(RT)).files; return lib.verify(B_CACHE, RT, bFiles); },
  tamperB: (path) => lib.tamper(B_CACHE, RT, path),
  removeB: () => caches.delete(B_CACHE),
  bootDirect: () => lib.exercise(RT),
  estimate: () => lib.estimate(),
  persist: () => lib.persist(),
  caches: () => lib.cacheSummary(),
  async stats(reset = false) {
    return {course: await lib.workerStats(navigator.serviceWorker?.controller, reset),
      runtime: await lib.workerStats(await runtimeWorker(), reset)};
  },
  // Route (c): workers served from the runtime path.
  async probeWorkers() {
    const out = {};
    const wait = (target, send) => new Promise((resolve) => {
      const timer = setTimeout(() => resolve('no answer in 20 s'), 20000);
      target.onmessage = (e) => { clearTimeout(timer); resolve(e.data); };
      send();
    });
    try {
      const worker = new Worker(RT + 'probe-worker.js');
      worker.onerror = (e) => { out.dedicatedError = String(e.message || 'error event'); };
      out.dedicated = await wait(worker, () => worker.postMessage('go'));
      worker.terminate();
    } catch (e) { out.dedicated = 'throws ' + e; }
    try {
      if (typeof SharedWorker === 'undefined') out.shared = 'SharedWorker not available';
      else {
        const shared = new SharedWorker(RT + 'probe-worker.js');
        shared.onerror = (e) => { out.sharedError = String(e.message || 'error event'); };
        out.shared = await wait(shared.port, () => { shared.port.start(); shared.port.postMessage('go'); });
      }
    } catch (e) { out.shared = 'throws ' + e; }
    return out;
  },
  // Can a course page register the runtime's worker, and with what scope?
  async registerRuntimeWorker(scope = RT) {
    try {
      const r = await navigator.serviceWorker.register(RT + 'sw.js', {scope});
      return {ok: true, scope: r.scope};
    } catch (e) { return {ok: false, error: String(e)}; }
  },
  async status() {
    try {
      const response = await fetch('/pipeline-sandbox-shared/status.json?fresh=1', {cache: 'no-store'});
      return {http: response.status, body: response.ok ? await response.json() : null};
    } catch (e) { return {error: String(e)}; }
  },
  // What Cache Storage keeps for a gzip-encoded Pages response stored as it is.
  async rawProbe(path = 'v86.wasm') {
    const url = RT + path + '?fresh=1';
    const response = await fetch(url, {cache: 'no-store'});
    const timing = performance.getEntriesByName(url).at(-1);
    const headers = Object.fromEntries(['content-encoding', 'content-length', 'content-type', 'cache-control']
      .map((h) => [h, response.headers.get(h)]));
    const cache = await caches.open('probe-raw');
    await cache.put(url, response);
    const back = await cache.match(url);
    const backHeaders = Object.fromEntries(['content-encoding', 'content-length'].map((h) => [h, back.headers.get(h)]));
    const bytes = (await back.arrayBuffer()).byteLength;
    await caches.delete('probe-raw');
    return {network: {headers, encodedBodySize: timing?.encodedBodySize, decodedBodySize: timing?.decodedBodySize},
      cached: {headers: backHeaders, arrayBufferBytes: bytes}};
  },
};
log('ready ' + COURSE + ' ' + version);
window.__ready = true;
