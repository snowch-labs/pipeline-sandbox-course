// SANDBOX SPIKE ONLY (offline facts, course-and-lab-shared issue 46).
// Real Safari through safaridriver on a macOS runner. WebDriver sessions in
// Safari keep no data after the session, so this tests one session only.
// "Offline" here = packet filter rules that drop traffic to the GitHub Pages
// addresses (the runner keeps its other connections).
const {execSync} = require('node:child_process');
const {Builder} = require('selenium-webdriver');

const COURSE = 'https://snowch-labs.github.io/pipeline-sandbox-course/c1/';
const PAGES = '185.199.108.153 185.199.109.153 185.199.110.153 185.199.111.153 ' +
  '2606:50c0:8000::153 2606:50c0:8001::153 2606:50c0:8002::153 2606:50c0:8003::153';
const started = Date.now();
const out = (r) => console.log(JSON.stringify({browser: 'safari', t: Math.round((Date.now() - started) / 1000), ...r}));
const sh = (cmd) => { try { return execSync(cmd, {encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe']}).trim(); } catch (e) { return 'exit ' + e.status + ': ' + (e.stderr || e.stdout || '').trim().slice(0, 300); } };

async function main() {
  const driver = await new Builder().forBrowser('safari').build();
  await driver.manage().setTimeouts({script: 900000, pageLoad: 120000});
  const caps = await driver.getCapabilities();
  out({start: true, version: caps.get('browserVersion'), platform: caps.get('platformName')});
  const call = async (name, expr) => {
    const t = Date.now();
    let result;
    try {
      result = await driver.executeAsyncScript(`const done = arguments[arguments.length - 1];
        (async () => (${expr}))().then((r) => done({ok: r}), (e) => done({error: String(e && e.stack || e)}));`);
    } catch (e) { result = {driverError: String(e.message || e).slice(0, 300)}; }
    out({step: name, ms: Date.now() - t, result});
    return result;
  };
  const open = async (name) => {
    await driver.get(COURSE);
    try {
      await driver.wait(async () => driver.executeScript('return window.__ready === true'), 60000);
    } catch (e) {
      const diagnostic = await driver.executeScript(`return {url: location.href, title: document.title,
        api: typeof window.api, serviceWorker: typeof navigator.serviceWorker, caches: typeof caches,
        log: document.getElementById('log')?.textContent || null, secure: isSecureContext}`).catch((x) => String(x));
      out({step: name, result: {notReady: String(e.message).slice(0, 200), diagnostic}});
      return {};
    }
    return call(name, 'window.api.info()');
  };
  try {
    const first = await open('open c1 online');
    if (!first.ok?.controller) await open('open c1 online again (worker control)');
    await call('frame hello', "window.api.frame('hello')");
    await call('estimate before save', 'window.api.estimate()');
    await call('persist', 'window.api.persist()');
    await call('workers from runtime path, before save', 'window.api.probeWorkers()');
    await call('C save through frame', "window.api.frame('save')");
    await call('C verify', "window.api.frame('verify')");
    await call('estimate after C save', 'window.api.estimate()');
    await call('Pages gzip response stored as it is', "window.api.rawProbe('v86.wasm')");
    await call('B save by course c1', 'window.api.saveB()');
    await call('estimate after B save too', 'window.api.estimate()');
    await call('caches', 'window.api.caches()');
    await call('workers from runtime path, after save', 'window.api.probeWorkers()');
    await call('reset stats', 'window.api.stats(true)');
    await call('C boot through frame, online', "window.api.frame('boot')");
    await call('stats after frame boot', 'window.api.stats(true)');

    out({step: 'block GitHub Pages addresses', result: sh(`printf 'block drop out quick inet proto {tcp,udp} to {${PAGES.split(' ').filter((a) => !a.includes(':')).join(',')}}\\nblock drop out quick inet6 proto {tcp,udp} to {${PAGES.split(' ').filter((a) => a.includes(':')).join(',')}}\\n' > /tmp/pages.pf && sudo pfctl -f /tmp/pages.pf -e 2>&1; sudo pfctl -sr 2>&1`)});
    out({step: 'curl Pages while blocked', result: sh('curl -sS -m 10 -o /dev/null -w "%{http_code}" https://snowch-labs.github.io/pipeline-sandbox-course/offline-marker.txt')});
    await open('reload c1 with Pages blocked');
    await call('frame hello with Pages blocked', "window.api.frame('hello')");
    await call('C boot through frame, Pages blocked', "window.api.frame('boot')");
    await call('stats after blocked frame boot', 'window.api.stats(true)');
    await call('B boot, direct import, Pages blocked', 'window.api.bootDirect()');
    await call('stats after blocked direct boot', 'window.api.stats(true)');
    await call('estimate at end', 'window.api.estimate()');
  } finally {
    out({step: 'unblock', result: sh('sudo pfctl -d 2>&1; sudo pfctl -F rules 2>&1')});
    await driver.quit();
  }
}

main().catch((e) => { out({fatal: String(e.stack || e)}); process.exitCode = 1; });
