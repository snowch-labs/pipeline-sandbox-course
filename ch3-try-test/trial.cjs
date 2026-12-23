// Lessons 3.1 and 3.6 of the copy, on real Linux, as a learner on a phone meets them:
// read, run, type, and fix the faulty program. The keyboard is a smaller window.
// Usage: node ch3-try-test/trial.cjs [SCREENSHOT_DIR]
const assert = require('node:assert/strict');
const {launch, ROOT, engine} = require('./open.cjs');
const [shots] = process.argv.slice(2), WAIT = {timeout: 300_000};
const LESSONS = [
  {id: 'decisions-loops-1', choice: 1, lines: ['3'], wrong: ['3'], fix: [/scanf\("%d", minutes\)/, 'scanf("%d", &minutes)']},
  {id: 'decisions-loops-6', choice: 2, lines: ['9', '0', '5'], wrong: ['5'], fix: null},
];

(async () => {
  const browser = await launch(), errors = [];
  let page;
  try {
    const context = await browser.newContext({viewport: {width: 390, height: 844}, hasTouch: true, ...(engine === 'firefox' ? {} : {isMobile: true})});
    page = await context.newPage();
    page.on('pageerror', error => errors.push(error.message));
    page.on('dialog', dialog => dialog.accept());
    await page.addInitScript(() => localStorage.setItem('ch3-try-copy:code-runner-intro:2', '1'));
    const picture = async name => { if (shots) { await page.waitForTimeout(500); await page.screenshot({path: `${shots}/${engine}-${name}.png`}); } };
    const waits = () => page.waitForSelector('.program-input.is-waiting', WAIT);
    const say = async line => { await page.fill('.program-row input', line); await page.tap('.program-enter'); await page.waitForTimeout(700); };
    const ended = () => page.waitForFunction(() => document.querySelector('.program-input').hidden &&
      document.querySelector('[data-build]').getAttribute('aria-disabled') !== 'true', null, WAIT);
    await page.goto(ROOT);
    assert.equal(await page.getAttribute('meta[name=robots]', 'content'), 'noindex');
    for (const lesson of LESSONS) {
      const start = Date.now();
      await page.goto(ROOT + `chapters/decisions-loops/lesson-${lesson.id.at(-1)}/`);
      await page.waitForSelector('.step-title button');
      assert.match(await page.textContent('.copy-note'), /not the course/);
      assert.ok(await page.locator('#source-and-licences a[href*="v0.2.0-rc.3"]').count() > 0, 'the source and licence links are here');
      await page.tap(`[data-choices] label:nth-of-type(${lesson.choice})`);
      await page.tap('[data-next=run]');
      await page.waitForTimeout(900);
      await page.tap('[data-build]');
      for (const line of lesson.lines) {
        await waits();
        await page.setViewportSize({width: 390, height: 500});
        await page.waitForTimeout(400);
        const seen = await page.evaluate(() => {
          const row = document.querySelector('.program-row').getBoundingClientRect();
          return row.top >= 0 && row.bottom <= innerHeight;
        });
        assert.ok(seen, 'the field and Enter are in view with a keyboard open');
        if (line === lesson.lines.at(-1)) await picture(lesson.id + '-typing');
        await say(line);
        await page.setViewportSize({width: 390, height: 844});
      }
      await ended();
      console.log(`${engine} ${lesson.id}: ${Date.now() - start} ms, ${JSON.stringify(await page.textContent('[data-output]'))}`);
      // The faulty program as given: its answer is a hint.
      await page.tap('#step-4 button, button#step-4');
      await page.waitForTimeout(900);
      const code = await page.inputValue('[data-code]');
      const build = async () => {
        await page.tap('[data-build]');
        await page.waitForFunction(() => document.querySelector('[data-build]').getAttribute('aria-disabled') === 'true');
        for (let turn = 0; turn < 6; turn += 1) {
          await page.waitForFunction(() => document.querySelector('.program-input.is-waiting') ||
            document.querySelector('.program-input').hidden && document.querySelector('[data-build]').getAttribute('aria-disabled') === 'false', null, WAIT);
          if (!await page.locator('.program-input.is-waiting').count()) break;
          await say(lesson.wrong[0]);
        }
        await page.waitForFunction(() => !document.querySelector('[data-fix-feedback]').hidden, null, WAIT);
        return (await page.textContent('[data-fix-feedback]')).replace(/\s+/g, ' ').trim();
      };
      const told = await build();
      assert.match(told, /^Not fixed yet\..{40}/, told);
      console.log(`${engine} ${lesson.id}: ${told.slice(0, 200)}`);
      if (lesson.fix) {
        await page.fill('[data-code]', code.replace(...lesson.fix));
        const fixed = await build();
        assert.match(fixed, /^Fixed\./, fixed);
        assert.equal(await page.evaluate(id => JSON.parse(localStorage.getItem('ch3-try-copy:pilot:' + id)).done, lesson.id), true);
      }
      await picture(lesson.id + '-fix');
    }
    // The copy saves only under its own names.
    const names = await page.evaluate(() => Object.keys(localStorage));
    assert.deepEqual(names.filter(name => !name.startsWith('ch3-try-copy:') && !name.includes('/ch3-try/')), []);
    assert.deepEqual(errors, []);
    console.log(`PASS ${engine}: lessons 3.1 and 3.6 of the copy, on real Linux`);
  } catch (error) {
    console.error(error);
    if (page) { console.error(await page.evaluate(() => document.querySelector('[data-status]')?.textContent).catch(() => '')); await page.screenshot({path: (shots || '.') + `/${engine}-failed.png`}).catch(() => {}); }
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
