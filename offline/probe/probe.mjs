// SANDBOX SPIKE ONLY (offline facts, course-and-lab-shared issue 46).
// Probes run by the test driver from a page on HTTPS Pages:
//  - local(port, path): can this page reach a runtime on http://127.0.0.1:<port>/ (fact 7)?
//  - asset(url): can this page read a GitHub release asset with fetch (fact 8)?
const short = (e) => String(e?.message || e).slice(0, 300);

async function tryFetch(url, init) {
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
    try {
      const m = await import(base + 'offline-lib.mjs');
      out.moduleImport = {ok: true, exports: Object.keys(m).length};
    } catch (e) { out.moduleImport = {error: short(e)}; }
    out.frame = await frame(base + 'start.html' + (boot ? '?boot=1' : '?boot=0'), boot ? 300000 : 20000);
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
