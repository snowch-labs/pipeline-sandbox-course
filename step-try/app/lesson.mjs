// SPDX-License-Identifier: MIT
// One lesson, or one program to write: the guess, what happened, the program to mend,
// and the learner's work. workbench.mjs runs the programs, and steps.mjs shows a
// lesson as four steps. Without a runtime the page stays as it is: text, all open.
import {mountChapterEnd} from './shell/chapter-end.mjs';
import {available, mountRunner} from './machine.mjs';
import {advice, buildHint, trials, verdict} from './check.mjs';
import {address} from './programs.mjs';
import {missed} from './answer.mjs';
import {forget, key, read, write} from './records.mjs';
import {mountSteps, placeOf} from './steps.mjs';
import {feedback, fitBox, lookAt, mountAnswer, mountWorkbench} from './workbench.mjs';

const article = document.querySelector('article[data-lesson]');
const $ = name => article.querySelector(`[data-${name}]`);
const {key: id, question, fix, registers, stepOnly, action, stepIn, hex, whole, memory, instructions, focus} = JSON.parse($('lesson-data').textContent);
// A chapter task has no question and no steps: it is only a program to complete.
const isLesson = Boolean(question), code = $('code'), given = {example: isLesson ? code.defaultValue : '', fix: fix.program};
const FIRST = {mode: isLesson ? 'example' : 'fix', choice: '', answered: false, done: false, misses: 0, tried: undefined, shown: false}, saved = read(id);
// The last page of a chapter asks what was unclear and, once every part is done, for a star.
const end = article.dataset.parts ? mountChapterEnd({appId: 'step-try', repository: 'https://github.com/snowch-labs/riscv-assembly-lab',
  chapter: document.querySelector('#place a').textContent, after: article,
  finished: () => article.dataset.parts.split(' ').every(part => read(part).done === true)}) : null;
// The learner's work in a stored record. Its other fields are the place among the steps.
function workIn(stored) {
  const work = {example: undefined, fix: undefined, choice: '', answered: false, done: false, misses: 0, tried: undefined, shown: false};
  if (Number.isSafeInteger(stored.misses) && stored.misses > 0) work.misses = stored.misses;
  for (const name of ['example', 'fix', 'choice', 'tried']) if (typeof stored[name] === 'string') work[name] = stored[name];
  for (const name of ['answered', 'done', 'shown']) if (stored[name] === true) work[name] = true;
  return work;
}
const record = {...FIRST, ...workIn(saved)};
// The work as it was stored when this page last saw it.
let known = workIn(saved);
// Whether this page's work is in the browser's storage.
let stored = Object.keys(saved).length > 0;

const same = (a, b) => a.trimEnd() === b.trimEnd();
const work = mode => record.mode === mode ? code.value : record[mode] ?? given[mode];
const fixing = () => record.mode === 'fix';
const asGiven = () => !fixing() && same(code.value, given.example);
// Something that a learner would miss. A look around the steps is not work.
const worthKeeping = () => Boolean(record.choice) || record.answered || record.done || record.misses > 0 || ['example', 'fix'].some(mode => !same(work(mode), given[mode]));

let steps = null, bench = null;
// Takes in what another tab has stored since. Where both changed the same thing, this page's change stays.
function join() {
  const theirs = workIn(read(id)), {mode} = record;
  record[mode] = code.value;
  let news = false;
  for (const name of Object.keys(theirs)) {
    if (theirs[name] === known[name] || record[name] !== known[name] && !(known[name] === undefined && same(record[name] ?? given[name], given[name]))) continue;
    if (name === mode && bench.busy) continue;
    record[name] = theirs[name];
    news = true;
  }
  known = theirs;
  if (!news) return false;
  const source = record[mode] ?? given[mode];
  if (source !== code.value) { bench.load(source); $('fix-feedback').hidden = redo.parentNode.hidden = true; }
  return true;
}
function save(told = false) {
  const news = join();
  if (!worthKeeping() && !Object.keys(read(id)).length) return;
  const kept = write(id, {...record, ...steps?.record()}), note = $('storage');
  if (kept) { known = workIn(read(id)); stored = true; }
  if (news) { draw(); steps?.render(); }
  note.classList.toggle('is-problem', !kept);
  if (!kept) note.textContent = 'This browser does not keep your changes. Copy your program before you leave.';
  else if (told) note.textContent = 'Your changes are kept in this browser.';
}
const say = text => { if (isLesson) $('announce').textContent = text; };

function draw() {
  answer.draw(fixing() ? fix : null, record);
  // Reset can bring back the bar over the program. The line in work keeps its place on the screen.
  const working = document.activeElement === code, top = working && code.getBoundingClientRect().top;
  $('reset').hidden = same(code.value, given[record.mode]);
  if (working) scrollBy({top: code.getBoundingClientRect().top - top, behavior: 'instant'});
  $('reset').textContent = fixing() ? 'Reset this program' : 'Reset example';
  $('done').hidden = !record.done;
  end?.show();
  $('run').textContent = fixing() ? 'Run and check' : 'Run';
  $('run').hidden = Boolean(stepOnly) && !fixing();
  $('to-playground').href = address($('to-playground'), id, code.value, isLesson && fixing());
  if (!isLesson) return;
  for (const input of $('choices').querySelectorAll('input')) input.checked = input.value === record.choice;
  const choice = question.choices.find(item => item.value === record.choice), told = choice ?? question.none;
  feedback($('guess-feedback'), !choice || choice.right, told.head, told.text);
  for (const node of [$('guess-feedback'), $('explain'), ...article.querySelectorAll('[data-ask]')]) node.hidden = !record.answered;
  if ($('note')) $('note').hidden = fixing();
}
function answered(words) {
  if (record.answered) return;
  record.answered = true;
  steps.answered(words);
  save(); draw();
  say(steps.current === 'run' ? $('guess-feedback').textContent : !record.choice ? 'The answer is in step 2.' :
    `Your guess was ${$('guess-feedback').classList.contains('is-wrong') ? 'not ' : ''}right. Step 2 says why.`);
}
// The example or the program to mend comes into the editor, with its last results.
function bring(mode) {
  if (record.mode === mode) return;
  record[record.mode] = code.value;
  record.mode = mode;
  bench.swap(mode, record[mode] ?? given[mode]);
  draw();
}
const button = (words, more, act) => {
  const node = document.createElement('button'), line = document.createElement('p');
  node.type = 'button';
  node.className = 'lesson-quiet';
  node.textContent = words;
  if (more) node.append(Object.assign(document.createElement('span'), {className: 'visually-hidden', textContent: more}));
  node.addEventListener('click', act);
  line.className = 'lesson-again';
  line.append(node);
  return node;
};
function askAgain() {
  if (bench.busy || !asGivenExample() && !confirm('Answer this question again? Your changes to the example will be cleared.')) return;
  bring('example');
  Object.assign(record, {choice: '', answered: false});
  bench.load(given.example);
  draw();
  steps.ask();
  $('announce').textContent = '';
  save();
  $('choices').querySelector('input').focus();
}
// A wrong try. After some of them the answer can be shown.
function miss(source) {
  Object.assign(record, missed(record, source, given.fix));
  save(); draw();
}
const asGivenExample = () => same(work('example'), given.example);
function fixAgain() {
  if (bench.busy) return;
  bench.load(given.fix);
  $('fix-feedback').hidden = redo.parentNode.hidden = true;
  save(); draw();
  steps?.changed();
  steps?.focus();
}
function startAgain() {
  if (bench.busy) { wait.textContent = 'Wait until the program has ended. Then start again.'; return; }
  const what = isLesson ? 'lesson' : 'task';
  if (worthKeeping() && !confirm(`Start this ${what} again? This clears ${isLesson ? 'your guess, ' : ''}your program and the done mark. Other lessons stay as they are.`)) return;
  forget(id);
  known = workIn({});
  for (const name of Object.keys(record)) delete record[name];
  Object.assign(record, FIRST);
  bench.forget();
  bench.load(given[record.mode], record.mode);
  $('fix-feedback').hidden = redo.parentNode.hidden = true;
  $('storage').textContent = '';
  say('');
  draw();
  steps?.restart(placeOf(null));
  const title = article.querySelector('h1');
  title.tabIndex = -1;
  title.focus({preventScroll: true});
  scrollTo(0, 0);
  steps?.reserve();
}
let redo, wait, answer;
const told = new Set();                  // the hints that this page has given

function mount() {
  // The program that was open. Its place among the steps comes with it.
  const place = placeOf(saved);
  if (isLesson && place.step === 'fix') record.mode = 'fix';
  bench = mountWorkbench(article, {registers: () => fixing() && fix.registers || registers, hex, whole, closes: Boolean(stepIn), memory, instructions, focus, fix, on: {
    busy() { if (!bench?.busy) wait.textContent = ''; steps?.changed(); },
    start() {
      const clear = () => { $('fix-feedback').hidden = redo.parentNode.hidden = true; };
      if (steps) steps.hold(clear); else clear();
    },
    // The first change adds a line under the program. Beside the steps, the page makes room for it.
    edited() { save(true); draw(); steps?.render(); steps?.reserve(0, true); },
    // Where the other hints are, and in view: the program and its marked line are below it.
    buildFailed(source, reply, help) {
      if (!fixing()) return false;
      feedback($('fix-feedback'), false, lookAt(help.line), buildHint(fix, source, reply) ?? help.text);
      $('fix-feedback').hidden = false;
      miss(source);
      return true;
    },
    stepped({ran, line, live}) {
      // A line can take more than one step. The answer comes when all of it has run.
      const last = typeof question.until === 'number' ? question.until : question.line;
      if (live && asGiven() && !['end', 'crash'].includes(question.until) && (!last || (ran === last && line !== ran))) answered(`Line ${ran} has run`);
    },
    async ended(result, ask) {
      if (fixing()) {
        if (result.ran !== undefined || result.end.stopped) return;
        const outcome = verdict(fix, code.value, await ask('trials', trials(fix)));
        feedback($('fix-feedback'), outcome.pass, outcome.pass ? (isLesson ? 'Fixed.' : 'Your program is right.') : 'Not right yet.', advice(told, outcome), outcome.output);
        $('fix-feedback').hidden = false;
        redo.parentNode.hidden = !outcome.pass;
        if (outcome.pass) { record.done = true; save(); }
        else if (outcome.phase !== 'stopped') miss(code.value);
        draw();
      } else if (asGiven() && question.until === 'crash') { if (result.crash) answered(result.crash.past ? 'Ran past its last line' : 'The system stopped the program'); }
      else if (asGiven() && result.end.status === 0) answered(result.out ? 'Output: ' + result.out.trimEnd().split('\n').at(-1).slice(0, 60) : 'Ran to its end');
    },
  }});
  answer = mountAnswer($('fix-feedback'), () => { record.shown = true; save(); draw(); });
  redo = button('Try again', isLesson ? ' with this program' : '', fixAgain);
  answer.box.after(redo.parentNode);
  redo.parentNode.hidden = true;
  const restart = button(`Start this ${isLesson ? 'lesson' : 'task'} again`, '', startAgain);
  wait = Object.assign(document.createElement('p'), {className: 'small'});
  wait.setAttribute('role', 'status');
  article.append(restart.parentNode, wait);

  $('reset').addEventListener('click', () => {
    if (bench.busy || !confirm('Put the program back as it was, and lose your changes?')) return;
    bench.load(given[record.mode]);
    $('fix-feedback').hidden = redo.parentNode.hidden = true;
    save(); draw();
    steps?.changed();
    // Not into the editor: a phone would open its keyboard.
    if (steps) steps.focus(); else $('run').focus();
  });
  // Another tab has saved this lesson. While a program runs here, the next save takes it in.
  addEventListener('storage', event => {
    if (event.key !== key(id) && event.key !== null || bench.busy || !join()) return;
    draw();
    steps?.changed();
  });
  // Back can show this page as it was. If its stored work was cleared since then, the page starts as
  // new. Where the browser keeps no work, the page stays as it is.
  addEventListener('pageshow', event => { if (event.persisted && stored && !Object.keys(read(id)).length) location.reload(); });

  bench.load(record[record.mode] ?? given[record.mode], record.mode);
  draw();
  if (!isLesson) return;
  const right = question.choices.find(item => item.right).value;
  $('fix-source').hidden = true;
  $('choices').addEventListener('change', event => { record.choice = event.target.value; save(); draw(); steps.render(); });
  for (const place of [$('guess-feedback'), $('choices')]) {
    const again = button('Try again', ' with this question', askAgain).parentNode;
    again.dataset.ask = '';
    place.after(again);
  }
  draw();
  const form = {
    section: $('fix-section'), explain: $('explain'), feedback: $('guess-feedback'), fixFeedback: $('fix-feedback'), helped: answer.box, donebar: $('done'), choices: $('choices'),
    announce: $('announce'), redo, fix: {faulty: given.fix}, answer: right, answerText: right,
  };
  const lesson = {
    form, article, code, reset: $('reset'), storage: $('storage'), status: $('status'), follow: action === 'step', stepIn,
    get output() { return bench.result; },
    get busy() { return bench.busy; },
    get mode() { return record.mode; },
    get example() { return work('example'); },
    get fix() { return fixing() ? code.value : record.fix ?? null; },
    get marked() { return record.answered; },
    get choice() { return record.choice; },
    get done() { return record.done; },
    get live() { return bench.live && !fixing(); },
    get shown() { return bench.ran; },
    get failed() { return bench.failed; },
    get missed() { return bench.missed && {mode: bench.missed}; },
  };
  steps = mountSteps(lesson, {bring, moved: () => save()});
  steps.start(place);
}

const canRun = Boolean(await available());
document.documentElement.classList.toggle('can-run', canRun);
if (canRun) { mountRunner(); mount(); }
const tables = new ResizeObserver(entries => { for (const {target} of entries) fitBox(target, 'Table'); });
for (const box of document.querySelectorAll('.table-box')) tables.observe(box);
article.dataset.ready = '';
