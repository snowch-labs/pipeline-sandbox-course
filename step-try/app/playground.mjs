// SPDX-License-Identifier: MIT
// The playground: the learner's own programs and the challenges, in the same editor as
// the lessons. Every change is kept at once, so there is nothing to save by hand.
import {available, mountRunner} from './machine.mjs';
import {REGISTER, advice, buildHint, trials, verdict} from './check.mjs';
import {missed} from './answer.mjs';
import {KEY, arrived, change, fileName, freeName, read} from './programs.mjs';
import {saveFile} from './save-file.mjs';
import {feedback, lookAt, mountAnswer, mountWorkbench} from './workbench.mjs';

const root = document.querySelector('[data-playground]'), $ = name => document.querySelector(`[data-${name}]`);
const {blank, lessons, challenges} = JSON.parse($('playground-data').textContent);
const challengeOf = program => challenges.find(item => item.id === program.challenge);
const newId = () => crypto.randomUUID?.() ?? `${Date.now()}-${Math.random()}`;

// The registers that a program names. x0 is always 0, so it needs no place.
const ORDER = [...'0123456'].map(n => 't' + n).concat([...Array(12).keys()].map(n => 's' + n), [...'01234567'].map(n => 'a' + n), 'ra', 'sp', 'gp', 'tp');
function named(source) {
  const text = source.replace(/"(?:[^"\\]|\\.)*"/g, '').replace(/#.*/g, ''), found = new Set((text.match(/\b[a-z]+\d*\b/g) ?? []).filter(word => word in REGISTER).map(word => REGISTER[word]));
  return ORDER.filter(name => found.has(REGISTER[name]));
}

// `seen` is the open program's text as this page last read or stored it.
let current, seen, bench, answer, passed = false, lost = false;

function save() {
  const kept = change(all => {
    const at = all.programs.findIndex(item => item.id === current.id);
    const there = all.programs[at];
    // Another tab has changed this program too. Both are kept.
    if (there && there.source !== seen && there.source !== current.source) all.programs.push({...there, id: newId(), name: freeName(there.name, all.programs)});
    if (there) all.programs[at] = current;
    else all.programs.push(current = {...current, name: freeName(current.name, all.programs)});
    all.open = current.id;
  });
  lost = !kept;
  if (kept) seen = current.source;
  const note = $('storage');
  note.classList.toggle('is-problem', !kept);
  note.textContent = kept ? 'Your changes are kept in this browser.' : 'This browser does not keep your programs. Download a program before you leave.';
}
function draw() {
  const {programs, done} = read(), list = $('programs'), challenge = challengeOf(current);
  if (!programs.some(item => item.id === current.id)) programs.push(current);
  list.replaceChildren(...programs.map(item => new Option(item.name, item.id, false, item.id === current.id)));
  $('reset').hidden = !challenge || current.source.trimEnd() === challenge.fix.program.trimEnd();
  $('run').textContent = challenge ? 'Run and check' : 'Run';
  for (const item of document.querySelectorAll('[data-challenge]')) {
    const is = done.includes(item.dataset.challenge);
    item.classList.toggle('is-done', is);
    item.querySelector('[data-state]').textContent = is ? 'Done' : '';
  }
  answer.draw(challenge?.fix ?? null, {...current, done: passed || done.includes(challenge?.id)});
  main();
}
// One main button: the one that does what is needed next.
function main() {
  const onward = passed && !bench?.busy, step = !onward && bench?.live;
  $('next').hidden = !onward;
  $('run').classList.toggle('primary', !onward && !step);
  $('step-button').classList.toggle('primary', Boolean(step));
}
// Brings what a run shows into view, and keeps the buttons there too.
function reveal() {
  const shown = ['problem', 'fix-feedback', 'next', 'registers', ...$('output').textContent ? ['output-box'] : []].map($).filter(node => node.checkVisibility()).map(node => node.getBoundingClientRect().bottom);
  const by = Math.min(Math.max(...shown) + 8 - innerHeight, $('run').getBoundingClientRect().top - 8);
  if (by > 0) scrollBy({top: by, behavior: 'instant'});
}
function settle() { passed = false; $('fix-feedback').hidden = true; }
function show(program, stored = program.source) {
  current = program;
  seen = stored;
  settle();
  $('name-form').hidden = true;
  const challenge = challengeOf(program), lesson = lessons[program.from], goal = $('goal');
  // What the program should do: a challenge's words, or those of the task or the last step that it came from.
  const words = document.getElementById(challenge?.id ?? (lesson?.asks || program.part === 'fix' ? `goal-${program.from}` : ''));
  goal.hidden = !words;
  goal.replaceChildren(...words?.content.cloneNode(true).childNodes ?? []);
  $('back').hidden = !lesson;
  if (lesson) { $('back').firstElementChild.href = lesson.href; $('back').firstElementChild.textContent = `Back to ${lesson.name}`; }
  bench.load(program.source, program.id);
  draw();
}
function create(name, source, more = {}) {
  show({id: newId(), name: freeName(name, read().programs), source, ...more});
  save(); draw();
}
const fresh = () => create('My program', blank);
function openChallenge(challenge) {
  const mine = read().programs.find(item => item.challenge === challenge.id);
  if (mine) { show(mine); save(); } else create(challenge.title, challenge.fix.program, {challenge: challenge.id});
  root.scrollIntoView({block: 'start'});
  $('goal').focus({preventScroll: true});
}
const nextChallenge = () => challenges.find(item => !read().done.includes(item.id));
const wait = () => {
  if (bench.busy) $('storage').textContent = 'Wait until the program has ended, or stop it.';
  return bench.busy;
};
// Whether the program in the editor has to stay: it runs, or it would be lost.
const stay = () => wait() || lost && !confirm('This browser did not keep your program. Leave this program, and lose your changes?');

const told = new Set();                  // the hints that this page has given

// A wrong try. The count stays with the program, so it goes when the learner deletes that.
function miss(source, challenge) {
  current = {...current, ...missed(current, source, challenge.fix.program)};
  save(); draw();
}

function mount() {
  answer = mountAnswer($('fix-feedback'), () => { current = {...current, shown: true}; save(); draw(); });
  bench = mountWorkbench(root, {registers: named, on: {
    busy() { main(); if (!bench.busy) reveal(); },
    start() { settle(); main(); },
    edited() { current = {...current, source: $('code').value}; settle(); save(); draw(); },
    // In a challenge the hint for a program that does not build stands where the other hints are.
    buildFailed(source, reply, help) {
      const challenge = challengeOf(current);
      if (!challenge) return false;
      feedback($('fix-feedback'), false, lookAt(help.line), buildHint(challenge.fix, source, reply) ?? help.text);
      $('fix-feedback').hidden = false;
      miss(source, challenge);
      return true;
    },
    async ended(result, ask) {
      const challenge = challengeOf(current);
      if (!challenge || result.ran !== undefined || result.end.stopped) return;
      const outcome = verdict(challenge.fix, current.source, await ask('trials', trials(challenge.fix)));
      if (outcome.pass) change(all => { if (!all.done.includes(challenge.id)) all.done.push(challenge.id); });
      passed = outcome.pass;
      if (!passed && outcome.phase !== 'stopped') miss(current.source, challenge);
      feedback($('fix-feedback'), outcome.pass, outcome.pass ? 'Your program is right.' : 'Not right yet.', advice(told, outcome), outcome.output);
      $('fix-feedback').hidden = false;
      $('next').textContent = nextChallenge() ? `Next challenge: ${nextChallenge().title}` : 'Write your own program';
      draw();
    },
  }});
  $('programs').addEventListener('change', event => {
    const program = read().programs.find(item => item.id === event.target.value);
    if (!program || stay()) return draw();
    show(program); save();
  });
  $('new').addEventListener('click', () => {
    if (stay()) return;
    // A blank program that nobody has touched is new enough.
    if (challengeOf(current) || current.source !== blank) fresh();
    $('storage').textContent = `${current.name} is a blank program. Write between the lines that start and end the program.`;
  });
  $('next').addEventListener('click', () => { const next = nextChallenge(); if (next) openChallenge(next); else { fresh(); root.scrollIntoView({block: 'start'}); $('programs').focus({preventScroll: true}); } });
  $('rename').addEventListener('click', () => { $('name-form').hidden = false; $('name').value = current.name; $('name').focus(); $('name').select(); });
  $('name-form').addEventListener('submit', event => {
    event.preventDefault();
    const name = $('name').value.trim().replace(/\s+/g, ' ');
    if (name) current = {...current, name: freeName(name, read().programs, current.id)};
    $('name-form').hidden = true;
    save(); draw();
    $('storage').textContent = `This program is called ${current.name}.`;
    $('rename').focus();
  });
  $('name-form').addEventListener('keydown', event => { if (event.key === 'Escape') { $('name-form').hidden = true; $('rename').focus(); } });
  $('download').addEventListener('click', () => saveFile(fileName(current.name), current.source));
  $('delete').addEventListener('click', () => {
    if (wait() || !confirm(`Delete ${current.name}? You cannot get the program back.`)) return;
    const gone = current;
    change(all => { all.programs = all.programs.filter(item => item.id !== gone.id); });
    const last = read().programs.at(-1);
    if (last) { show(last); save(); } else fresh();
    $('storage').textContent = `${gone.name} is deleted.`;
    $('programs').focus();
  });
  $('reset').addEventListener('click', () => {
    if (wait() || !confirm('Put the program back as it was, and lose your changes?')) return;
    show({...current, source: challengeOf(current).fix.program}, seen); save(); draw();
    $('run').focus();
  });
  for (const item of document.querySelectorAll('[data-challenge]')) item.querySelector('button').addEventListener('click', () => {
    if (!stay()) openChallenge(challenges.find(({id}) => id === item.dataset.challenge));
  });
  // Another tab has changed the programs. This one follows if it shows the same program.
  addEventListener('storage', event => {
    if (event.key !== KEY && event.key !== null) return;
    const mine = read().programs.find(item => item.id === current.id);
    if (mine && mine.source !== current.source && !bench.busy) { show(mine); $('storage').textContent = 'You changed this program in another tab, so the editor now shows the program with those changes.'; }
    else { if (mine) current = {...current, name: mine.name}; draw(); }
  });

  addEventListener('beforeunload', event => { if (lost) event.preventDefault(); });

  const brought = arrived(location.hash), {programs, open} = read();
  // The program is here now, so loading the page again must not bring it again.
  if (brought) history.replaceState(null, '', location.pathname);
  if (brought && lessons[brought.from]) {
    const same = programs.find(item => item.from === brought.from && item.source === brought.source);
    const {from, source, part} = brought;
    if (same) { show({...same, part}); save(); } else create(lessons[from].title, source, {from, part});
  } else show(programs.find(item => item.id === open) ?? programs[0] ?? {id: newId(), name: 'My program', source: blank});
}

const canRun = Boolean(await available());
document.documentElement.classList.toggle('can-run', canRun);
if (canRun) { mountRunner('playground'); mount(); }
root.dataset.ready = '';
