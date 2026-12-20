// SANDBOX SPIKE ONLY (offline facts, course-and-lab-shared issue 46).
// Drives the offline course page in one browser engine and prints one JSON
// line per step. Steps never stop the run; failures are recorded.
//
// Env: BROWSER chromium|firefox|webkit, PHASE c|b|after|fresh, SITE (origin),
//      PROFILES (folder for persistent profiles), STEP_TIMEOUT_MS.
// Offline = the persistent profile is relaunched with the parts in OFFLINE_MODE:
//   proxy    every request goes to a dead proxy (127.0.0.1:9)
//   route    Playwright aborts every request to the site host that reaches the network
//   emulate  Playwright's offline emulation (context option offline: true)
// Default: all three in Chromium; proxy and route in Firefox and WebKit, where
// Playwright's offline emulation also blocks navigations a service worker would answer.
const fs = require('node:fs');
const path = require('node:path');
const pw = require('playwright');

const BROWSER = process.env.BROWSER || 'chromium';
const PHASE = process.env.PHASE || 'c';
const SITE = process.env.SITE || 'https://snowch-labs.github.io';
const COURSE = SITE + '/pipeline-sandbox-course/';
const PROFILES = process.env.PROFILES || path.resolve('profiles');
const STEP_TIMEOUT = Number(process.env.STEP_TIMEOUT_MS || 600000);
const HOST = new URL(SITE).host;
const OFFLINE_MODE = (process.env.OFFLINE_MODE || (BROWSER === 'chromium' ? 'proxy,route,emulate' : 'proxy,route')).split(',');
const started = Date.now();

function out(record) { console.log(JSON.stringify({browser: BROWSER, phase: PHASE, t: Math.round((Date.now() - started) / 1000), ...record})); }

async function launch(name, offline) {
  const dir = path.join(PROFILES, BROWSER + '-' + name);
  fs.mkdirSync(dir, {recursive: true});
  const mode = (part) => offline && OFFLINE_MODE.includes(part);
  const options = {headless: true, offline: mode('emulate'), serviceWorkers: 'allow', viewport: {width: 1000, height: 700}};
  if (BROWSER === 'chromium' && process.env.CHROMIUM) options.executablePath = process.env.CHROMIUM;
  if (mode('proxy')) options.proxy = {server: 'http://127.0.0.1:9'};
  const context = await pw[BROWSER].launchPersistentContext(dir, options);
  const aborted = [];
  if (mode('route')) await context.route((url) => url.host === HOST, (route) => { aborted.push(route.request().url()); return route.abort(); });
  const page = context.pages()[0] || await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 200)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 200)); });
  return {context, page, aborted, errors, offline: offline ? OFFLINE_MODE.join('+') : false};
}

async function step(session, name, fn) {
  const t = Date.now();
  let result, timer;
  try {
    result = await Promise.race([fn(session.page),
      new Promise((_, reject) => { timer = setTimeout(() => reject(Error('step timeout')), STEP_TIMEOUT); })]);
  } catch (error) {
    result = {driverError: String(error.message || error).slice(0, 400)};
  } finally {
    clearTimeout(timer);
  }
  out({offline: session.offline, step: name, ms: Date.now() - t, result,
    pageErrors: session.errors.splice(0), abortedRequests: session.aborted.length});
  return result;
}

async function open(session, course, query = '') {
  const page = session.page;
  const response = await page.goto(COURSE + course + '/' + query, {waitUntil: 'load', timeout: 60000});
  await page.waitForFunction(() => window.__ready === true, null, {timeout: 30000});
  // Let the course worker take control on a first visit.
  const info = await page.evaluate(() => window.api.info());
  if (!info.controller) {
    await page.reload({waitUntil: 'load'});
    await page.waitForFunction(() => window.__ready === true, null, {timeout: 30000});
    info.afterReload = await page.evaluate(() => window.api.info());
  }
  return {http: response?.status() ?? null, fromServiceWorker: response?.fromServiceWorker?.() ?? null, ...info};
}

const api = (name, ...args) => (page) => page.evaluate(([n, a]) => window.api[n](...a), [name, args]);
const frame = (cmd, args) => (page) => page.evaluate(([c, a]) => window.api.frame(c, a), [cmd, args]);

// Start a save through the frame and reload the page once it has handled `after` files.
async function interruptedSave(page, after) {
  await page.evaluate(() => { window.__progress = [0, 0]; window.api.frame('save').catch(() => {}); });
  const deadline = Date.now() + 300000;
  let progress = [0, 0];
  while (Date.now() < deadline) {
    progress = await page.evaluate(() => window.__progress);
    if (progress[0] >= after) break;
    await page.waitForTimeout(200);
  }
  await page.reload({waitUntil: 'load'});
  await page.waitForFunction(() => window.__ready === true);
  return {interruptedAt: progress};
}

async function phaseC() {
  let s = await launch('c', false);
  await step(s, 'open c1 online', (p) => open(s, 'c1'));
  await step(s, 'register runtime worker with a scope above its folder', api('registerRuntimeWorker', '/pipeline-sandbox-shared/'));
  await step(s, 'frame hello', frame('hello'));
  await step(s, 'estimate before save', api('estimate'));
  await step(s, 'workers from runtime path, before save', api('probeWorkers'));
  await step(s, 'C save through frame', frame('save'));
  await step(s, 'C verify', frame('verify'));
  await step(s, 'estimate after save', api('estimate'));
  await step(s, 'persist from course page', api('persist'));
  await step(s, 'tamper one saved file', frame('tamper', {path: 'c-dev/3.bin'}));
  await step(s, 'C verify after tamper', frame('verify'));
  await step(s, 'C save again (repair)', frame('save'));
  await step(s, 'C verify after repair', frame('verify'));
  await step(s, 'C remove saved copy', frame('remove'));
  await step(s, 'C save interrupted by reload', (p) => interruptedSave(p, 400));
  await step(s, 'C save resumed', frame('save'));
  await step(s, 'C verify after resume', frame('verify'));
  await step(s, 'caches', api('caches'));
  await step(s, 'workers from runtime path, after save', api('probeWorkers'));
  await step(s, 'reset worker stats', api('stats', true));
  await step(s, 'C boot through frame, online', frame('boot'));
  await step(s, 'worker stats after frame boot', api('stats'));
  await step(s, 'route b: course page imports runtime itself, online', api('bootDirect'));
  await step(s, 'worker stats after direct boot', api('stats'));
  await s.context.close();
  await offlineC();
}

async function offlineC() {
  const s = await launch('c', true);
  await step(s, 'open c1 offline', (p) => open(s, 'c1'));
  await step(s, 'frame hello offline', frame('hello'));
  await step(s, 'C boot through frame, offline', frame('boot'));
  await step(s, 'worker stats after offline frame boot', api('stats'));
  await step(s, 'workers from runtime path, offline', api('probeWorkers'));
  await step(s, 'route b offline: course page imports runtime itself', api('bootDirect'));
  await step(s, 'estimate offline', api('estimate'));
  await s.context.close();
}

async function phaseB() {
  let s = await launch('b', false);
  await step(s, 'open c1 online', (p) => open(s, 'c1'));
  await step(s, 'estimate before save', api('estimate'));
  await step(s, 'B save by course c1', api('saveB'));
  await step(s, 'B verify c1', api('verifyB'));
  await step(s, 'estimate after c1 save', api('estimate'));
  await step(s, 'open c2 online', (p) => open(s, 'c2'));
  await step(s, 'B save by course c2', api('saveB'));
  await step(s, 'estimate after c2 save', api('estimate'));
  await step(s, 'caches with two course copies', api('caches'));
  await step(s, 'B remove c2 copy', api('removeB'));
  await step(s, 'estimate 10 s after c2 removal', async (p) => { await p.waitForTimeout(10000); return api('estimate')(p); });
  await step(s, 'open c1 online again', (p) => open(s, 'c1'));
  await step(s, 'C save through frame (both workers now hold a copy)', frame('save'));
  await step(s, 'estimate with B and C copies', api('estimate'));
  // A third copy of the runtime on the origin (c2 saves again), then remove it.
  await step(s, 'third copy: B save by course c2 again, then estimate, then remove', async () => {
    const page = await s.context.newPage();
    try {
      await page.goto(COURSE + 'c2/', {waitUntil: 'load'});
      await page.waitForFunction(() => window.__ready === true);
      const save = await page.evaluate(() => window.api.saveB().catch((e) => ({thrown: String(e)})));
      const estimate = await page.evaluate(() => window.api.estimate());
      const verify = await page.evaluate(() => window.api.verifyB().catch((e) => ({thrown: String(e)})));
      const removed = await page.evaluate(() => window.api.removeB());
      return {save, estimate,
        verify: {ok: verify.ok, missingCount: verify.missingCount, badCount: verify.badCount}, removed};
    } finally { await page.close(); }
  });
  await step(s, 'Pages gzip response stored as it is', api('rawProbe', 'v86.wasm'));
  await step(s, 'reset worker stats', api('stats', true));
  await step(s, 'B boot, direct import, online', api('bootDirect'));
  await step(s, 'worker stats after direct boot', api('stats', true));
  await step(s, 'C boot through frame, online', frame('boot'));
  await step(s, 'worker stats after frame boot', api('stats'));
  await s.context.close();
  await offlineB();
}

async function offlineB() {
  const s = await launch('b', true);
  await step(s, 'open c1 offline', (p) => open(s, 'c1'));
  await step(s, 'B boot, direct import, offline', api('bootDirect'));
  await step(s, 'worker stats after offline direct boot', api('stats', true));
  await step(s, 'C boot through frame, offline', frame('boot'));
  await step(s, 'worker stats after offline frame boot', api('stats'));
  await s.context.close();
}

// After the runtime site removed the version (and published status.json), and
// the course site published a new lesson and worker revision.
async function phaseAfter() {
  let s = await launch('b', false);
  await step(s, 'open c1 online after removal', (p) => open(s, 'c1'));
  await step(s, 'registrations and lesson after reload', async (p) => {
    await p.reload({waitUntil: 'load'});
    await p.waitForFunction(() => window.__ready === true);
    return p.evaluate(() => window.api.info());
  });
  await step(s, 'status.json from course page', api('status'));
  await step(s, 'frame hello online after removal', frame('hello'));
  await step(s, 'status.json from runtime frame', frame('status'));
  await step(s, 'C verify saved copy online after removal', frame('verify'));
  await step(s, 'reset worker stats', api('stats', true));
  await step(s, 'C boot through frame, online after removal', frame('boot'));
  await step(s, 'B boot, direct import, online after removal', api('bootDirect'));
  await step(s, 'worker stats', api('stats'));
  await step(s, 'C save again after removal (update or repair attempt)', frame('save'));
  await s.context.close();

  s = await launch('b', true);
  await step(s, 'open c1 offline after removal', (p) => open(s, 'c1'));
  await step(s, 'status.json from runtime frame, offline', frame('status'));
  await step(s, 'C boot through frame, offline after removal', frame('boot'));
  await step(s, 'B boot, direct import, offline after removal', api('bootDirect'));
  await s.context.close();

  s = await launch('fresh-after', false);
  await step(s, 'fresh profile: open c1 online after removal', (p) => open(s, 'c1'));
  await step(s, 'fresh profile: direct boot after removal', api('bootDirect'));
  await step(s, 'fresh profile: frame hello after removal', frame('hello'));
  await s.context.close();
}

// Four copies of the runtime on one origin (B by c1, c2, c3 and C), in a fresh profile.
async function phaseQuota() {
  const s = await launch('quota', false);
  for (const course of ['c1', 'c2', 'c3']) {
    await step(s, 'open ' + course, (p) => open(s, course));
    await step(s, 'B save by ' + course, api('saveB'));
    await step(s, 'estimate after ' + course, api('estimate'));
  }
  await step(s, 'C save through frame (fourth copy)', frame('save'));
  await step(s, 'estimate after four copies', api('estimate'));
  await step(s, 'C verify', frame('verify'));
  await step(s, 'caches', api('caches'));
  await s.context.close();
}

async function main() {
  out({start: true, site: SITE, playwright: require('playwright/package.json').version});
  const phases = {c: phaseC, b: phaseB, after: phaseAfter, offline: async () => { await offlineC(); await offlineB(); }, quota: phaseQuota, none: async () => {}};
  for (const name of PHASE.split(',')) await phases[name]();
  out({end: true});
}

main().catch((error) => { out({fatal: String(error.stack || error)}); process.exitCode = 1; });
