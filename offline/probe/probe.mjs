// SANDBOX SPIKE ONLY (offline facts, course-and-lab-shared issue 46).
// Probes run by the test driver from a page on HTTPS Pages:
//  - local(port, path): can this page reach a runtime on http://127.0.0.1:<port>/ (fact 7)?
//  - asset(url): can this page read a GitHub release asset with fetch (fact 8)?
const short = (e) => String(e?.message || e).slice(0, 300);
// Each probe gives up after 20 s, for example while a permission prompt waits.
const limit = (promise, ms = 20000) => Promise.race([promise,
  new Promise((resolve) => setTimeout(() => resolve({timeout: 'no answer in ' + ms / 1000 + ' s'}), ms))]);

function tryFetch(url, init) { return limit(fetchOnce(url, init)); }
async function fetchOnce(url, init) {
  try {
    const response = await fetch(url, init);
    const out = {ok: response.ok, status: response.status, type: response.type, url: response.url,
      redirected: response.redirected,
      headers: Object.fromEntries([...response.headers].filter(([k]) => /^(access-control|content-length|content-type|content-encoding)/.test(k)))};
    if (init?.read !== false) out.bytes = (await response.arrayBuffer()).byteLength;
    else await response.body?.cancel();
    return out;
  } catch (error) {
    return {error: short(error)};
  }
}

function frame(src, wait = 240000) {
  return new Promise((resolve) => {
    const el = document.createElement('iframe');
    const timer = setTimeout(() => resolve({loadEvent: loaded, message: 'none in ' + wait / 1000 + ' s'}), wait);
    let loaded = false;
    el.onload = () => { loaded = true; };
    addEventListener('message', (e) => {
      if (e.source !== el.contentWindow) return;
      clearTimeout(timer);
      resolve({loadEvent: loaded, origin: e.origin, message: e.data});
    });
    el.src = src;
    document.body.append(el);
  });
}

window.probe = {
  async local(port, folder, {boot = false} = {}) {
    const base = `http://127.0.0.1:${port}/${folder}/`;
    const out = {page: location.href, secure: isSecureContext, base};
    out.fetchCors = await tryFetch(base + 'c-dev.json');
    out.fetchNoCors = await tryFetch(base + 'c-dev.json', {mode: 'no-cors'});
    out.moduleImport = await limit(import(base + 'offline-lib.mjs').then(
      (m) => ({ok: true, exports: Object.keys(m).length}), (e) => ({error: short(e)})));
    out.frame = await frame(base + 'start.html' + (boot ? '?boot=1' : '?boot=0'), boot ? 120000 : 20000);
    return out;
  },
  async asset(url, read = true) {
    return {
      cors: await tryFetch(url, {read}),
      noCors: await tryFetch(url, {mode: 'no-cors', read: false}),
    };
  },
};
window.__ready = true;
