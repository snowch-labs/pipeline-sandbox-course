// A lesson as a short list of steps, over the same lesson form (pilot.mjs).
// One step is open. The learner's own tap on Next closes it to a row with its
// result and opens the next one. Nothing closes or opens by itself, nothing is
// locked, and a tap on any row opens that step.
//
// What a step needs is in the step. There is one editor and one output, and
// they are where the open step needs them:
//   moves  the editor and the output go into the open step
//   stays  they stay in one place, pinned, and the steps change beside or below
// ?code=moves or ?code=stays chooses. Without it, a wide screen has room for
// both side by side and uses "stays", and a phone uses "moves".
import { mountSlowOffer } from './slow-offer.mjs';

const WIDE = '(min-width: 48rem)';

export function mountSteps(lesson, {loadFix, loadExample, save}) {
  const {article, form} = lesson, view = article.ownerDocument.defaultView, doc = article.ownerDocument;
  const root = article.querySelector('[data-steps-root]'), bench = root.querySelector('[data-bench]');
  const rows = [...root.querySelectorAll('details[data-step]')];
  const row = id => rows.find(item => item.dataset.step === id);
  const code = root.querySelector('.lesson-code'), run = root.querySelector('.lesson-run');
  const controls = run.querySelector('.controls'), output = run.querySelector('[data-output]');
  const asked = new URLSearchParams(view.location.search).get('code');
  const wide = view.matchMedia(WIDE);
  let current = 'read', ran = lesson.kept?.ran ?? '', told = lesson.kept?.told === true, moved = 0, waiting = false, wasBusy = false;
  const stays = () => asked === 'stays' || asked !== 'moves' && wide.matches;

  // A tap that was meant for something that has just gone must do nothing.
  let gliding = false, rest = 0;
  const tooSoon = () => gliding || view.performance.now() - moved < 350;
  const put = (place, node) => {
    if (!place || node.parentElement === place) return;
    if (place.moveBefore && node.isConnected && place.isConnected) place.moveBefore(node, null);
    else place.append(node);
  };
  function show(part) {
    bench.dataset.show = part;
    for (const tab of bench.querySelectorAll('[data-show-part]')) tab.setAttribute('aria-pressed', String(tab.dataset.showPart === part));
  }
  function arrange() {
    const pinned = stays();
    root.classList.toggle('is-pinned', pinned);
    // Under each other: the code, the button, the output. A pinned place on a
    // phone shows the code or the output, so there the button is above both.
    if (pinned && !wide.matches) put(bench.querySelector('[data-bench-controls]'), controls);
    else if (controls.parentElement !== run) run.prepend(controls);
    if (pinned) {
      put(bench, code);
      put(bench, run);
    } else {
      const body = row(current);
      put(body.querySelector('[data-slot=code]'), code);
      put(body.querySelector('[data-slot=run]'), run);
    }
  }

  // The steps before the fix are about the example, and the fix has its own
  // program. Linux may be busy with a build: then the change waits for it.
  function rightProgram() {
    if (lesson.busy) return;
    if (current === 'fix' && lesson.mode !== 'fix') loadFix();
    else if (current !== 'fix' && lesson.mode === 'fix') loadExample();
  }

  function render() {
    const {marked, choice, done} = lesson;
    // The answer shows in the closed row only after the learner has read it there.
    told = marked && (told || current === 'why');
    const right = !choice || form.box.dataset.answer === choice;
    const seen = {read: Boolean(choice) || marked, run: marked, why: told && current !== 'why', fix: done};
    const result = {
      read: choice ? 'Your guess: ' + choice : marked ? 'No guess' : '',
      run: ran && 'It ended with: ' + ran,
      why: told ? (choice ? (right ? 'Your guess was right' : 'The answer was ' + form.box.dataset.answer) : 'Answer: ' + form.answerText) : '',
      fix: done ? 'Fixed' : lesson.fix !== null && lesson.fix !== form.fix.faulty ? 'Not fixed yet' : '',
    };
    for (const item of rows) {
      const id = item.dataset.step;
      item.classList.toggle('is-done', seen[id]);
      item.querySelector('[data-step-done]').textContent = seen[id] ? ', done' : '';
      item.querySelector('[data-step-result]').textContent = result[id] || '';
    }
    root.querySelector('[data-step-empty]').hidden = marked;
    const first = root.querySelector('[data-next=run]'), second = root.querySelector('[data-next=why]');
    first.textContent = choice || marked ? 'Next: run it' : 'Skip the guess, and run it';
    second.classList.toggle('pilot-primary', marked && !lesson.session);
  }

  // The offer comes when the program has ended, never while the learner types.
  const offer = mountSlowOffer(output);
  doc.querySelector('[data-show-offer]')?.addEventListener('click', () => {
    open('run');
    offer.show();
    run.querySelector('.slow-offer').scrollIntoView({block: 'nearest'});
  });

  // Called by the lesson after anything changed.
  function changed() {
    if (waiting && !lesson.session) moved = view.performance.now();
    waiting = Boolean(lesson.session);
    root.classList.toggle('is-waiting', waiting);
    if (lesson.busy && !wasBusy) show('output');
    // The result of a check is about the code.
    if (!lesson.busy && wasBusy && current === 'fix' && !form.fixFeedback.hidden) { show('code'); bench.scrollTop = 0; result(); }
    wasBusy = lesson.busy;
    rightProgram();
    if (!lesson.busy && !lesson.session && offer.quiet()) moved = view.performance.now();
    if (lesson.mode === 'example' && lesson.marked && !lesson.session && lesson.lastOutput)
      ran = lesson.lastOutput.trimEnd().split('\n').at(-1).slice(0, 60);
    // A build that failed needs the code beside its messages.
    if (current === 'run' && !lesson.busy && lesson.shown !== undefined && !lesson.compiled) row('run').querySelector('.step-code').open = true;
    render();
  }

  // A pinned place never reaches under a phone's keyboard, and it shows the
  // field while the program waits.
  // The page stays as tall as the tallest window at this width. If it shrank
  // with the window, WebKit would cut the scroll position to the short page
  // when the window grows again, and the page would jump.
  let tall = 0, broad = 0;
  function follow() {
    tall = Math.max(view.innerWidth === broad ? tall : 0, view.innerHeight);
    broad = view.innerWidth;
    root.style.setProperty('--tall', tall + 'px');
    root.style.setProperty('--seen', Math.round(view.visualViewport?.height ?? view.innerHeight) + 'px');
    if (waiting && stays()) lesson.input?.reveal();
  }

  // The part of a step to see first: what to do, with the start of what comes
  // of it. The learner's own swipe brings the rest.
  function look(item) {
    const all = item.getBoundingClientRect();
    const inside = node => node && item.contains(node) && node.offsetParent ? node.getBoundingClientRect() : null;
    const box = {run: inside(output), why: inside(lesson.code), fix: inside(controls) ?? inside(lesson.code), read: inside(form.choices)}[current];
    return Math.min(all.bottom, box ? (current === 'run' ? box.top + 90 : box.bottom) : all.bottom);
  }

  // Keep the row that the learner tapped where it is. Then move the page only
  // as far as that first look needs, and never past the title. The page glides,
  // so that the eye can follow the title, unless the device asks for less motion.
  function settle(item, before) {
    const top = () => item.getBoundingClientRect().top;
    const height = view.visualViewport?.height ?? view.innerHeight;
    const pinned = stays() && !wide.matches && view.getComputedStyle(bench).position === 'sticky';
    const edge = (pinned ? bench.getBoundingClientRect().height : 0) + 8;
    if (stays() && wide.matches) {
      // Beside the steps, the code and the output must not move. The page lines
      // up with them once, and then it stays.
      const place = bench.getBoundingClientRect();
      const by = place.top > 9 && place.bottom > height || place.top < 0 ? place.top - 8 : 0;
      return glide(top() - by < 8 ? top() - 8 : by);
    }
    const kept = top() - before;
    if (Math.abs(kept) > 1) view.scrollBy({top: kept, behavior: 'instant'});
    const over = look(item) - height + 8;
    const by = over > 0 ? Math.min(over, top() - edge) : 0;
    glide(top() - by < edge ? top() - edge : by);
  }
  // A check has ended: its hint is about the code, so show both, and the hint first.
  function result() {
    if (stays() || !form.fixFeedback.classList.contains('is-wrong')) return;
    const height = view.visualViewport?.height ?? view.innerHeight, box = form.fixFeedback.getBoundingClientRect();
    const over = lesson.code.getBoundingClientRect().bottom - height + 8;
    if (over > 0) glide(Math.min(over, box.top - 8));
  }
  function glide(by) {
    if (Math.abs(by) <= 1) return;
    const calm = view.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!calm) {
      gliding = true;
      view.clearTimeout(rest);
      rest = view.setTimeout(arrived, 900);
    }
    view.scrollBy({top: by, behavior: calm ? 'instant' : 'smooth'});
  }
  function arrived() {
    if (!gliding) return;
    gliding = false;
    moved = view.performance.now();
  }

  function open(id, {push = true, focus = true, place = true} = {}) {
    const item = row(id), before = item.getBoundingClientRect().top;
    current = root.dataset.current = id;
    // Said once, where the learner was typing.
    if (!lesson.storage.classList.contains('is-problem')) lesson.storage.textContent = '';
    for (const other of rows) {
      other.open = other === item;
      const summary = other.querySelector('summary');
      if (other === item) summary.setAttribute('aria-current', 'step');
      else summary.removeAttribute('aria-current');
    }
    arrange();
    show(id === 'run' ? 'output' : 'code');
    bench.scrollTop = 0;
    rightProgram();
    render();
    if (push && view.location.hash !== '#' + item.id) view.history.pushState({step: id}, '', '#' + item.id);
    // The button that was tapped is gone. The title of the open step is the
    // next thing to read, for a keyboard and for a screen reader.
    if (focus) item.querySelector('summary').focus({preventScroll: true});
    if (place) settle(item, before);
    moved = view.performance.now();
    save();
  }

  bench.addEventListener('click', event => {
    const tab = event.target.closest('[data-show-part]');
    if (tab) show(tab.dataset.showPart);
  });
  root.addEventListener('click', event => {
    const next = event.target.closest('[data-next]');
    if (next && !tooSoon()) open(next.dataset.next);
    const summary = event.target.closest('details[data-step] > summary');
    if (!summary) return;
    event.preventDefault();
    if (tooSoon()) return;
    const item = summary.parentElement;
    // A tap on the open step closes it. The browser may have opened another
    // one to show a word that the learner searched for: a tap makes it the step.
    if (item.open && item.dataset.step === current) item.open = false;
    else open(item.dataset.step);
  });

  const cleanup = [];
  const listen = (target, type, handler) => { target.addEventListener(type, handler); cleanup.push(() => target.removeEventListener(type, handler)); };
  const named = () => rows.find(item => '#' + item.id === view.location.hash)?.dataset.step;
  // Back and forward. The browser moves the page and drops the focus after this
  // event, so the step opens after that.
  listen(view, 'popstate', () => view.setTimeout(() => {
    const id = named() ?? (view.location.hash ? null : 'read');
    if (id && id !== current) open(id, {push: false});
  }, 50));
  listen(view, 'scrollend', arrived);
  listen(wide, 'change', arrange);
  if (view.visualViewport) listen(view.visualViewport, 'resize', follow);
  let closed = [];
  listen(view, 'beforeprint', () => { closed = rows.filter(item => !item.open); for (const item of closed) item.open = true; });
  listen(view, 'afterprint', () => { for (const item of closed.splice(0)) item.open = false; });

  // The result of a check goes above the code: the hint is about the code.
  root.querySelector('[data-result]').append(form.fixFeedback, form.donebar);
  // A hint may speak of the example, and the editor holds the faulty program.
  root.querySelector('[data-example]').textContent = lesson.code.defaultValue.trimEnd();
  root.classList.add('is-ready');
  follow();
  open(named() ?? (row(lesson.kept?.step) ? lesson.kept.step : 'read'), {push: false, focus: false, place: false});
  if (named()) row(current).scrollIntoView({block: 'nearest'});
  // Nothing has gone from under a finger yet.
  moved = -Infinity;
  return {
    open, changed, render, built: offer.built,
    get step() { return current; },
    get ran() { return ran; },
    get told() { return told; },
    reset() { ran = ''; offer.remove(); open('read', {focus: false, place: false}); },
    remove() { cleanup.forEach(undo => undo()); },
  };
}
