// SPDX-License-Identifier: MIT
// A lesson as four steps, over the same lesson form (lesson.mjs). The items of
// <ol class="steps"> hold the parts of the form in reading order, all of them open,
// so the page is whole without scripts, without a runtime and on paper.
//
// This is C Foundry's site/chapters/steps.mjs at 4bf84b2, to become one shared file.
// What keeps the page still is as in the same file at 4e4be9a.
// Changed here: the names and words, and what a program that runs one instruction at
// a time needs. Each such place says "Step:". Keep the rest as it is there.
//
// Here each title becomes a button and one step is open. The learner's own tap
// closes it to a row with its result and opens the next. Nothing opens or closes
// by itself, nothing is locked, and a tap on any row opens that step.
//
// A learner may be early in any step. One rule holds for all of them: the text
// names only what is in view, and the one main button does what is needed next.
// tests/browser.cjs goes through the states.
//
// There is one editor and one Output. On a phone they go into the step that
// needs them. From 48rem they stay on the left, and the steps change beside them.

import {mountLessonStart} from './shell/lesson-start.mjs';

const WIDE = '(min-width: 48rem)';
export const STEPS = ['read', 'run', 'why', 'fix'];
const ONWARD = {run: 'Next: run the program', why: 'Next: what happened', fix: 'Next: fix a program'};
// A tap meant for something that has just gone must do nothing.
const REST_MS = 350;

// Where a saved lesson continues. A record from before the steps names none.
// With the faulty program in its editor, the learner was fixing it. A marked
// guess was read there, so it goes on at what happened.
export function placeOf(draft) {
  const ran = typeof draft?.ran === 'string' ? draft.ran : '';
  if (STEPS.includes(draft?.step)) return {step: draft.step, ran, told: draft.told === true};
  const marked = draft?.answered === true;
  return {step: draft?.mode === 'fix' ? 'fix' : marked ? 'why' : 'read', told: marked, ran};
}

function make(tag, className = '', text = '') {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

// Only new words are written. A tap on a button takes the focus from what the
// learner typed, which can draw the steps again in the middle of the tap. WebKit
// drops a tap whose words were replaced meanwhile.
function write(node, words) {
  if (node.textContent !== words) node.textContent = words;
}

// Not in a closed step or a closed list. An empty line has no size, but it counts.
const visible = node => node.checkVisibility?.() ?? !node.closest('[hidden], details:not([open])');

// bring(mode) puts the example or the faulty program in the editor. moved()
// saves the learner's place, and never over newer work from another tab.
export function mountSteps(lesson, {bring, moved}) {
  const {article, form} = lesson, root = article.querySelector('.lesson-form');
  const list = root.querySelector('.steps'), run = root.querySelector('.lesson-run'), code = root.querySelector('.lesson-code');
  const bench = make('div', 'steps-bench');
  list.before(bench);
  const rows = STEPS.map((id, index) => {
    const item = list.querySelector(`[data-step=${id}]`), heading = item.querySelector('.step-title'), body = item.querySelector('.step-body');
    const button = make('button'), name = make('span', 'step-name', heading.textContent);
    const [result, done] = [make('span', 'step-result'), make('span', 'visually-hidden')];
    button.type = 'button';
    // The step's address leads to its button, which takes the focus.
    button.id = heading.id;
    heading.removeAttribute('id');
    body.id = button.id + '-body';
    button.setAttribute('aria-controls', body.id);
    name.append(done);
    button.append(make('span', 'visually-hidden', `Step ${index + 1} of ${STEPS.length}: `), name, result);
    heading.replaceChildren(button);
    return {id, item, body, button, result, done};
  });
  const row = id => rows.find(item => item.id === id);
  const next = id => {
    const line = make('p', 'step-next'), button = make('button', 'primary', ONWARD[id]);
    button.type = 'button';
    button.dataset.next = id;
    line.append(button);
    return line;
  };
  const slot = () => make('div', 'step-slot');
  const fold = name => {
    const box = make('details', 'step-more');
    box.append(make('summary', '', name));
    return box;
  };

  // The parts that only the steps need. Slots are the places for the code and
  // for Build and run with Output, in each step.
  const slots = {read: {code: slot()}, run: {run: slot(), code: slot()}, why: {code: slot(), ...lesson.stepIn && {run: slot()}}, fix: {code: slot(), run: slot()}};
  code.before(slots.read.code);
  // The page may get the runtime ready before the learner is at Run, so on a phone the link that
  // stands beside Run is here too, beside the button that leads there.
  const sources = Object.assign(make('a', 'source-link', 'Source and licences'), {href: '#source-and-licences'});
  const start = next('run');
  start.append(' ', sources);
  row('read').body.append(start);
  run.before(slots.run.run);
  const listing = fold('Show program.s');
  listing.append(slots.run.code);
  // What a step needs before it can go on: a line, and the button that does it.
  const need = act => {
    const box = make('div', 'step-need'), button = make('button');
    button.type = 'button';
    button.addEventListener('click', act);
    box.append(make('p'), button);
    return box;
  };
  const again = need(() => {
    const step = row('run'), before = step.button.getBoundingClientRect().top;
    root.style.minHeight = root.offsetHeight + 'px';
    lesson.reset.click();
    if (edited()) reserve();
    else settle(step, before);
  });
  again.lastChild.textContent = 'Reset example';
  const onward = next('why');
  if (lesson.stepIn) onward.firstChild.textContent = 'Next: see how it happened';
  // The result of the guess stands below Output, as soon as the program has run.
  const verdictLine = form.feedback.nextElementSibling;
  row('run').body.append(again, form.feedback, verdictLine, onward, listing);
  // Step: the learner follows the line that runs next, so the code starts open.
  listing.open = lesson.follow;
  const why = row('why').body, trial = why.querySelector('.lesson-try');
  const first = need(() => { if (!tooSoon()) open('run'); });
  first.lastChild.className = 'primary';
  why.prepend(first);
  // Step: where the learner follows the program here, its lines, the buttons and the registers stand together.
  const following = why.querySelector('[data-follow]');
  form.explain.before(...following ? [following] : [], ...slots.why.run ? [slots.why.run] : [], slots.why.code);
  const last = next('fix');
  form.explain.after(last);
  // Trying a change needs the code and Build and run, so they come along.
  const trying = {code: slot(), run: slot()};
  if (trial) {
    trial.open = false;
    trial.append(trying.code, trying.run);
  }
  const example = fold('Show the example again');
  const source = make('pre', 'plain', lesson.code.defaultValue.trimEnd());
  // On paper the question keeps its program, also while the editor holds the other one.
  const paper = source.cloneNode(true);
  paper.classList.add('step-paper');
  slots.read.code.after(paper);
  source.tabIndex = 0;
  source.setAttribute('aria-label', 'The example');
  example.append(source);
  // Below the program, Run and Output: the result comes last, where the learner looks after a run.
  const how = form.section.querySelector('.step-how'), end = make('div');
  end.append(form.fixFeedback, form.helped, form.redo.parentNode, form.donebar);
  row('fix').body.append(example, slots.fix.code, slots.fix.run, end);
  const notice = make('p', 'small step-notice'), wait = make('p', 'small step-wait');
  // The fix that passed. While it is in the editor, the next lesson is the main button.
  let passed = null;
  // Whether the learner has gone through the program in step 3.
  let followed = false;
  // The program of the step, and whether a build of the other one still holds the editor.
  const program = () => current === 'fix' ? 'fix' : 'example';
  const waiting = () => lesson.busy && lesson.mode !== program();
  const edited = () => (lesson.mode === 'fix' ? lesson.example : lesson.code.value) !== lesson.code.defaultValue;

  // The text above the steps is about the example, and the fix has a program of its own.
  const opening = mountLessonStart(root.parentElement.querySelector(':scope > .intro'));
  const wide = matchMedia(WIDE), path = location.pathname;
  let current = 'read', ran = '', told = false, wasBusy = false, left = false;
  let quiet = -Infinity, gliding = false, rest = 0, drawn = false;
  const tooSoon = () => gliding || performance.now() - quiet < REST_MS;
  const height = () => visualViewport?.height ?? innerHeight;

  // moveBefore keeps the focus, where the browser has it, as when a tablet is
  // turned while the learner types. It is used only then: Chrome left a part that
  // it had moved into a closed step without a layout when that step opened.
  function put(place, node) {
    if (node.parentElement === place) return;
    if (place.moveBefore && node.contains(document.activeElement)) place.moveBefore(node, null);
    else place.append(node);
  }
  function arrange() {
    root.classList.toggle('is-wide', wide.matches);
    sources.hidden = wide.matches;
    const answered = current !== 'why' || lesson.marked;
    const here = wide.matches ? {code: bench, run: bench} : !answered ? slots.read : current === 'why' && trial?.open ? trying : slots[current];
    put(here.code, code);
    // Where the open step has no use for it, Build and run waits in its own.
    put(here.run ?? slots.run.run, run);
  }

  // Once the program has run, the choices say which one is the answer and which one
  // was the guess. They take no other guess then: Try again does.
  function markChoices() {
    for (const label of form.choices?.querySelectorAll('.lesson-choice') ?? []) {
      const input = label.querySelector('input'), guessed = lesson.marked && input.value === lesson.choice, answer = lesson.marked && input.value === form.answer;
      input.disabled = lesson.marked;
      label.classList.toggle('is-answer', answer);
      label.classList.toggle('is-guess', guessed && !answer);
      let mark = label.querySelector('.lesson-verdict');
      if (!answer && !guessed) { mark?.remove(); continue; }
      if (!mark) label.append(mark = make('span', 'lesson-verdict'));
      write(mark, answer ? guessed ? 'Your guess was right' : 'The answer' : 'Your guess');
    }
  }

  function render() {
    const {marked, choice, done} = lesson, right = !choice || !form.feedback.classList.contains('is-wrong');
    // What happened gives the answer, so its row shows it only once it was read.
    told = marked && (told || current === 'why');
    const running = mode => lesson.busy && lesson.mode === mode, missed = mode => lesson.missed?.mode === mode;
    // The run answers the question, so from then on its step says whether the guess was right.
    const wrong = marked && !right;
    const verdict = (/[.!?…]$/.test(choice) ? ' ' : '. ') + (right ? 'It was right.' : 'It was not right.');
    const seen = {read: marked && Boolean(choice) && right, run: marked, why: told && current !== 'why', fix: done};
    const result = {
      read: choice ? 'Your guess: ' + choice + (marked ? verdict : '') : marked ? 'No guess' : '',
      run: running('example') ? 'Still running' : !marked && missed('example') ? 'Did not finish' :
        marked ? ran : lesson.live ? 'Not at the end yet' : '',
      why: !told ? '' : !choice ? 'Answer: ' + form.answerText : right ? 'Your guess was right' : 'The answer was ' + form.answer,
      fix: running('fix') ? 'Still running' : missed('fix') ? 'Did not finish' : done ? 'Fixed' : lesson.fix !== null && lesson.fix !== form.fix.faulty ? 'Not fixed yet' : '',
    };
    const title = row(current).button, stood = title.getBoundingClientRect().top;
    for (const {id, item, result: line, done: word} of rows) {
      item.classList.toggle('is-done', seen[id]);
      item.classList.toggle('is-missed', id === 'read' && wrong);
      // While the step is closed its line says the same.
      write(word, seen[id] ? ', done' : id === 'read' && wrong && current === id ? ', not right' : '');
      write(line, result[id]);
    }
    markChoices();
    // A result line that comes in a step above moves the open step down. Not
    // every browser keeps the page still by itself. The first draw moves nothing.
    const slid = title.getBoundingClientRect().top - stood;
    if (drawn && !wide.matches && stood < height() && Math.abs(slid) > 1) scrollBy({top: slid, behavior: 'instant'});
    // Once the program ran, the way on from the question is its result, not a run again.
    const leave = row('read').body.querySelector('[data-next]');
    leave.dataset.next = 'run';
    write(leave, marked ? 'Next: see the result' : choice ? ONWARD.run : 'Skip the guess');
    // One main button at a time: what is needed next. That is Build and run, until
    // the program has run or is fixed.
    const finished = done && lesson.fix === passed, toFollow = Boolean(lesson.stepIn) && current === 'why' && marked && !followed;
    root.classList.toggle('is-trying', Boolean(trial?.open));
    if (following) following.hidden = !marked;
    root.classList.toggle('is-onward', current === 'fix' ? finished : toFollow ? false : current !== 'run' || marked || changedRun());
    // Step: a program to mend is for Run and check, whatever the example is for.
    root.classList.toggle('is-checking', lesson.mode === 'fix');
    how.hidden = finished && !form.fixFeedback.hidden;
    last.firstChild.classList.toggle('primary', marked && !toFollow);
    onward.hidden = !marked;
    again.lastChild.classList.toggle('primary', changedRun());
    if (trial) trial.hidden = !marked;
    // What had the focus may go with its line.
    const held = first.contains(document.activeElement);
    first.hidden = marked;
    if (held && marked) row(current).button.focus({preventScroll: true});
    const [words, name] = edited() ? ['You have changed the program. The question is about the program as given.', running('example') ? 'See the program run' : 'Reset and run the program'] :
      running('example') ? ['The program has not finished. The explanation comes here after the run.', 'See the program run'] :
      missed('example') ? ['The program did not finish. Step 2 says why.', 'Run the program again'] :
      lesson.live ? ['The program has to run further first. Then the explanation is here.', 'Go on with the program'] :
      ['Run the program first. Then the explanation is here.', 'Run the program'];
    write(first.firstChild, words);
    write(first.lastChild, 'Go to step 2: ' + name);
    // A build of the other program holds the editor. The step says so, and leaves
    // out what is about a program that is not there yet.
    root.classList.toggle('is-waiting', waiting());
    root.classList.toggle('is-fixing', lesson.mode === 'fix');
    if (waiting()) {
      wait.textContent = current === 'fix' ? 'The program to fix comes when this run ends.' : 'The example comes back when this run ends.';
      if (wait.parentNode !== row(current).body) row(current).body.prepend(wait);
    } else wait.remove();
    // A hint may speak of the example, and the editor holds the faulty program.
    example.hidden = form.fixFeedback.hidden || !form.fixFeedback.classList.contains('is-wrong');
    // A problem with saving shows in every step, also where the code does not.
    const {storage} = lesson, lost = storage.classList.contains('is-problem') && !visible(code);
    if (!lost) {
      if (!code.contains(storage)) code.append(storage);
    } else if (storage.parentNode !== row(current).body) row(current).body.prepend(storage);
  }

  // The output is of a changed example, which does not answer the question.
  const changedRun = () => !lesson.marked && !lesson.busy && !lesson.live && lesson.mode === 'example' && edited() && !failed() &&
    lesson.shown !== undefined && lesson.shown !== lesson.code.defaultValue;
  // The page has what the assembler said, not what a program did.
  const failed = () => lesson.failed;
  // The way back to the example as given, in step 2. It comes and goes when a step
  // opens or a build ends, not while the learner types. After a failed build
  // the code opens beside its messages, with its own Reset.
  function offerReset() {
    again.hidden = lesson.marked || lesson.busy || lesson.mode !== 'example' || !edited() || failed();
    again.firstChild.textContent = (changedRun() ? 'The last run was of your changed program.' : 'You have changed the program.') + ' The question is about the program as given.';
  }

  // The steps before the fix are about the example, and the fix has its own
  // program. While a build runs the editor stays as it is, and changes after it.
  const rightProgram = () => { if (!lesson.busy) bring(program()); };

  // Run and check takes the last hint away, and the next one comes a moment later.
  // On a phone the hint stands above the button. So its room stays meanwhile, and the
  // button stays under the finger. C Foundry leaves the last hint until the next one is here.
  const kept = make('div');
  function hold(clear) {
    const controls = run.querySelector('.controls'), top = () => controls.getBoundingClientRect().top, before = top();
    clear();
    if (wide.matches || !visible(controls) || before - top() <= 1) return;
    end.after(kept);
    // With its margins, which change when something stands between them.
    kept.style.height = '1px';
    kept.style.height = Math.max(1, 1 + before - top()) + 'px';
  }

  // Called after anything changed in the lesson.
  function changed() {
    const ended = wasBusy && !lesson.busy, came = ended && lesson.mode !== program();
    if (ended) kept.remove();
    // What the last run left goes away first. A left side that gets shorter meanwhile would slide.
    if (ended) run.style.minHeight = '';
    else if (!wasBusy && lesson.busy) run.style.minHeight = run.offsetHeight + 'px';
    if (!wasBusy && lesson.busy) notice.remove();
    wasBusy = lesson.busy;
    // A build that failed needs the code beside its messages.
    if (ended && current === 'run' && lesson.mode === 'example' && failed()) listing.open = true;
    if (ended && !lesson.live && current === 'why') followed = true;
    const checked = ended && current === 'fix' && lesson.mode === 'fix' && !form.fixFeedback.hidden;
    if (checked && !form.fixFeedback.classList.contains('is-wrong')) passed = lesson.fix;
    // The page keeps its height until it is clear where the result stands.
    if (checked) root.style.minHeight = root.offsetHeight + 'px';
    rightProgram();
    arrange();
    render();
    offerReset();
    if (came && form.announce) form.announce.textContent = (current === 'fix' ? 'The program to fix' : 'The example') + ' is in the editor now.';
    // Step: between two instructions the code and its marked line stay where they are.
    if (ended && !lesson.live) { showOutput(); showNext(); }
    if (checked) showResult();
  }

  // On a wide screen that is not tall the left side scrolls inside itself. Build
  // and run stays in view with as much of Output as there is room for. Step 2
  // makes that room when it opens, so little moves when the program ends.
  function showOutput(room = false) {
    if (!wide.matches) return;
    const frame = bench.getBoundingClientRect();
    const top = run.querySelector('.controls').getBoundingClientRect().top - frame.top - 8;
    const over = lesson.output.getBoundingClientRect().bottom - frame.bottom + 8;
    bench.scrollTop += top < 0 ? top : Math.max(0, room ? top : Math.min(over, top));
  }

  // Step: on a phone, how a program ended can take more room than step 2 made when it opened.
  function showNext() {
    if (wide.matches || current !== 'run' || onward.hidden) return;
    const over = onward.getBoundingClientRect().bottom - height() + 8;
    if (over <= 0) return;
    // Run stays in view, unless a long table would then push the result of the guess below the screen.
    const result = form.feedback.hidden ? 0 : form.feedback.getBoundingClientRect().bottom - height() + 8;
    glide(Math.max(Math.min(over, run.querySelector('.controls').getBoundingClientRect().top - 8), result));
  }

  // Only as tall as it takes to keep the page from sliding when a step gets
  // shorter: a browser moves a page that has become too short for its place.
  // grow: while the learner types, room that the page has stays. An open keyboard makes the
  // window low for a moment, and the page needs its height again when the keyboard closes.
  function reserve(by = 0, grow = false) {
    const natural = wide.matches ? Math.max(bench.offsetHeight, list.offsetHeight) : list.offsetHeight;
    const page = document.documentElement.scrollHeight - root.offsetHeight + natural;
    const short = Math.max(scrollY, scrollY + by) + innerHeight - page;
    // The code and Output stay at the top of the screen only inside the form. A
    // step that is shorter than the last one would pull them up and out of view.
    const above = 8 - (root.getBoundingClientRect().top - by);
    const stay = wide.matches && above > 0 ? above + bench.offsetHeight - natural : 0;
    const more = Math.max(short, stay);
    const least = Math.max(more > 0 ? natural + more : 0, grow ? parseFloat(root.style.minHeight) || 0 : 0);
    root.style.minHeight = least ? least + 'px' : '';
  }

  // The part of a step to see first: what to do, with the start of what comes of it.
  function look({item}) {
    const all = item.getBoundingClientRect();
    const part = {read: form.choices, run: run.querySelector('.controls'), why: code, fix: run.querySelector('.controls')}[current];
    const box = item.contains(part) && part.getClientRects().length ? part.getBoundingClientRect() : all;
    // Step: the program too, because the learner looks from the registers to its lines.
    if (current === 'run' && lesson.follow && listing.open && !wide.matches) return all.bottom;
    // Room for a short Output and for the button that comes after it.
    // Step: registers and an exit status can take more room than a short Output.
    if (current === 'run') return Math.max(box.bottom + 540, item.contains(run) ? run.getBoundingClientRect().bottom + 110 : 0, again.hidden ? 0 : again.getBoundingClientRect().bottom + 40);
    return Math.min(all.bottom, box.bottom + 8);
  }
  // Keeps the title where the learner tapped. Then the page glides only as far
  // as the first look needs, and never past the title.
  function settle(step, before) {
    const top = () => step.button.getBoundingClientRect().top;
    let by;
    if (wide.matches) {
      // The code and Output line up with the screen once, and then stay.
      const place = bench.getBoundingClientRect();
      const line = place.top > 9 && place.bottom > height() || place.top < 0 ? place.top - 8 : 0;
      by = top() - line < 8 ? top() - 8 : line;
    } else {
      const kept = top() - before;
      if (Math.abs(kept) > 1) scrollBy({top: kept, behavior: 'instant'});
      const over = look(step) - height() + 8;
      by = over > 0 ? Math.min(over, top() - 8) : 0;
      if (top() - by < 8) by = top() - 8;
    }
    reserve(by);
    glide(by);
  }
  // The check's result stands last, below Output.
  function showResult() {
    const box = form.fixFeedback.getBoundingClientRect();
    const part = form.donebar.hidden ? form.fixFeedback : form.donebar;
    const over = part.getBoundingClientRect().bottom - height() + 8;
    const by = box.top < 8 ? box.top - 8 : over > 0 ? Math.min(over, box.top - 8) : 0;
    reserve(by);
    glide(by);
  }
  function glide(by) {
    if (Math.abs(by) <= 1) return;
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!calm) {
      gliding = true;
      clearTimeout(rest);
      // Taps wait only while the page moves. Not every glide ends with scrollend:
      // one that has nowhere to go never starts.
      let y = scrollY, still = 0;
      const watch = () => {
        if (scrollY !== y) [y, still] = [scrollY, 0];
        else still += 1;
        if (still < 5) rest = setTimeout(watch, 40);
        else arrived();
      };
      rest = setTimeout(watch, 40);
    }
    scrollBy({top: by, behavior: calm ? 'instant' : 'smooth'});
  }
  function arrived() {
    if (!gliding) return;
    gliding = false;
    quiet = performance.now();
  }

  const expand = ({body, button}, open) => {
    // Where the browser can, a word searched for in a closed step opens it.
    if (open) body.removeAttribute('hidden');
    else if (!body.hasAttribute('hidden')) body.setAttribute('hidden', 'onbeforematch' in body ? 'until-found' : '');
    button.setAttribute('aria-expanded', String(open));
  };

  // push: a new entry for Back. focus and place: as after the learner's own tap.
  function open(id, {push = true, focus = true, place = true, keep = true} = {}) {
    const step = row(id), before = step.button.getBoundingClientRect().top;
    // Nothing slides while the steps change.
    root.style.minHeight = root.offsetHeight + 'px';
    current = root.dataset.current = id;
    notice.remove();
    for (const other of rows) {
      expand(other, other === step);
      if (other === step) other.button.setAttribute('aria-current', 'step');
      else other.button.removeAttribute('aria-current');
    }
    // The text above the steps may close or open. The steps keep their place on the screen.
    const at = root.getBoundingClientRect().top;
    opening.fold(id === 'fix');
    const slid = root.getBoundingClientRect().top - at;
    if (place && Math.abs(slid) > 1) scrollBy({top: slid, behavior: 'instant'});
    arrange();
    rightProgram();
    render();
    offerReset();
    bench.scrollTop = 0;
    if (id === 'run' && !lesson.live) showOutput(true);
    if (push) history.pushState({step: id}, '', '#' + step.button.id);
    // The button that was tapped is gone. The title of the step is the next
    // thing to read, for a keyboard and for a screen reader. No phone keyboard opens.
    if (focus) step.button.focus({preventScroll: true});
    if (place) settle(step, before);
    else reserve();
    quiet = performance.now();
    if (keep) moved();
  }

  // The step as the lesson's record has it, without moving the page.
  function restart(place) {
    const inside = root.contains(document.activeElement);
    ({ran, told} = place);
    passed = lesson.done ? lesson.fix : null;
    open(place.step, {push: false, focus: false, place: false, keep: false});
    history.replaceState({...history.state, step: place.step}, '', location.pathname);
    // What had the focus may have gone with its step.
    if (inside && !document.activeElement?.getClientRects().length || inside && document.activeElement === document.body)
      row(current).button.focus({preventScroll: true});
    quiet = -Infinity;
  }

  const cleanup = [];
  const listen = (target, type, handler, options) => {
    target.addEventListener(type, handler, options);
    cleanup.push(() => target.removeEventListener(type, handler, options));
  };
  root.addEventListener('click', event => {
    const onwardTo = event.target.closest('[data-next]')?.dataset.next;
    const step = rows.find(({button}) => button.contains(event.target));
    if (!onwardTo && !step || tooSoon()) return;
    // A tap on the open step closes it. One that a search opened becomes the step.
    if (step && step.id === current) {
      expand(step, step.body.hasAttribute('hidden'));
      reserve();
    } else open(onwardTo ?? step.id);
  });
  for (const step of rows) step.body.addEventListener('beforematch', () => expand(step, true));
  // The code and Build and run move in and out below the tapped line: it stays.
  let line = null;
  trial?.querySelector('summary').addEventListener('click', event => { line = event.currentTarget.getBoundingClientRect().top; });
  trial?.addEventListener('toggle', () => {
    root.style.minHeight = root.offsetHeight + 'px';
    arrange();
    const by = line === null ? 0 : trial.firstElementChild.getBoundingClientRect().top - line;
    if (Math.abs(by) > 1) scrollBy({top: by, behavior: 'instant'});
    line = null;
    reserve();
  });
  const named = () => rows.find(({button}) => '#' + button.id === location.hash)?.id;
  // Back and forward between the steps. The browser moves the focus after this
  // event, so the step opens after that. Another page is the router's.
  listen(window, 'popstate', event => {
    const id = event.state?.step ?? named() ?? 'read';
    setTimeout(() => {
      if (!left && location.pathname === path && id !== current) open(id, {push: false});
    }, 50);
  });
  listen(window, 'scrollend', arrived);
  listen(wide, 'change', () => {
    arrange();
    reserve();
  });
  // The left side is never taller than what a keyboard leaves of the screen. The
  // page keeps its height meanwhile: if it shrank with the window, WebKit would
  // cut the scroll position to the short page, and it would jump when the window grows.
  // A browser also sends this event when nothing has changed.
  let broad = innerWidth, tall = height();
  const seen = () => {
    const turned = innerWidth !== broad;
    if (!turned && height() === tall) return;
    broad = innerWidth;
    tall = height();
    if (!turned) root.style.minHeight = root.offsetHeight + 'px';
    root.style.setProperty('--seen', Math.round(height()) + 'px');
    if (turned) reserve();
  };
  if (globalThis.visualViewport) listen(visualViewport, 'resize', seen);

  return {
    changed, render, restart, reserve, hold,
    // The first step to show: the one the address names, or where the learner was.
    start(place) {
      ({ran, told} = place);
      passed = lesson.done ? lesson.fix : null;
      root.style.setProperty('--seen', Math.round(height()) + 'px');
      const id = named() ?? place.step;
      open(id, {push: false, focus: false, place: false, keep: false});
      history.replaceState({...history.state, step: id}, '');
      if (named() && document.documentElement.scrollTop) row(id).button.scrollIntoView({block: 'nearest', behavior: 'instant'});
      // Nothing has gone from under a finger yet.
      quiet = -Infinity;
      drawn = true;
    },
    // The question again, from the start.
    ask() {
      ran = '';
      told = false;
      open('read', {push: current !== 'read', focus: false});
    },
    // How the program as given ended, in a few words, kept with the learner's place.
    answered(words) { ran = words; },
    get ran() { return ran; },
    get current() { return current; },
    record: () => ({step: current, ran, told}),
    // News for the learner when the status line is not in the open step.
    say(words) {
      if (visible(lesson.status)) return;
      notice.textContent = words;
      row(current).body.prepend(notice);
      if (form.announce) form.announce.textContent = words;
    },
    focus: () => row(current).button.focus({preventScroll: true}),
    remove() {
      left = true;
      clearTimeout(rest);
      cleanup.forEach(undo => undo());
    },
  };
}
