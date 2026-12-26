const {chromium, firefox, webkit} = require('playwright'), assert = require('node:assert/strict'), fs = require('fs');
const ROOT = process.env.ROOT || 'https://snowch-labs.github.io/pipeline-sandbox-course/write-try/', SHOTS = process.env.SHOTS, WAIT = {timeout: 300_000}, A = fs.readFileSync(process.env.ANSWER || __dirname + '/answer.c', 'utf8');
(async () => {
  const name = process.env.BROWSER || 'chromium', browser = await {chromium, firefox, webkit}[name].launch({executablePath: process.env.CHROMIUM});
  try {
    const page = await browser.newPage({viewport: {width: +process.env.W || 390, height: 844}}), errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.goto(ROOT + 'chapters/functions/');
    assert.equal(await page.innerText('[data-optional] [data-state]'), 'Optional');
    await page.click('[data-optional] a'); await page.waitForSelector('h1:has-text("Write it yourself")'); await page.waitForTimeout(600);
    if (SHOTS) for (const w of [320, 390, 820, 1280]) { await page.setViewportSize({width: w, height: 900}); await page.waitForTimeout(200); assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'wide ' + w); await page.screenshot({path: `${SHOTS}/w${w}.png`, fullPage: true}); }
    await page.setViewportSize({width: +process.env.W || 390, height: 844});
    const run = async (source, lines) => {
      await page.fill('[data-code]', source); await page.click('[data-build]');
      const back = page.locator('[data-intro-back]');
      for (const line of lines) {
        await page.waitForFunction(() => document.querySelector('.program-input.is-waiting') || document.querySelector('[data-intro-back]')?.checkVisibility(), null, WAIT);
        if (await back.isVisible()) await back.click();
        await page.waitForSelector('.program-input.is-waiting', WAIT);
        await page.evaluate(() => { window.before = document.querySelector('[data-status]').firstChild; });
        await page.fill('.program-row input', line); await page.click('.program-enter');
        await page.waitForFunction(() => { const {firstChild} = document.querySelector('[data-status]'); return document.querySelector('.program-input').hidden || firstChild && firstChild !== window.before && firstChild.textContent !== 'The program is running.'; }, null, WAIT);
      }
      await page.waitForFunction(() => { const b = document.querySelector('[data-intro-back]'); if (b?.checkVisibility() && !document.querySelector('[data-build]').disabled) b.click(); return !document.querySelector('[data-task-feedback]').hidden || !document.querySelector('[data-hint]').hidden; }, null, WAIT);
      await page.waitForTimeout(300);
      return page.evaluate(() => ['[data-status]', '[data-hint]', '[data-task-feedback]'].map(s => document.querySelector(s)).filter(n => n.checkVisibility()).map(n => n.innerText).join(' || '));
    };
    const say = (what, words) => console.log(name, what, '=>', words.replace(/\s+/g, ' ').slice(0, 330));
    const shown = () => page.locator('[data-answer-box]').isVisible();
    if (process.env.FULL) {
      say('no main', await run('#include <stdio.h>\n', []));
      say('asks only', await run(A.replace(/ {4}bar\(one[^]*most\);\n/, ''), ['3', '5', '2']));
      assert.equal(await shown(), false);
      say('bars only', await run(A.replace(/ {4}int most[^]*most\);\n/, ''), ['3', '5', '2']));
      assert.equal(await shown(), true, 'the answer after three tries');
      say('one too many', await run(A.replace('i < km', 'i <= km'), ['3', '5', '2']));
      say('no line break', await run(A.replace('    }\n    printf("\\n");', '    }'), ['3', '5', '2']));
      say('break in loop', await run(A.replace('"*"', '"*\\n"').replace('    }\n    printf("\\n");', '    }'), ['3', '5', '2']));
      say('two of three', await run(A.replace('    most = larger(most, three);\n', ''), ['3', '5', '2']));
      if (SHOTS) await page.screenshot({path: `${SHOTS}/wrong.png`, fullPage: true});
    }
    const good = await run(A, ['3', '5', '2']); say('answer', good); assert.match(good, /Task done\.|done/i);
    if (SHOTS) await page.screenshot({path: `${SHOTS}/done.png`, fullPage: true});
    await page.goto(ROOT + 'chapters/functions/'); await page.waitForTimeout(500);
    assert.equal(await page.innerText('[data-optional] [data-state]'), 'Done');
    assert.equal(await page.locator('.is-next').count(), 1, 'the first lesson is next');
    if (SHOTS) await page.screenshot({path: `${SHOTS}/chapter.png`, fullPage: true});
    await page.goto(ROOT + 'chapters/functions/task/'); assert.match(await page.innerText('[data-extra]'), /Want more practice/);
    assert.deepEqual(errors, []); console.log(name, 'PASS');
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exit(1); });
