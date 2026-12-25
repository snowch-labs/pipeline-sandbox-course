// The project as the owner does it, all five steps: node live.cjs
const {chromium, firefox, webkit} = require('playwright');
const assert = require('node:assert/strict');
const programs = require('./programs.json');
const ROOT = process.env.ROOT || 'https://snowch-labs.github.io/pipeline-sandbox-course/project-try/';
const TYPED = [['add', 'milk', '2', 'stop'], ['add', 'tea', '7', 'show', 'stop'], ['add', 'tea', '7', 'total', 'stop'],
  ['add', 'tea', '7', 'find', 'tea', 'stop'], ['add', 'jam', 'two', 'show', 'stop']];
const WAIT = {timeout: 300_000};
(async () => {
  const name = process.env.BROWSER || 'chromium';
  const browser = await {chromium, firefox, webkit}[name].launch({executablePath: process.env.CHROMIUM});
  try {
    const page = await browser.newPage({viewport: {width: 390, height: 844}}), errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(ROOT);
    await page.click('[data-project]');
    await page.waitForSelector('.step-title button');
    assert.equal(await page.locator('meta[name=robots]').getAttribute('content'), 'noindex');
    assert.equal(await page.locator('.step-more summary', {hasText: 'Show an outline'}).count(), 5);
    const run = async lines => {
      await page.click('[data-build]');
      for (const line of lines) {
        const back = page.locator('[data-intro-back]');
        if (await back.isVisible()) await back.click();
        await page.waitForSelector('.program-input.is-waiting', WAIT);
        await page.evaluate(() => { window.before = document.querySelector('[data-status]').firstChild; });
        if (await back.isVisible()) await back.click();
        await page.fill('.program-row input', line);
        await page.click('.program-enter');
        await page.waitForFunction(() => {
          const {firstChild} = document.querySelector('[data-status]');
          return document.querySelector('.program-input').hidden || firstChild && firstChild !== window.before && firstChild.textContent !== 'The program is running.';
        }, null, WAIT);
      }
      await page.waitForSelector('[data-task-feedback]:not([hidden])', WAIT);
      return page.innerText('[data-task-feedback]');
    };
    assert.match(await run(['add', 'stop']), /^Not finished yet[^]*does not know the command add yet/);
    for (let step = 0; step < 5; step += 1) {
      await page.fill('[data-code]', programs[step + 1]);
      assert.match(await run(TYPED[step]), step < 4 ? new RegExp(`^Step ${step + 1} done`) : /^Project done/);
      console.log(name, 'step', step + 1, 'passed');
      if (step < 4) await page.click('.step-next button');
    }
    assert.equal(await page.evaluate(() => Object.keys(localStorage).some(key => key.startsWith('c-foundry:'))), false);
    assert.deepEqual(errors, []);
    console.log(name, 'PASS');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exit(1); });
