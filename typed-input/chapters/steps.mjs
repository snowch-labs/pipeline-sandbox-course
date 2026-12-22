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
const WIDE = '(min-width: 48rem)';

export function mountSteps(lesson, {loadFix, loadExample, save}) {
  const {article, form} = lesson, view = article.ownerDocument.defaultView, doc = article.ownerDocument;
  const root = article.querySelector('[data-steps-root]'), bench = root.querySelector('[data-bench]');
  const rows = [...root.querySelectorAll('details[data-step]')];
  const row = id => rows.find(item => item.dataset.step === id);
  const code = root.querySelector('.lesson-code'), run = root.querySelector('.lesson-run');
  const controls = run.querySelector('.controls'), compiler = run.querySelector('.compiler-choice');
  const asked = new URLSearchParams(view.location.search).get('code');
  const wide = view.matchMedia(WIDE);
  let current = 'read', ran = lesson.kept?.ran ?? '', told = lesson.kept?.told === true, moved = 0, waiting = false, wasBusy = false;
  const stays = () => asked === 'stays' || asked !== 'moves' && wide.matches;

  // A tap that was meant for something that has just gone must do nothing.
  const tooSoon = () => view.performance.now() - moved < 350;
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
    if (pinned) {
      put(bench.querySelector('[data-bench-controls]'), controls);
      put(bench, code);
      put(bench, run);
      put(run, compiler);
    } else {
      const body = row(current);
      put(body.querySelector('[data-slot=code]'), code);
      put(body.querySelector('[data-slot=run]'), run);
      if (controls.parentElement !== run) run.querySelector('.safety-note').after(controls);
      put(controls, compiler);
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
      fix: done ? 'Fixed' : lesson.fix !== null ? 'Not fixed yet' : '',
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

  // Called by the lesson after anything changed.
  function changed() {
    if (waiting && !lesson.session) moved = view.performance.now();
    waiting = Boolean(lesson.session);
    root.classList.toggle('is-waiting', waiting);
    if (lesson.busy && !wasBusy) show('output');
    // The result of a check is about the code.
    if (!lesson.busy && wasBusy && current === 'fix' && !form.fixFeedback.hidden) { show('code'); bench.scrollTop = 0; }
    wasBusy = lesson.busy;
    rightProgram();
    if (lesson.mode === 'example' && lesson.marked && !lesson.session && lesson.lastOutput)
      ran = lesson.lastOutput.trimEnd().split('\n').at(-1).slice(0, 60);
    // A build that failed needs the code beside its messages.
    if (current === 'run' && !lesson.busy && lesson.shown !== undefined && !lesson.compiled) row('run').querySelector('.step-code').open = true;
    render();
  }

  // A pinned place never reaches under a phone's keyboard, and it shows the
  // field while the program waits.
  function follow() {
    root.style.setProperty('--seen', Math.round(view.visualViewport?.height ?? view.innerHeight) + 'px');
    if (waiting && stays()) lesson.input?.reveal();
  }

  // Keep the row that the learner tapped where it is, then move the page only
  // as far as the open step needs to be seen, and never past its title.
  function settle(item, before) {
    const top = () => item.getBoundingClientRect().top;
    const height = view.visualViewport?.height ?? view.innerHeight;
    const pinned = stays() && !wide.matches && view.getComputedStyle(bench).position === 'sticky';
    const edge = (pinned ? bench.getBoundingClientRect().height : 0) + 8;
    const by = distance => { if (Math.abs(distance) > 1) view.scrollBy({top: distance, behavior: 'instant'}); };
    if (stays() && wide.matches) {
      // Beside the steps, the code and the output must not move. The page lines
      // up with them once, and then it stays.
      const place = bench.getBoundingClientRect();
      if (place.top > 9 && place.bottom > height || place.top < 0) by(place.top - 8);
      if (top() < 8) by(top() - 8);
      return;
    }
    by(top() - before);
    const over = item.getBoundingClientRect().bottom - height + 8;
    if (over > 0) by(Math.min(over, top() - edge));
    if (top() < edge) by(top() - edge);
  }

  function open(id, {push = true, focus = true, place = true} = {}) {
    const item = row(id), before = item.getBoundingClientRect().top;
    current = id;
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
    open, changed, render,
    get step() { return current; },
    get ran() { return ran; },
    get told() { return told; },
    reset() { ran = ''; open('read', {focus: false, place: false}); },
    remove() { cleanup.forEach(undo => undo()); },
  };
}
