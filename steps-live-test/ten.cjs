// Every lesson in the copy on real Linux, in one browser, from the guess to the
// fix, on one start of Linux.
// Usage: node steps-live-test/ten.cjs gcc|tinycc 390|820 [SCREENSHOT_DIR]
const assert = require('node:assert/strict');
const {launch, ROOT, engine} = require('./open.cjs');
const {lessons} = require('./from-course/fix-steps.json');
const [compiler = 'gcc', size = '390', shots] = process.argv.slice(2), width = Number(size), wide = width >= 768;
const NAME = 'steps-live-copy:', height = wide ? 1180 : 844, LONG = 300_000;
const PLANNED = 'The build failed, as this lesson planned. Step 3 says why.';

(async () => {
  const browser = await launch();
  const errors = [];
  let page, place = '';
  try {
    const context = await browser.newContext({viewport: {width, height}, hasTouch: true, ...(engine === 'firefox' ? {} : {isMobile: true})});
    await context.addInitScript(([name, value]) => { localStorage.setItem(name + 'compiler', value); localStorage.setItem(name + 'code-runner-intro:2', '1'); }, [NAME, compiler]);
    page = await context.newPage();
    page.on('pageerror', error => errors.push(error.message));
    page.on('dialog', dialog => dialog.accept());
    const text = async selector => (await page.textContent(selector)).replace(/\s+/g, ' ').trim();
    const idle = () => page.waitForFunction(() => document.querySelector('[data-build]')?.getAttribute('aria-disabled') === 'false', null, {timeout: LONG});
    const rest = ms => page.waitForTimeout(ms ?? 900);
    const picture = async name => { if (shots) { await rest(300); await page.screenshot({path: `${shots}/ten-${compiler}-${width}-${place}-${name}.png`}); } };
    const inView = selector => page.locator(selector).evaluate(node => { const box = node.getBoundingClientRect(); return box.height > 0 && box.top >= 0 && box.bottom <= innerHeight; });
    const build = async () => {
      await page.locator('[data-build]').tap();
      await page.waitForFunction(() => document.querySelector('[data-build]').getAttribute('aria-disabled') === 'true', null, {timeout: 3000}).catch(() => {});
      await idle();
      await rest();
    };
    const next = async id => {
      assert.ok(await inView(`[data-next=${id}]`), `${place}: Next to ${id} is in view`);
      await page.locator(`[data-next=${id}]`).tap();
      await rest();
      assert.equal(await page.locator(`[data-step=${id}] .step-title button`).getAttribute('aria-expanded'), 'true');
      assert.ok(await inView(`[data-step=${id}] .step-title`), `${place}: the title of ${id} is in view`);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${place}: no sideways scroll`);
    };
    for (const [index, item] of lessons.entries()) {
      place = item.lesson;
      const [, chapter, number] = /^(.*)-(\d)$/.exec(place), start = Date.now();
      const url = `${ROOT}chapters/${chapter}/lesson-${number}/`;
      if (!index) {
        // A wrong answer from the host is told apart from a fault of the page.
        const answer = await page.goto(url);
        assert.ok(answer?.ok(), `${url} came with status ${answer?.status()} ${answer?.statusText()}`);
        const html = await answer.text();
        assert.ok(html.includes(`data-lesson="${place}"`), `${url} came without the lesson: ${html.slice(0, 200)}`);
      }
      else await page.evaluate(href => { const link = Object.assign(document.createElement('a'), {href}); document.body.append(link); link.click(); link.remove(); }, url);
      await page.waitForURL(url);
      await page.locator(`[data-lesson="${place}"]`).waitFor();
      await idle();
      await rest();
      const gcc = compiler === 'gcc' || await page.locator(`[data-lesson="${place}"]`).getAttribute('data-compiler') === 'gcc';
      // A wrong guess, so that its own explanation shows.
      const right = await page.getAttribute('[data-predict]', 'data-answer');
      let guess = '5';
      if (await page.locator('[data-guess]').count()) await page.fill('[data-guess]', guess);
      else {
        guess = await page.locator('.lesson-choice input').evaluateAll((nodes, right) => nodes.map(node => node.value).find(value => value !== right), right);
        await page.locator('.lesson-choice', {has: page.locator(`input[value="${guess}"]`)}).tap();
      }
      const words = await page.locator(`template[data-feedback="${guess}"]`).evaluate(node => node.content.textContent.replace(/\s+/g, ' ').trim());
      await page.locator('[data-next=run]').scrollIntoViewIfNeeded();
      await next('run');
      assert.ok(await inView('[data-build]'), place + ': Build and run is in view');
      await build();
      const output = await page.textContent('[data-output]');
      if (item.starterBuildFails) {
        assert.ok(output.includes(item.starterBuildFails), output);
        assert.equal(await text('[data-status]'), PLANNED);
      } else {
        assert.equal(output.trimEnd(), item.starter);
        assert.equal(await text('[data-status]'), gcc ? 'Built and ran the current source.' : 'Built with TinyCC and ran the current source.');
      }
      await picture('ran');
      await next('why');
      assert.equal(await text('[data-predict-feedback]'), words);
      await page.locator('[data-next=fix]').scrollIntoViewIfNeeded();
      await next('fix');
      const faulty = await page.inputValue('[data-code]');
      const change = replace => replace.reduce((source, [old, fresh]) => source.replace(old, () => fresh), faulty);
      const attempt = item.attempts[0];
      await page.fill('[data-code]', change(attempt.replace));
      await build();
      assert.match(await text('[data-fix-feedback]'), /^Not fixed yet\. /, attempt.name);
      assert.ok(await inView('[data-fix-feedback]'), place + ': the hint is in view');
      await picture('hint');
      await page.fill('[data-code]', change(item.fixes[0].replace));
      await build();
      assert.match(await text('[data-fix-feedback]'), /^Fixed\. /, item.fixes[0].name);
      assert.ok(await inView('[data-donebar]'), place + ': Lesson done is in view');
      await picture('fixed');
      console.log(`${engine} ${compiler} ${width}: ${place} ${Date.now() - start} ms`);
    }
    assert.equal(await page.evaluate(() => window.cFoundryCodeRunner.boots), 1, 'one Linux for all lessons');
    // A finished lesson, opened again, does not say that its program has a fault.
    await page.reload();
    await idle();
    await rest();
    assert.equal(await page.locator('[data-fix-goal]').isVisible(), false);
    assert.equal(await page.locator('[data-donebar]').isVisible(), true);
    await picture('again');
    await page.goto(ROOT);
    assert.equal(await page.locator('.home-lessons li.is-done').count(), 10);
    assert.deepEqual(errors, []);
    console.log(`PASS ${engine} ${compiler} ${width}: all ten lessons on real Linux`);
  } catch (error) {
    console.error(error);
    process.exitCode = 1;
    console.log('STUCK', JSON.stringify({place, errors, ...await page?.evaluate(() => ({url: location.href, status: document.querySelector('[data-status]')?.textContent,
      runner: document.querySelector('#code-runner-summary')?.textContent})).catch(String)}));
    if (shots) await page?.screenshot({path: `${shots}/ten-${compiler}-${width}-failed.png`}).catch(() => {});
  } finally {
    await browser.close();
  }
})();
