// Lesson 1.3 as the owner does it: node live.cjs
const {chromium, firefox, webkit} = require('playwright');
const assert = require('node:assert/strict');
const ROOT = process.env.ROOT || 'https://snowch-labs.github.io/pipeline-sandbox-course/step-try/';
const WAIT = {timeout: 120_000};
(async () => {
  const name = process.env.BROWSER || 'chromium';
  const browser = await {chromium, firefox, webkit}[name].launch({executablePath: process.env.CHROMIUM});
  try {
    const page = await browser.newPage({viewport: {width: 390, height: 844}}), errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(ROOT + 'first-programs/add/');
    await page.waitForSelector('.step-title button');
    assert.equal(await page.locator('meta[name=robots]').getAttribute('content'), 'noindex');
    const seen = part => page.locator(`[data-${part}]`).isVisible();
    await page.locator('[data-choices] input').first().check();
    await page.click('[data-next=run]');
    await page.waitForTimeout(800);
    assert.deepEqual([await seen('run'), await seen('step-button')], [true, false]);
    await page.click('[data-run]');
    const back = page.locator('[data-intro-back]');
    if (await back.isVisible()) await back.click();
    await page.waitForSelector('[data-guess-feedback]', {state: 'visible', ...WAIT});
    if (await back.isVisible()) await back.click();
    assert.match(await page.innerText('[data-guess-feedback]'), /^You chose A/);
    await page.click('[data-next=why]');
    await page.waitForTimeout(800);
    assert.deepEqual([await seen('run'), await seen('step-button')], [false, true]);
    for (const words of [/^Line 5 ran/, /^Line 6 ran/, /^Line 7 ran/, /^Line 10 ran/, /^Line 11 ran/, /^Line 12 ran, and the program ended/]) {
      await page.click('[data-step-button]');
      await page.waitForFunction(text => new RegExp(text).test(document.querySelector('[data-status]').textContent), words.source, WAIT);
    }
    assert.equal(await page.locator('.is-onward').count(), 1);
    assert.equal(await page.evaluate(() => Object.keys(localStorage).some(key => key.startsWith('riscv-assembly'))), false);
    assert.equal(await page.evaluate(() => Object.keys(localStorage).some(key => key.startsWith('step-try:lesson:'))), true);
    assert.deepEqual(errors, []);
    console.log(name, 'PASS');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exit(1); });
