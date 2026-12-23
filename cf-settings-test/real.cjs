// The copy with Settings, on real Linux, in one browser, as a learner meets it.
// Usage: node cf-settings-test/real.cjs 390|820 [SCREENSHOT_DIR]
const assert = require('node:assert/strict');
const {launch, ROOT, engine} = require('./open.cjs');
const [size = '390', shots] = process.argv.slice(2), width = Number(size), height = width >= 768 ? 1180 : 844;
const PAGES = ['', ...['first-program', 'values'].flatMap(chapter =>
  ['', 'lesson-1/', 'lesson-2/', 'lesson-3/', 'lesson-4/', 'lesson-5/', 'task/'].map(page => `chapters/${chapter}/${page}`))];
const WARNINGS = 'Use trusted code only. Keep secrets out of the guest.';

(async () => {
  const browser = await launch(), errors = [];
  let page;
  const say = words => console.log(`${engine} ${width}: ${words}`);
  try {
    const context = await browser.newContext({viewport: {width, height}, hasTouch: true, ...(engine === 'firefox' ? {} : {isMobile: true})});
    page = await context.newPage();
    page.on('pageerror', error => errors.push(error.message));
    page.on('dialog', dialog => dialog.accept());
    const picture = async name => { if (shots) { await page.waitForTimeout(400); await page.screenshot({path: `${shots}/settings-${engine}-${width}-${name}.png`}); } };
    const idle = () => page.waitForFunction(() => document.querySelector('[data-build]')?.getAttribute('aria-disabled') === 'false', null, {timeout: 300_000});
    const text = async selector => (await page.textContent(selector)).replace(/\s+/g, ' ').trim();
    const choose = async (row, value) => {
      await page.locator('#app-status-open').tap();
      await page.locator(`#settings-${row} label:has(input[value="${value}"])`).tap();
      assert.equal(await page.isChecked(`#settings-${row} input[value="${value}"]`), true);
      await page.locator('[data-status-close]').tap();
      await page.waitForTimeout(900);
    };
    // The lessons are in steps: the program and Build and run are in the step Run it.
    const step = async id => {
      const title = page.locator(`[data-step=${id}] .step-title button`);
      if (await title.getAttribute('aria-expanded') !== 'true') await title.tap();
      await page.waitForTimeout(900);
      const more = page.locator(`[data-step=${id}] .step-more:has(.lesson-code):not([open]) > summary`);
      if (await more.isVisible()) { await more.tap(); await page.waitForTimeout(200); }
    };
    const build = async name => {
      const start = Date.now();
      await page.locator('[data-build]').tap();
      await page.waitForFunction(() => document.querySelector('[data-build]').getAttribute('aria-disabled') === 'true');
      await idle();
      say(`${name}: ${Date.now() - start} ms, ${await text('[data-status]')}`);
    };
    const outcome = () => page.evaluate(() => window.cFoundryCodeRunner.outcome);

    // Every page, in both themes: one header row, no sideways scroll, the warnings in the block.
    for (const theme of ['light', 'dark']) for (const [index, address] of PAGES.entries()) {
      await page.goto(ROOT + address);
      await page.locator('#app-status-open:enabled').waitFor();
      if (!index) await choose('theme', theme);
      const seen = await page.evaluate(() => ({wide: document.documentElement.scrollWidth > innerWidth,
        theme: document.documentElement.dataset.theme, first: document.querySelector('#source-and-licences > :first-child').textContent,
        tops: new Set([...document.querySelectorAll('header .header-actions button')].filter(node => node.getClientRects().length)
          .map(node => Math.round(node.getBoundingClientRect().top))).size,
        old: /Build with TinyCC|Run last build|App status/.test(document.body.innerText)}));
      assert.deepEqual(seen, {wide: false, theme, first: WARNINGS, tops: 1, old: false}, `${address} ${theme}`);
    }
    say(`${PAGES.length} pages in both themes`);
    await choose('theme', 'light');

    // The first start: true progress, the warnings in plain sight, the sources in a closed line.
    await page.goto(ROOT + 'chapters/first-program/lesson-1/');
    await idle();
    await step('run');
    const start = Date.now();
    await page.locator('[data-build]').tap();
    await page.locator('#code-runner-intro-dialog[open]').waitFor();
    assert.equal(await text('#runner-intro-warnings'), WARNINGS);
    const box = await page.locator('#runner-intro-warnings').boundingBox();
    assert.ok(box.y >= 0 && box.y + box.height <= height, 'the warnings are in view');
    assert.equal(await page.locator('[data-intro-sources] a').first().isVisible(), false);
    await page.locator('[data-intro-sources] > summary').tap();
    assert.ok(await page.locator('[data-intro-sources] a[href*="complete-corresponding-source"]').first().isVisible());
    await page.locator('[data-intro-sources] > summary').tap();
    await picture('first-start');
    await page.waitForFunction(() => /^Done\./.test(document.querySelector('[data-intro-status]').textContent.trim()), null, {timeout: 300_000});
    say(`first build with the start of Linux: ${Date.now() - start} ms`);
    await picture('first-start-done');
    await page.locator('[data-intro-back]').tap();
    assert.match(await page.textContent('[data-output]'), /Hello, C!/);
    assert.equal(await outcome(), 'done');
    await picture('lesson');

    // The compiler is chosen in Settings, and the output names the unusual one.
    await page.locator('#app-status-open').tap();
    await picture('settings');
    await page.locator('[data-status-close]').tap();
    await choose('compiler', 'tinycc');
    await build('TinyCC');
    assert.match(await text('[data-status]'), /^Built with TinyCC and ran/);
    await choose('compiler', 'gcc');
    const code = await page.inputValue('[data-code]');
    await page.fill('[data-code]', code.replace('return 0;', 'return 3;'));
    await build('exit status 3');
    assert.equal(await outcome(), 'program-failed');
    await page.fill('[data-code]', code.replace(';', ''));
    await build('a build that fails');
    assert.equal(await outcome(), 'build-failed');
    await page.fill('[data-code]', code.replace('return 0;', 'for (;;) {}'));
    await page.locator('[data-build]').tap();
    await page.waitForFunction(() => /^Running/.test(document.querySelector('[data-status]').textContent), null, {timeout: 120_000});
    await page.locator('#code-runner-open').tap();
    await page.locator('[data-runner-stop]').tap();
    await idle();
    assert.equal(await outcome(), 'stopped');
    assert.doesNotMatch(await text('[data-status]'), /Linux stopped.*Linux stopped/);
    await page.keyboard.press('Escape');
    await page.fill('[data-code]', code);
    await build('after the stop, with a new start of Linux');
    assert.match(await page.textContent('[data-output]'), /Hello, C!/);
    // A new page: Stop while Linux starts, then build at once. The late stop of the
    // first start must not take the Linux of the second build.
    await page.goto(ROOT + 'chapters/first-program/lesson-1/');
    await idle();
    await step('run');
    await page.locator('[data-build]').tap();
    await page.waitForFunction(() => /Starting Linux|Linux is starting/i.test(document.querySelector('[data-status]').textContent), null, {timeout: 60_000});
    await page.evaluate(() => window.cFoundryCodeRunner.release());
    await idle();
    say(`stopped in the start: ${await text('[data-status]')}`);
    await build('built at once after that stop');
    assert.equal(await outcome(), 'done');
    assert.match(await page.textContent('[data-output]'), /Hello, C!/);
    // Lesson 1.3 always uses GCC. The lesson says so when TinyCC is chosen, and so does Settings.
    await page.goto(ROOT + 'chapters/first-program/lesson-3/');
    await idle();
    assert.equal(await page.locator('[data-uses-gcc]').count(), 0);
    await choose('compiler', 'tinycc');
    assert.equal(await text('[data-uses-gcc]'), 'This lesson uses GCC, not TinyCC, for its messages.');
    await picture('uses-gcc');
    assert.match(await text('#settings-compiler'), /This lesson always uses GCC/);
    assert.deepEqual(errors, []);
    console.log(`PASS ${engine} ${width}: the copy with Settings`);
  } catch (error) {
    console.error(error);
    process.exitCode = 1;
    console.log('STUCK', JSON.stringify({errors, ...await page?.evaluate(() => ({url: location.href, status: document.querySelector('[data-status]')?.textContent,
      runner: document.querySelector('#code-runner-summary')?.textContent})).catch(String)}));
    if (shots) await page?.screenshot({path: `${shots}/settings-${engine}-${width}-failed.png`}).catch(() => {});
  } finally {
    await browser.close();
  }
})();
