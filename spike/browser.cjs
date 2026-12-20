// SANDBOX SPIKE ONLY. Drives spike/course/ on Pages in Chromium, one fresh
// context per case, and prints one JSON line per case.
const COURSE = 'https://snowch-labs.github.io/pipeline-sandbox-course/';
const ALL = {
  A: 'rt=v0&mode=boot&cores=1&shim=none&gcc=1',
  B: 'rt=v0&mode=boot&cores=2&shim=none&gcc=0',
  C: 'rt=v0&mode=boot&cores=1&shim=require-corp&gcc=0',
  D: 'rt=v0&mode=boot&cores=2&shim=require-corp&gcc=1',
  E: 'rt=v0&mode=boot&cores=1&shim=credentialless&gcc=0',
  F: 'rt=v0&mode=boot&cores=2&shim=credentialless&gcc=1',
  G: 'rt=v0&mode=restore&cores=1&shim=none&gcc=1',
  H: 'rt=v1&mode=restore&cores=1&shim=none&gcc=0',
  I: 'rt=v0&mode=restore&cores=1&shim=require-corp&gcc=0',
};

async function run(browser, name, query) {
  const context = await browser.newContext({serviceWorkers: 'allow'});
  const page = await context.newPage();
  const responses = {}, failed = [], console_ = [], navigations = [];
  page.on('response', r => {
    if (!r.url().includes('/pipeline-sandbox-shared/')) return;
    const key = r.status() + (r.fromServiceWorker() ? ' via-sw' : '');
    responses[key] = (responses[key] || 0) + 1;
  });
  page.on('requestfailed', r => failed.push(r.url() + ' ' + (r.failure()?.errorText || '')));
  page.on('console', m => {
    if (m.text().startsWith('SPIKE-STEP')) console.log(new Date().toISOString(), name, m.text());
    else if (['error', 'warning'].includes(m.type())) console_.push(m.text().slice(0, 300));
  });
  page.on('pageerror', e => console_.push('pageerror ' + e.message.slice(0, 300)));
  page.on('framenavigated', f => { if (f === page.mainFrame()) navigations.push(f.url()); });
  const started = Date.now();
  let docHeaders = null;
  const nav = await page.goto(COURSE + '?' + query, {waitUntil: 'domcontentloaded'});
  docHeaders = nav && {status: nav.status(), coop: nav.headers()['cross-origin-opener-policy'] || null,
    coep: nav.headers()['cross-origin-embedder-policy'] || null};
  let spike;
  while (Date.now() - started < 9 * 60 * 1000) {
    try { spike = await page.evaluate(() => window.__spike); } catch { spike = undefined; }
    if (spike) break;
    await new Promise(r => setTimeout(r, 2000));
  }
  const out = {case: name, query, wall_ms: Date.now() - started, firstDocument: docHeaders,
    navigations: navigations.length, spike: spike || 'TIMEOUT', playwrightRuntimeResponses: responses,
    requestFailed: failed, console: console_.slice(0, 20)};
  if (!spike) out.log = await page.textContent('#log').catch(() => null);
  console.log(JSON.stringify(out));
  await context.close();
}

async function main() {
  const {chromium} = require('playwright');
  const browser = await chromium.launch({executablePath: process.env.CHROMIUM});
  console.log(JSON.stringify({browser: browser.version()}));
  try {
    for (const name of (process.env.CASES || Object.keys(ALL).join(',')).split(','))
      await run(browser, name, ALL[name]);
  } finally {
    await browser.close();
  }
}

main().catch(err => { console.error(err); process.exitCode = 1; });
