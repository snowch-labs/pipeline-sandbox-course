// The trial as the owner does it, on the live copy: node live.cjs
const playwright = require('playwright');
const assert = require('node:assert/strict');
(async () => {
  const at = 'https://snowch-labs.github.io/pipeline-sandbox-course/warm-try/chapters/first-program/lesson-1/';
  const browser = await playwright[process.env.BROWSER || 'chromium'].launch({executablePath: process.env.CHROMIUM});
  try {
    const context = await browser.newContext({viewport: {width: 390, height: 844}, hasTouch: true});
    const page = await context.newPage(), errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const ready = () => page.waitForFunction(() => window.cFoundryCodeRunner && document.querySelector('[data-build]')?.getAttribute('aria-disabled') === 'false');
    const note = () => page.textContent('[data-trial-note]');
    const count = () => page.locator('[data-trial-list] li').count();
    const build = async () => {
      const before = await count();
      const closed = page.locator('[data-step=run] .step-title button[aria-expanded=false]');
      if (await closed.count()) await closed.click();
      await page.locator('[data-build]').click();
      await page.waitForFunction(n => document.querySelectorAll('[data-trial-list] li').length > n, before, {timeout: 300000});
      if (await page.locator('[data-intro-back]').isVisible()) await page.locator('[data-intro-back]').click();
    };
    await page.goto(at);
    await ready();
    assert.equal(await page.locator('meta[name=robots]').getAttribute('content'), 'noindex');
    assert.equal(await count(), 0);
    assert.match(await page.textContent('.copy-note'), /not the course/);
    assert.ok(await page.locator('#source-and-licences a').count() > 2);
    await build();
    await page.waitForTimeout(60000);
    await page.reload();
    await ready();
    await page.waitForFunction(() => /is done/.test(document.querySelector('[data-trial-note]').textContent), null, {timeout: 90000});
    await build();
    await page.locator('[data-trial-on]').uncheck({noWaitAfter: true}).catch(() => {});
    await page.waitForFunction(() => /is off/.test(document.querySelector('[data-trial-note]')?.textContent ?? ''));
    await ready();
    await page.waitForTimeout(3000);
    assert.equal(await page.evaluate(() => cFoundryCodeRunner.boots), 0);
    await build();
    await page.locator('[data-trial-copy]').click();
    console.log(await page.inputValue('[data-trial-text]'));
    assert.ok((await page.inputValue('[data-trial-text]')).includes('version ' + /at ([0-9a-f]{7})/.exec(await (await context.request.get(new URL('../../../COPY.txt', at).href)).text())[1]));
    // The live course's own work is not touched.
    assert.deepEqual(await page.evaluate(() => Object.keys(localStorage).filter(key => key.startsWith('c-foundry'))), []);
    assert.deepEqual(errors, []);
    console.log('PASS the trial on the live copy');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
