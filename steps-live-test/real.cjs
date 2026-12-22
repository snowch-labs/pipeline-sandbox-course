// Lesson 1.2 in the copy on real Linux, in one browser, as a learner meets it.
// Usage: node steps-live-test/real.cjs gcc|tinycc 390|820 [SCREENSHOT_DIR]
const assert = require('node:assert/strict');
const {launch, ROOT, engine} = require('./open.cjs');
const {attempts, fixes} = require('./from-course/fix-steps.json').lessons.find(item => item.lesson === 'first-program-2');
const [compiler = 'gcc', size = '390', shots] = process.argv.slice(2), width = Number(size), wide = width >= 768;
const NAME = 'steps-live-copy:', KEY = NAME + 'pilot:first-program-2';
const LESSON = ROOT + 'chapters/first-program/lesson-2/', height = wide ? 1180 : 844, LONG = 300_000;

(async () => {
  const browser = await launch();
  const lost = [], errors = [], asked = [];
  let page;
  const say = words => console.log(`${engine} ${compiler} ${width}: ${words}`);
  try {
    const context = await browser.newContext({viewport: {width, height}, hasTouch: true, ...(engine === 'firefox' ? {} : {isMobile: true})});
    page = await context.newPage();
    page.on('pageerror', error => errors.push(error.message));
    page.on('dialog', dialog => { asked.push(dialog.message()); return dialog.accept(); });
    page.on('requestfailed', request => lost.push(request.url() + ' ' + request.failure()?.errorText));
    const text = async selector => (await page.textContent(selector)).replace(/\s+/g, ' ').trim();
    const code = () => page.inputValue('[data-code]');
    const idle = () => page.waitForFunction(() => document.querySelector('[data-build]')?.getAttribute('aria-disabled') === 'false', null, {timeout: LONG});
    const boots = () => page.evaluate(() => window.cFoundryCodeRunner.boots);
    const rest = ms => page.waitForTimeout(ms ?? 900);
    let shot = 0;
    const picture = async name => { if (shots) { await rest(300); await page.screenshot({path: `${shots}/${compiler}-${width}-${++shot}-${name}.png`}); } };
    const build = async name => {
      const start = Date.now();
      await page.locator('[data-build]').click();
      await page.waitForFunction(() => document.querySelector('[data-build]').getAttribute('aria-disabled') === 'true');
      await idle();
      if (name) say(`${name}: ${Date.now() - start} ms`);
    };
    const step = async id => {
      const title = page.locator(`[data-step=${id}] .step-title button`);
      if (await title.getAttribute('aria-expanded') !== 'true') await title.tap();
      await rest();
      assert.equal(await title.getAttribute('aria-expanded'), 'true');
      const more = page.locator(`[data-step=${id}] .step-more:has(.lesson-code):not([open]) > summary`);
      if (await more.isVisible()) { await more.tap(); await rest(200); }
    };
    const next = async id => { await page.locator(`[data-next=${id}]`).tap(); await rest(); };
    const result = id => text(`[data-step=${id}] .step-result`);
    const straight = async () => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no sideways scroll');

    await page.goto(LESSON);
    await idle();
    assert.match(await page.title(), /^Copy: 1\.2 /);
    assert.equal(await page.locator('.copy-note').isVisible(), true);
    await picture('guess');
    // As the owner did on a phone: What happened first. It leads to the run.
    await step('why');
    assert.equal(await text('[data-step=why] .step-need'), 'Run the program first. Then the answer is here.Go to step 2: Run it');
    await picture('early');
    await page.locator('[data-step=why] .step-need button').tap();
    await rest();
    assert.equal(await page.locator('[data-step=run] .step-title button').getAttribute('aria-expanded'), 'true');
    assert.ok(await page.locator('[data-build]').evaluate(node => { const box = node.getBoundingClientRect(); return box.top >= 0 && box.bottom <= innerHeight; }), 'Build and run is in view');
    await picture('early-run');
    await step('read');
    await page.locator('.lesson-choice').first().tap();
    await next('run');
    if (compiler === 'tinycc') {
      await page.locator('#app-status-open').tap();
      await page.locator('#settings-compiler input[value=tinycc]').check();
      await page.locator('[data-status-close]').tap();
    }
    // The first build of a first visit shows the introduction, with the source links.
    const start = Date.now();
    await page.locator('[data-build]').tap();
    await page.locator('#code-runner-intro-dialog[open]').waitFor();
    assert.ok(await page.locator('#code-runner-intro-dialog a[href*="complete-corresponding-source"]').count());
    await picture('first-start');
    await page.locator('#code-runner-intro-dialog [data-intro-back]').tap();
    // Start again during the first start: nothing is lost, and the reason is beside the button.
    if (!await page.evaluate(() => document.querySelector('[data-build]').getAttribute('aria-disabled') === 'false')) {
      await page.locator('.lesson-restart button').tap({force: true});
      assert.match(await text('[data-wait]'), /^Wait for the build to finish, then start again\./);
    }
    // Step 4 during the start: it does not call the example faulty.
    if (await page.locator('[data-build]').getAttribute('aria-disabled') === 'true') {
      const given = await code();
      await step('fix');
      if (await page.locator('.step-wait').count()) {
        assert.equal(await text('.step-wait'), 'The program to fix comes when this build ends.');
        assert.equal(await page.locator('[data-fix-goal]').isVisible(), false);
        say('step 4 during the start says that its program comes later');
        await picture('early-fix');
      }
      await idle();
      assert.notEqual(await code(), given);
      await step('run');
      assert.equal(await code(), given);
    }
    await idle();
    say(`first build with the start of Linux: ${Date.now() - start} ms, ${await text('[data-status]')}`);
    assert.equal(await page.textContent('[data-output]').then(out => out.trimEnd()), 'First\nSecond');
    assert.match(await text('[data-status]'), compiler === 'tinycc' ? /^(Built with TinyCC and ran the current source\.)?$/ : /^(Built and ran the current source\.)?$/);
    assert.equal(await result('run'), 'It ended with: Second');
    await straight();
    await picture('ran');
    await next('why');
    assert.match(await text('[data-predict-feedback]'), /^You chose Yes, but there is no third line\./);
    await picture('what-happened');
    await next('fix');
    const faulty = await code();
    await picture('fix');
    // The room that a phone's keyboard leaves, while the learner is in the editor, and back.
    await page.locator('[data-code]').tap();
    await rest();
    const from = await page.evaluate(() => scrollY);
    await page.setViewportSize({width, height: Math.round(height * .55)});
    await rest();
    await picture('keyboard');
    await page.setViewportSize({width, height});
    await rest();
    const jump = await page.evaluate(() => scrollY) - from;
    say(`the page moved ${Math.round(jump)} px after the keyboard closed`);
    assert.ok(Math.abs(jump) <= 8, 'no jump when the keyboard closes');
    // Every wrong attempt gets its hint, and every fix passes.
    const change = replace => replace.reduce((source, [old, fresh]) => {
      assert.equal(source.split(old).length, 2);
      return source.replace(old, fresh);
    }, faulty);
    for (const item of [{name: 'as given', replace: [], hint: 'Output should be Ready, then Set, then Go.'}, ...attempts]) {
      await page.fill('[data-code]', change(item.replace));
      await build(`attempt, ${item.name}`);
      const words = await text('[data-fix-feedback]');
      assert.ok(words.startsWith('Not fixed yet. ' + item.hint), `${item.name}: ${words}`);
      assert.equal(await page.locator('[data-donebar]').isVisible(), false);
      await straight();
    }
    await picture('hint');
    for (const item of fixes) {
      await page.fill('[data-code]', change(item.replace));
      await build(`fix, ${item.name}`);
      assert.match(await text('[data-fix-feedback]'), /^Fixed\. /, item.name);
      assert.equal(await page.locator('[data-donebar]').isVisible(), true);
    }
    await picture('fixed');
    const fixed = await code(), running = await boots();
    // The next lesson uses the same Linux. Back comes to the same step.
    await page.locator('.lesson-pager a[rel=next]').tap();
    await page.waitForURL(ROOT + 'chapters/first-program/lesson-3/');
    await idle();
    await step('run');
    await build('lesson 1.3');
    assert.match(await page.textContent('[data-output]'), /Count: 3\nProgress: 100%/);
    assert.equal(await boots(), running, 'one Linux for the course');
    // Back goes to the lesson's first step, and then to the lesson before.
    await page.goBack();
    await rest();
    assert.equal(await page.locator('[data-step=read] .step-title button').getAttribute('aria-expanded'), 'true');
    await page.goBack();
    await page.waitForURL(url => url.pathname.endsWith('/lesson-2/'));
    await idle();
    await rest();
    assert.equal(await code(), fixed);
    assert.match(await result('fix'), /^Fixed$/);
    // A build that fails, and a program that never ends, stopped by the learner.
    await step('run');
    const example = await code();
    await page.fill('[data-code]', example.replace('printf("First\\n");', 'printf("First\\n")'));
    await build('a build that fails');
    assert.match(await page.textContent('[data-output]'), compiler === 'gcc' ? /error: expected ';' before/ : /main\.c:\d+: error/);
    await page.fill('[data-code]', example.replace('    return 0;', '    for (;;) {\n    }'));
    await page.locator('[data-build]').tap();
    await page.waitForFunction(() => /^Running/.test(document.querySelector('[data-status]').textContent), null, {timeout: LONG});
    await page.locator('#code-runner-open').tap();
    await page.locator('[data-runner-stop]').tap();
    await idle();
    assert.match(await text('[data-status]'), /stopped/);
    await page.keyboard.press('Escape');
    await page.locator('[data-reset]').tap();
    assert.equal(await code(), example);
    await build('after the stop, with a new start of Linux');
    assert.equal((await page.textContent('[data-output]')).trimEnd(), 'First\nSecond');
    // A reload keeps the step and the work.
    await page.reload();
    await idle();
    await rest();
    assert.equal(await page.locator('[data-step=run] .step-title button').getAttribute('aria-expanded'), 'true');
    await step('fix');
    assert.equal(await code(), fixed);
    await page.locator('.lesson-place a').tap();
    await page.locator('.pilot-contents').waitFor();
    assert.equal(await page.locator('.pilot-contents [data-done="first-program-2"]').isVisible(), true);
    await page.goBack();
    await page.waitForURL(url => url.pathname.endsWith('/lesson-2/'));
    await idle();
    asked.length = 0;
    await page.locator('.lesson-restart button').tap();
    assert.equal(asked.length, 1);
    assert.match(await page.evaluate(key => localStorage.getItem(key), KEY), /^\{"started":"[^"]+"\}$/);
    assert.equal(await code(), example);
    assert.deepEqual(errors, []);
    console.log(`PASS ${engine} ${compiler} ${width}: lesson 1.2 on real Linux`);
  } catch (error) {
    console.error(error);
    process.exitCode = 1;
    console.log('STUCK', JSON.stringify({lost, errors, asked, ...await page?.evaluate(() => ({url: location.href, status: document.querySelector('[data-status]')?.textContent,
      runner: document.querySelector('#code-runner-summary')?.textContent, dialogs: [...document.querySelectorAll('dialog[open]')].map(node => node.innerText.slice(0, 200))})).catch(String)}));
    if (shots) await page?.screenshot({path: `${shots}/${compiler}-${width}-failed.png`}).catch(() => {});
  } finally {
    await browser.close();
  }
})();
