// SANDBOX SPIKE ONLY. Loads the test runtime from the sibling Pages path
// /pipeline-sandbox-shared/<rt>/site/ and reports what happened in window.__spike.
// Query: rt=v0|v1  mode=boot|restore  cores=1|2  shim=none|require-corp|credentialless  gcc=0|1
const params = new URLSearchParams(location.search);
const rt = params.get('rt') || 'v0';
const mode = params.get('mode') || 'boot';
const cores = params.get('cores') || '1';
const shim = params.get('shim') || 'none';
const gcc = params.get('gcc') === '1';
const t0 = performance.now();
const ms = () => Math.round(performance.now() - t0);
const result = {rt, mode, cores, shim, gcc, steps: {}, errors: [], csp: []};
const log = text => { document.getElementById('log').textContent += text + '\n'; };
addEventListener('securitypolicyviolation', e => result.csp.push(e.violatedDirective + ' ' + e.blockedURI));

function finish() {
  const entries = performance.getEntriesByType('resource')
    .filter(e => e.name.includes('/pipeline-sandbox-shared/'));
  const statuses = {};
  for (const e of entries) statuses[e.responseStatus] = (statuses[e.responseStatus] || 0) + 1;
  result.runtimeFetches = {count: entries.length, statuses,
    transferBytes: entries.reduce((n, e) => n + (e.transferSize || 0), 0),
    decodedBytes: entries.reduce((n, e) => n + (e.decodedBodySize || 0), 0)};
  result.total_ms = ms();
  log(JSON.stringify(result, null, 1));
  window.__spike = result;
}

async function isolate() {
  if (shim === 'none' || globalThis.crossOriginIsolated) return true;
  const key = 'spike-reloaded';
  if (sessionStorage.getItem(key)) return true; // reloaded once already; report whatever we got
  await navigator.serviceWorker.register('coi-sw.js?coep=' + shim, {scope: './'});
  await navigator.serviceWorker.ready;
  sessionStorage.setItem(key, String(Date.now()));
  location.reload();
  return false;
}

async function main() {
  if (!await isolate()) return;
  result.crossOriginIsolated = globalThis.crossOriginIsolated;
  result.sharedArrayBuffer = typeof SharedArrayBuffer;
  result.hardwareConcurrency = navigator.hardwareConcurrency;
  result.controlledBySW = Boolean(navigator.serviceWorker?.controller);
  result.userAgent = navigator.userAgent;
  const root = new URL(`/pipeline-sandbox-shared/${rt}/site/`, location.origin).href;
  result.root = root;
  const controller = new AbortController();
  const fail = error => { result.errors.push('runtime: ' + (error?.message || String(error))); controller.abort(); };
  const {connect} = await import(new URL('../guest.mjs', root).href);
  let vm, guest;
  if (mode === 'restore') {
    const [{restore}, {spec}] = await Promise.all([import(root + 'runtime.mjs'), import(root + 'trial.mjs')]);
    result.steps.imported = ms();
    const ready = await restore(root, fail, controller.signal, spec);
    result.steps.restore_returned = ms();
    result.restored = Boolean(ready);
    if (ready) ({vm, guest} = ready);
  }
  if (!vm) {
    const loader = cores === '2' ? 'spike-loader-2core.mjs' : 'loader.mjs';
    result.loader = loader;
    const {bootProfile} = await import(root + loader);
    result.steps.imported ??= ms();
    vm = await bootProfile('c-dev', root, fail, {signal: controller.signal});
    result.steps.vm_created = ms();
    guest = connect(vm);
    await guest.ready;
    result.steps.agent_ready = ms();
  }
  const diag = vm.v86?.cpu?.get_diagnostics?.();
  result.execution = diag?.execution ?? null;
  result.emulatorCores = Array.isArray(diag?.cores) ? diag.cores.length : diag?.cores ?? null;
  result.parallel_requested = vm.parallel_requested ?? null;
  result.parallel_fallback = vm.parallel_fallback ?? null;
  const probe = await guest.run('nproc; grep -c ^processor /proc/cpuinfo; uname -r');
  result.steps.first_command = ms();
  result.guest = probe.out.trim().split('\n');
  if (gcc) {
    await vm.prepareCompiler();
    result.steps.gcc_ready = ms();
    const built = await guest.run("printf 'int main(void){return 0;}\\n' > /tmp/a.c && gcc /tmp/a.c -o /tmp/a && /tmp/a && echo BUILT");
    result.steps.gcc_built = ms();
    result.gccOutput = (built.out + built.err).trim();
  }
  await guest.close();
}

main().then(() => window.__spike === undefined && result.crossOriginIsolated !== undefined && finish(),
  error => { result.errors.push(String(error?.stack || error)); finish(); });
