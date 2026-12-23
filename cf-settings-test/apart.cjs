// The copy never reads or writes what C Foundry keeps in this browser: its
// `c-foundry:` names, and the saved Linux. This proves it in two ways, with real
// Linux: every use of storage in the copy, and in its Linux frame, is written
// down, and the saved Linux is replaced by files that would break it.
const assert = require('node:assert/strict');
const {launch, ROOT, RUNTIME, engine} = require('./open.cjs');
const LESSON = ROOT + 'chapters/first-program/lesson-2/', CACHE = 'runtime ' + RUNTIME;

(async () => {
  const browser = await launch();
  try {
    const context = await browser.newContext({viewport: {width: 390, height: 844}});
    const uses = [];
    await context.exposeBinding('noteUse', ({frame}, ...use) => { uses.push([new URL(frame.url()).pathname, ...use]); });
    await context.addInitScript(root => {
      if (!location.href.startsWith(root)) return;
      const note = (...use) => { window.noteUse(...use); };
      const wrap = (owner, kind, names) => {
        for (const name of names) {
          const own = owner?.[name];
          if (own) owner[name] = function (...values) { note(kind, name, String(values[0] ?? '')); return own.apply(this, values); };
        }
      };
      wrap(globalThis.Storage?.prototype, 'storage', ['getItem', 'setItem', 'removeItem', 'clear', 'key']);
      wrap(globalThis.CacheStorage?.prototype, 'caches', ['open', 'match', 'has', 'delete', 'keys']);
      wrap(globalThis.IDBFactory?.prototype, 'indexedDB', ['open', 'deleteDatabase', 'databases']);
      wrap(globalThis.ServiceWorkerContainer?.prototype, 'worker', ['register', 'getRegistration', 'getRegistrations']);
      wrap(globalThis.StorageManager?.prototype, 'storage manager', ['persist', 'getDirectory']);
    }, ROOT);
    // The course has been here: its work, its settings, and a saved Linux. Every file
    // of that Linux is a bad one, so a build that works did not read it.
    const course = await context.newPage();
    await course.goto(RUNTIME + 'frame.html');
    const planted = await course.evaluate(async ([base, name]) => {
      await navigator.serviceWorker.ready;
      const work = {
        'c-foundry:pilot:first-program-2': '{"form":2,"mode":"fix","code":"mine","fix":"mine too","choice":"Yes","marked":true,"opened":true,"done":true}',
        'c-foundry:pilot:first-program-1': '{"done":true}', 'c-foundry:compiler': 'tinycc', 'c-foundry:edits-said': '1',
        'c-foundry:code-runner-intro:2': '1', '/c-foundry/:header-theme': 'dark',
      };
      for (const key in work) localStorage.setItem(key, work[key]);
      const manifest = await (await fetch(base + 'offline-manifest.json')).json();
      const names = new Set(JSON.stringify(manifest).match(/"[\w./+~%-]+\.(?:mjs|js|json|gz|bin|wasm|html|cpio)"/g).map(item => item.slice(1, -1)));
      for (const file of ['runtime.mjs', 'loader.mjs', 'guest.mjs', 'session.mjs', 'libv86.mjs', 'v86.wasm', 'prepared.gz', 'offline-manifest.json']) names.add(file);
      const cache = await caches.open(name);
      for (const file of names) await cache.put(new URL(file, base).href, new Response('a bad saved file', {headers: {'content-type': 'text/javascript'}}));
      return {files: (await cache.keys()).length, worker: navigator.serviceWorker.controller !== null};
    }, [RUNTIME, CACHE]);
    // The plant works: a page of the runtime's own gets the bad file from its worker.
    await course.reload();
    assert.equal(await course.evaluate(async base => (await fetch(base + 'runtime.mjs')).text(), RUNTIME), 'a bad saved file');
    const kept = () => course.evaluate(async name => {
      const cache = await caches.open(name), files = [];
      for (const request of await cache.keys()) files.push([request.url, await (await cache.match(request)).text()]);
      return {names: await caches.keys(), files, local: Object.entries({...localStorage}).filter(([key]) => !key.startsWith('cf-settings-copy:') && !key.includes('/cf-settings/')).sort()};
    }, CACHE);
    const before = await kept();
    assert.equal(before.local.length, 6);

    // The copy, from a first visit to a fix, with each control that saves something.
    const page = await context.newPage(), errors = [], served = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('dialog', dialog => dialog.accept());
    page.on('response', response => { if (response.url().startsWith(RUNTIME)) served.push([response.url(), response.fromServiceWorker()]); });
    const idle = () => page.waitForFunction(() => document.querySelector('[data-build]')?.getAttribute('aria-disabled') === 'false', null, {timeout: 300_000});
    const build = async () => {
      await page.locator('[data-build]').click();
      const back = page.locator('#code-runner-intro-dialog[open] [data-intro-back]');
      if (!uses.some(use => use[2] === 'setItem' && /intro/.test(use[3]))) await back.click();
      await idle();
    };
    const settings = async (selector) => {
      await page.locator('#app-status-open').click();
      if (selector) await page.check(selector);
      // Settings offers no saving here, and says so.
      assert.match(await page.textContent('#offline-status'), /does not save Linux, and it does not use a saved one/);
      assert.equal(await page.locator('#runtime-save, #runtime-status').count(), 0);
      await page.locator('[data-status-close]').click();
    };
    await page.goto(LESSON);
    await idle();
    assert.equal(await page.locator('[data-step=read] .step-title button').getAttribute('aria-expanded'), 'true', 'the work of the course is not shown here');
    assert.equal(await page.isChecked('#settings-compiler input[value=gcc]'), true, 'nor its compiler');
    await page.check('input[value=No]');
    await page.locator('[data-next=run]').click();
    await page.waitForTimeout(900);
    await build();
    assert.equal((await page.textContent('[data-output]')).trimEnd(), 'First\nSecond', await page.textContent('[data-status]'));
    await settings('#settings-compiler input[value=tinycc]');
    await build();
    await page.locator('[data-next=why]').click();
    await page.waitForTimeout(900);
    await page.locator('[data-next=fix]').click();
    await page.waitForTimeout(900);
    await page.fill('[data-code]', (await page.inputValue('[data-code]')).replace('    return 0;\n', ''));
    await build();
    assert.match(await page.textContent('[data-fix-feedback]'), /^Fixed\./);
    await settings('#settings-theme input[value=light]');
    assert.equal(await page.locator('.runtime-offer').count(), 0, 'no offer to save');
    await page.goto(ROOT);
    assert.equal(await page.locator('.home-lessons li.is-done').count(), 1, 'only the work in the copy counts');
    await page.goto(LESSON);
    await idle();
    await page.locator('.lesson-restart button').click();

    assert.ok(uses.length > 20, 'the uses were written down');
    const names = [...new Set(uses.map(([, kind, call, name]) => `${kind} ${call} ${name}`))].sort();
    console.log(names.join('\n'));
    assert.deepEqual(names.filter(name => !/^storage (getItem|setItem|removeItem) (cf-settings-copy:|\/pipeline-sandbox-course\/cf-settings\/:header-theme$)/.test(name)), []);
    assert.ok(served.some(([url]) => url.endsWith('/runtime.mjs')), 'Linux came from its own site');
    assert.deepEqual(served.filter(([, worker]) => worker), [], 'and none of it through the worker that knows the saved copy');
    assert.deepEqual(await kept(), before, 'everything that the course keeps is as it was');
    assert.deepEqual(errors, []);
    console.log(`PASS ${engine}: the copy is apart from the course (${planted.files} bad saved files not read, ${uses.length} uses of storage, all its own)`);
  } catch (error) {
    console.error(error);
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
