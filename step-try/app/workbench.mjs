// SPDX-License-Identifier: MIT
// The editor, the registers, Output, and Run and Step. It knows nothing about
// lessons, so a page with only a free editor can use it as it is.
//
// mountWorkbench(root, {registers, on}) finds its parts in root by their data-
// names. It calls on.busy(), on.start(), on.edited(), on.stepped(state) and
// on.ended(result, ask). It calls on.buildFailed(source, reply, {line, text}), which
// returns true when the page itself has shown what is wrong. A page with two programs
// changes between them with swap(). `registers` is a list of names, or a function that
// gives them for the program in the editor. With `whole` a step does a whole line, also a
// line that is built as several instructions.
import {interrupt, onGone, work as onMachine} from './machine.mjs';
import {REGISTER, signed} from './check.mjs';
import {follow, jumpsBack} from './loops.mjs';
import {instructions} from './instructions.mjs';
import {changes, places, rows} from './memory.mjs';
import {TRIES, answerTo} from './answer.mjs';
import {PAST, buildHelp, endHelp} from './messages.mjs';

const PATIENCE = 3000;                    // how long Next round and Leave the loop go on, in milliseconds
const OWN = ['t0', 't1', 't2', 't3', 't4', 't5', 't6', ...Array.from({length: 12}, (_, n) => 's' + n)];
const NAME = Object.fromEntries(Object.entries(REGISTER).reverse().map(([name, number]) => [number, name]));

// Text with `code` in it, as nodes.
export function rich(node, text) {
  node.replaceChildren(...text.split('`').map((part, i) => {
    if (i % 2 === 0) return part;
    const code = document.createElement('code');
    code.textContent = part;
    return code;
  }));
}
// Whether an answer was right, as a heading and its text. What Output should show stands under them, as it is.
export function feedback(node, right, head, text, output) {
  const strong = document.createElement('strong'), words = document.createElement('span');
  rich(strong, head); rich(words, text);
  node.replaceChildren(strong, ' ', words);
  if (output !== undefined) {
    const block = Object.assign(document.createElement('pre'), {className: 'code-block'});
    block.append(Object.assign(document.createElement('code'), {textContent: output}));
    node.append(block);
  }
  node.classList.toggle('is-wrong', !right);
}
// A box with a table in it is a stop for the keyboard only when it scrolls.
export function fitBox(box, name) {
  const is = {tabindex: 0, role: 'region', 'aria-label': name}, scrolls = box.scrollWidth > box.clientWidth;
  for (const [key, value] of Object.entries(is)) if (scrolls) box.setAttribute(key, value); else box.removeAttribute(key);
}
// Under the hint, after some wrong tries: a link that shows the answer. It leaves the learner's program alone.
// asked() is called when the learner asks for it. draw() gets the fix, or null, and what has happened so far.
export function mountAnswer(hint, asked) {
  const box = document.createElement('div'), button = document.createElement('button'), line = document.createElement('p'), block = document.createElement('section');
  box.dataset.answer = '';
  Object.assign(button, {type: 'button', className: 'lesson-quiet', textContent: 'Show the answer'});
  line.className = 'lesson-again';
  line.append(button);
  Object.assign(block, {className: 'answer', tabIndex: -1});
  block.setAttribute('aria-label', 'The answer');
  box.append(line, block);
  hint.after(box);
  button.addEventListener('click', () => { asked(); block.focus({preventScroll: true}); block.scrollIntoView({block: 'nearest', behavior: 'instant'}); });
  let drawn;
  const draw = (fix, {misses = 0, shown = false, done = false} = {}) => {
    const wrong = !hint.hidden && hint.classList.contains('is-wrong');
    block.hidden = !fix || !shown;
    line.hidden = !fix || shown || misses < TRIES || done && !wrong;
    box.hidden = block.hidden && line.hidden;
    if (block.hidden || drawn === fix) return;
    drawn = fix;
    const {lead, code} = answerTo(fix), first = document.createElement('p'), lines = document.createElement('pre'), last = document.createElement('p');
    first.textContent = lead;
    Object.assign(lines, {className: 'code-block', tabIndex: 0});
    lines.setAttribute('aria-label', 'The lines of the answer');
    lines.append(Object.assign(document.createElement('code'), {textContent: code}));
    rich(last, fix.solution.why);
    block.replaceChildren(first, lines, last);
  };
  draw(null);
  return {box, draw};
}
export const lookAt = line => line ? `Look at line ${line}.` : 'Look at the whole program.';
const element = (name, className, text = '') => {
  const node = document.createElement(name);
  if (className) node.className = className;
  rich(node, text);
  return node;
};

export function mountWorkbench(root, {registers = [], hex = false, whole = false, closes = false, memory: kinds, instructions: form, focus, fix, on = {}} = {}) {
  const part = name => root.querySelector(`[data-${name}]`);
  const ui = {code: part('code'), numbers: part('numbers'), marker: part('marker'), run: part('run'), step: part('step-button'), restart: part('restart'), stop: part('stop'), round: part('round'), leave: part('leave'), rounds: part('rounds'), memory: part('memory'), list: part('instructions'),
    status: part('status'), problem: part('problem'), registers: part('registers'), registersBox: part('registers-box'), others: part('others'), box: part('output-box'), output: part('output'), exit: part('exit-value')};
  const outputStays = !ui.box.hidden;
  let busy = false, chosen = null, between = false, built = null, builds = 0, code = [], wanted = [];
  // What belongs to the program in the editor. `ran` is the source that ran last.
  // `rounds` follows the loops of a program that is stepped through.
  let rounds = null, stepping = false, shown = false, next = 0, error = 0, last = null, ran, failed = false;
  // The program whose last run was stopped, or did not end by itself.
  let missed = null, here = '', reported = false, held = null;
  const kept = new Map(), views = [ui.status, ui.problem, ui.registers, ui.others, ui.output, ui.exit, ui.rounds, ui.memory, ui.list].filter(Boolean);
  const say = text => { ui.status.classList.toggle('is-stepping', stepping); rich(ui.status, text); };
  const text = () => ui.code.value;
  const watched = () => typeof registers === 'function' ? registers(text()) : registers;
  const row = number => (text().split('\n')[number - 1] ?? '').replace(/#.*/, '').trim();

  // The marks, the line numbers and the program grow with the text, because a phone can make it
  // larger: a mark stands on line breaks, and the program is as high as the numbers beside it.
  const frame = mark => { const box = element('div', 'marks'); box.setAttribute('aria-hidden', 'true'); mark.textContent = '\n'; mark.replaceWith(box); box.append(mark); return box; };
  // A page that the browser kept from before has its mark in the editor itself.
  if (!ui.marker.closest('.marks')) frame(ui.marker);
  const stand = (mark, line) => mark.parentElement.replaceChildren('\n'.repeat(Math.max(0, line - 1)), mark);
  ui.code.rows = 1;
  // The lines that a lesson asks for, in its program and in the one to mend, are marked until that
  // program has run or been changed. `tried` holds the programs that have run.
  const given = ui.code.value, tried = new Set();
  const looks = [[given, focus], [fix?.program, fix?.focus]].flatMap(([source, lines]) => (lines ?? []).map(line => ({source, line}))).map(({source, line}) => {
    const node = element('div', 'marker is-look');
    ui.marker.parentElement.before(node);
    frame(node);
    stand(node, line);
    return {node, source};
  });
  function drawEditor() {
    const lines = text().split('\n'), last = lines.length > 1 && lines.at(-1) === '', count = lines.length - (last ? 1 : 0), line = next || error;
    ui.numbers.textContent = Array.from({length: count}, (_, i) => (i + 1 === next ? '\u25B8' : '') + (i + 1)).join('\n') + (last ? '\n\n' : '');
    // The end of the text is a line of its own. Without room for it, the text moves up when the
    // cursor goes there, and the numbers and the bar are then beside the wrong lines.
    ui.numbers.style.paddingBottom = ui.code.scrollWidth > ui.code.clientWidth ? '16px' : '';
    ui.marker.hidden = !line;
    ui.marker.classList.toggle('is-error', !next && Boolean(error));
    for (const {node, source} of looks) node.hidden = Boolean(line) || text() !== source || tried.has(source);
    stand(ui.marker, line);
    drawLoopButtons();
  }
  // Next round shows for a program with a loop, and Leave the loop while it is in one. The focus
  // does not go away with them.
  function drawLoopButtons() {
    const focused = document.activeElement;
    ui.round.hidden = !ui.step || ui.step.hidden || !jumpsBack(text());
    ui.leave.hidden = ui.restart.hidden || !rounds?.loop;
    if (focused?.hidden && [ui.round, ui.leave].includes(focused)) (ui.round.hidden ? ui.step : ui.round).focus({preventScroll: true});
  }
  // The registers that a loop uses. The table has a column for each.
  const columns = loop => watched().filter(name => !loop?.uses || loop.uses.has(name));
  // What the registers held each time that the first line of a loop was next. The columns are as wide as their numbers, so a wide table scrolls in its box.
  function drawRounds() {
    const loop = rounds?.shown, all = watched(), names = columns(loop);
    ui.rounds.hidden = !loop?.rows.length || !names.length;
    if (ui.rounds.hidden) return;
    const cell = (scope, text) => { const node = element(scope ? 'th' : 'td', '', text); if (scope) node.scope = scope; return node; };
    const row = cells => { const node = element('tr'); node.append(...cells); return node; };
    const table = element('table'), box = element('div', 'rounds-box'), title = element('h3', '', `Each time line ${loop.line} was next`), before = ui.rounds.querySelector('.rounds-box')?.scrollLeft ?? 0;
    title.id = 'rounds-title';
    table.setAttribute('aria-labelledby', title.id);
    table.append(row(['Round', ...names.map(name => `\`${name}\``)].map(text => cell('col', text))),
      ...loop.rows.map(({number, values}) => row([cell('row', String(number)), ...names.map(name => cell('', values[all.indexOf(name)]))])));
    box.append(table);
    ui.rounds.replaceChildren(title, ...(loop.count > loop.rows.length ? [element('p', 'small', `The last ${loop.rows.length} of ${loop.count} rounds.`)] : []), box);
    box.scrollLeft = before;
    fitRounds();
  }
  // The numbers in memory, for a page that shows them. `regs` are the registers at that moment.
  // Returns the rows.
  function drawMemory(bytes, regs) {
    const before = held;
    // Nothing comes back when the program broke off. The table of its last step stays.
    if (ui.memory && !wanted.length) ui.memory.hidden = true;
    if (!ui.memory || !bytes?.some(Boolean)) return [];
    held = bytes;
    const all = rows(wanted, bytes, before, OWN.map(name => [name, regs[REGISTER[name]]]));
    const cell = (text, name = 'td') => element(name, '', text), line = cells => { const node = element('tr'); node.append(...cells); return node; };
    const table = element('table'), box = element('div', 'rounds-box'), title = element('h3', '', 'Memory');
    title.id = 'memory-title';
    table.setAttribute('aria-labelledby', title.id);
    const letters = all.some(({letter}) => letter !== undefined);
    const heads = ['Address', 'Name', 'Holds', ...letters ? ['Letter'] : [], 'Register pointing here'].map(text => { const node = cell(text, 'th'); node.scope = 'col'; return node; });
    table.append(line(heads), ...all.map(({address, name, value, was, letter = '', here}) => {
      const holds = cell(''), points = cell('');
      // A long number may go on in a second line, so that the table is not too wide for a phone.
      for (const part of String(value).match(/.{1,10}/g)) holds.append(...holds.childNodes.length ? [element('wbr')] : [], part);
      // A line for each register, so that the table is not too wide for a phone.
      for (const {name, at} of here) { const each = element('div', '', `\`${name}\``); if (at !== address) each.append(element('span', 'small', ` at ${at}`)); points.append(each); }
      const node = line([cell(String(address)), cell(name && `\`${name}\``), holds, ...letters ? [cell(letter)] : [], points]);
      if (was !== undefined) { holds.append(element('span', 'was', `was ${was}`)); node.className = 'is-changed'; }
      return node;
    }));
    box.append(table);
    ui.memory.replaceChildren(title, box);
    ui.memory.hidden = false;
    fitRounds();
    return all;
  }
  // The instructions of the program that ran, for a page that shows them. The next one has the mark that its line has in the
  // program, and `pc` is its address. A line such as `la` has two rows, and the mark is at the first one that has not run.
  function drawInstructions(pc) {
    if (!ui.list) return;
    const cell = (text, name = 'td') => element(name, '', text), line = cells => { const node = element('tr'); node.append(...cells); return node; };
    const table = element('table'), box = element('div', 'rounds-box'), title = element('h3', '', 'What the processor gets');
    title.id = 'instructions-title';
    table.setAttribute('aria-labelledby', title.id);
    table.append(line(['Line', 'Address', 'Number', 'Instruction'].map(text => { const node = cell(text, 'th'); node.scope = 'col'; return node; })), ...instructions(code, form === 'distance').map(({address, line: from, number, text}) => {
      const is = address === pc, first = cell(''), node = line([first, cell(String(address)), cell(number), cell(text)]);
      if (is) { first.append(Object.assign(element('span'), {ariaHidden: 'true', textContent: '\u25B8'}), element('span', 'visually-hidden', 'Next: ')); node.className = 'is-next'; }
      first.append(String(from));
      return node;
    }));
    box.append(table);
    ui.list.replaceChildren(title, box);
    ui.list.hidden = false;
    fitRounds();
  }
  const fitRounds = () => { for (const part of [ui.rounds, ui.memory, ui.list]) { const box = part?.querySelector('.rounds-box'); if (box) fitBox(box, part.querySelector('h3').textContent); } };
  // What came of Next round or Leave the loop. `loop` is where it began, and `begins` the loop
  // whose next round begins now. A program with several loops needs to be told which one.
  function loopWords(far, loop, begins) {
    const which = ({line}) => rounds.several ? `the loop at line ${line}` : 'the loop', left = loop && !loop.inside, wait = PATIENCE / 1000;
    if (stopped) return 'You stopped the program.';
    if (far === 'leave' && !left && rounds.stuck?.count) {
      const {count} = rounds.shown = rounds.stuck;
      return `${which(rounds.shown).replace('t', 'T')} has not ended after ${count === 1 ? '1 round' : `${count} rounds`}, and it may never end.${columns(rounds.shown).length ? ' Look at the table: does a number move towards the end of the loop?' : ''}`;
    }
    if (left && far === 'leave') rounds.shown = loop;
    const words = [left && `${which(loop).replace('t', 'T')} has ended.`, begins && `Round ${begins.count} of ${which(begins)} begins.`].filter(Boolean);
    return words.join(' ') || `No new round has begun after ${wait} seconds. The program may go on for ever.`;
  }
  // `past`: the processor went on past the program, and what it did there is not the learner's.
  function drawRegisters(regs, changed = [], before = null, past = false) {
    if (!ui.registers) return;
    const value = (from, name) => String(signed(from[REGISTER[name]]));
    const names = watched();
    if (ui.registersBox) ui.registersBox.hidden = !names.length;
    ui.registers.replaceChildren(...names.map(name => {
      const cell = element('div', 'register' + (changed.includes(name) ? ' is-changed' : '')), dd = element('dd', '', regs ? value(regs, name) : '\u2013');
      if (hex && regs) dd.append(element('span', 'hex', '0x' + regs[REGISTER[name]].toString(16)));
      dd.append(element('span', 'was', changed.includes(name) ? `was ${before ? value(before, name) : 0}` : name === 'x0' ? 'always 0' : ''));
      cell.append(element('dt', '', name), dd);
      return cell;
    }));
    const others = regs ? OWN.filter(name => !names.includes(name) && regs[REGISTER[name]] !== 0n && (!past || new RegExp(`\\b${name}\\b`).test(text()))) : [];
    ui.others.hidden = !others.length;
    rich(ui.others, 'Also in use: ' + others.map(name => `\`${name}\` holds ${value(regs, name)}`).join(', '));
  }
  function drawOutput(result) {
    ui.box.hidden = !outputStays && !result?.out;
    ui.output.textContent = (result?.out ?? '') + (result?.cut ? '\n(Only the first part is shown.)' : '');
    ui.output.dataset.empty = !result || result.live ? 'Nothing yet.' : 'The program showed nothing.';
  }
  function drawExit(result) { if (ui.exit) ui.exit.textContent = result?.end ? result.end.status ?? 'none' : 'none yet'; }
  const stale = is => root.classList.toggle('is-stale', is);
  function clear() {
    next = error = 0; stepping = shown = failed = false; last = rounds = held = null; ran = undefined;
    ui.rounds.hidden = true;
    for (const table of [ui.memory, ui.list]) if (table) table.hidden = true;
    ui.restart.hidden = ui.problem.hidden = true;
    stale(false); drawRegisters(null); drawOutput(null); drawExit(null); drawEditor(); say('');
  }
  function problem(line, words, source, stage) {
    error = line;
    const nodes = !words ? [] : [...line || source ? [element('strong', '', lookAt(line))] : [], element('p', '', words)];
    if (source) {
      const details = document.createElement('details'), pre = document.createElement('pre');
      pre.textContent = source.replace(/\/work\//g, '').trim();
      details.append(element('summary', '', stage === 'link' ? "The linker's own words" : "The assembler's own words"), pre);
      nodes.push(details);
    }
    ui.problem.replaceChildren(...nodes);
    ui.problem.hidden = false;
    drawEditor();
  }
  // Another program comes into the editor. This one's results are kept, and come back with it.
  function swap(name, source) {
    kept.set(here, {source: text(), nodes: views.map(node => [node, [...node.childNodes], node.hidden]), box: ui.box.hidden, empty: ui.output.dataset.empty,
      stale: root.classList.contains('is-stale'), restart: ui.restart.hidden, builds, rounds, held, stepping, shown, next, error, last, ran, failed});
    const back = kept.get(here = name);
    ui.code.value = source;
    clear();
    if (!back || back.source !== source) return;
    ({rounds, held, stepping, shown, next, error, last, ran, failed} = back);
    for (const [node, nodes, hidden] of back.nodes) { node.replaceChildren(...nodes); node.hidden = hidden; }
    ui.box.hidden = back.box; ui.output.dataset.empty = back.empty; ui.restart.hidden = back.restart;
    stale(back.stale);
    // The machine has gone on to the other program, so this one cannot go on from its line.
    if (stepping && back.builds !== builds) {
      stepping = false; next = 0; ui.restart.hidden = true;
      say('Step starts this program again from its first line.');
    }
    drawEditor();
  }
  function setBusy(is) {
    busy = is;
    for (const button of [ui.run, ui.step, ui.restart, ui.round, ui.leave]) button?.setAttribute('aria-disabled', String(is));
    ui.code.readOnly = is;
    if (!is) {
      // The focus does not go away with Stop. It goes back to what was chosen before it.
      const focused = document.activeElement === ui.stop;
      ui.stop.hidden = true;
      if (focused) [chosen, ui.run, ui.step].find(button => button?.checkVisibility())?.focus({preventScroll: true});
    }
    on.busy?.();
  }

  // The program is not to run, or its build was cut off.
  function halted() {
    next = 0; stepping = false; ui.restart.hidden = true;
    if (shown) stale(true);
    missed = here;
    say('You stopped the program.');
    drawEditor();
    return 'stopped';
  }
  // Returns nothing when the program is built and may run, and otherwise what came instead.
  async function build(ask, stage) {
    if (stopped) return halted();
    if (built === text()) return;
    built = null;
    stage('Building\u2026', 'compiling');
    const source = text(), reply = await ask('build', {source});
    stage('Running\u2026', 'running');
    if (reply.ok) { built = source; builds++; code = reply.code; wanted = ui.memory ? places(reply.labels, kinds) : []; held = null; failed = false; return stopped ? halted() : undefined; }
    if (reply.stage === 'stopped') return halted();
    next = 0; stepping = false; ui.restart.hidden = true;
    if (shown) stale(true);
    failed = true;
    say('The program did not build, so nothing ran.');
    const help = buildHelp(source, reply), told = on.buildFailed?.(source, reply, help);
    problem(help.line, told ? '' : help.text, reply.out, reply.stage);
    return 'build-failed';
  }
  // What the program did stays on the page while the lesson checks it.
  function running() { ui.stop.hidden = false; if (!reported) say('Running.'); }
  let stopping, stopped = false;
  async function work(task) {
    if (busy) return;
    chosen = [ui.step, ui.restart, ui.round, ui.leave].find(button => button === document.activeElement) ?? ui.run;
    setBusy(true);
    stopped = false;
    // A machine that is ready at once needs no words.
    let waiting = '', long = false;
    reported = false;
    const slow = setTimeout(() => { long = true; if (waiting) say(waiting); else running(); }, 250);
    try {
      await onMachine(async (ask, stage) => {
        if (long) running();
        waiting = '';
        missed = null;
        ui.problem.hidden = true; error = 0;
        on.start?.();
        return task(ask, stage);
      }, (words, phase) => {
        if (phase !== 'starting') return;
        waiting = words;
        if (long) say(words);
      });
    } catch (reason) {
      built = null; stepping = false; missed = here;
      ui.restart.hidden = true; next = 0; drawEditor();
      say(reason.message);
    } finally {
      clearTimeout(slow);
      clearInterval(stopping);
      setBusy(between = false);
    }
  }
  function finished(result) {
    stepping = false; next = 0; ui.restart.hidden = true;
    ran = built;
    if (result.end.stopped || result.end.timeout) missed = here;
    const help = endHelp(result);
    drawExit(result);
    if (help) { say(result.end.stopped ? '' : 'The program did not end by itself.'); problem(help.line, help.text); return; }
    say(result.end.status ? `The program ended with exit status ${result.end.status}.` : 'The program ran to its end.');
    drawEditor();
  }
  // How the program ended, for the code runner. Nothing after a step that was not the last.
  const outcome = ({end}) => !end ? undefined : end.stopped ? 'stopped' : end.timeout ? 'timed-out' : end.status === 0 ? 'done' : 'program-failed';
  const run = () => work(async (ask, stage) => {
    const wrong = await build(ask, stage);
    if (wrong) return wrong;
    held = null;
    const result = await ask('run', {limit: 5000, memory: wanted.map(({label, length}) => ({label, length}))});
    shown = reported = true; tried.add(text()); stale(false);
    rounds = null; drawRounds(); drawInstructions();
    drawRegisters(result.regs, [], null, result.crash?.past); drawMemory(result.memory?.map(item => item?.bytes), result.regs); drawOutput(result); finished(result);
    await on.ended?.(result, ask);
    return outcome(result);
  });
  // The bytes of each place that the page shows. The program is between two instructions.
  async function memory(ask) {
    const all = [];
    for (const {address, length} of wanted) all.push((await ask('read', {address, length})).bytes);
    return all;
  }
  // The rest of the line that has just begun. Each instruction of a line has a higher address than
  // the one before it, so a line that jumps back to itself does not hold this up.
  async function lineEnd(ask, state) {
    const all = code.filter(({line}) => line === state.ran).map(({address}) => address), changed = new Set(state.changed);
    for (let at = all[0]; state.live && !stopped && all.includes(Number(state.pc)) && Number(state.pc) > at;) {
      at = Number(state.pc);
      state = await ask('step');
      for (const number of state.changed ?? []) changed.add(number);
    }
    return {...state, changed: [...changed]};
  }
  // The last lines that every program has (ENDING in content/system.mjs), when `line` is the first of them.
  const ending = line => closes && ['li a0, 0', 'li a7, 93', 'ecall'].every((words, i) => row(line + i) === words);
  // One line, or with `far` as many as it takes until a round begins or the loop is left.
  const step = (restart = false, far = '') => work(async (ask, stage) => {
    const again = restart || !stepping || built !== text();
    const wrong = await build(ask, stage);
    if (wrong) return wrong;
    if (stopped) return halted();
    if (again) rounds = follow(code, ({regs}) => watched().map(name => String(signed(regs[REGISTER[name]]))));
    const before = again ? null : last, changed = new Set(), start = performance.now();
    rounds.mark();
    let result, begins, loop = rounds.loop, first = again, late = false;
    // Stop only has to end this loop. The program is then still at its line, with its rounds.
    between = true;
    do {
      result = await ask('step', {restart: first});
      // There is nowhere to type yet, so a program that reads finds the end of its input.
      if (result.waiting) result = await ask('end');
      if (whole) result = await lineEnd(ask, result);
      if (first) { rounds.start(result); loop = rounds.loop; }
      first = false;
      begins = rounds.step(result);
      for (const number of result.changed ?? []) changed.add(number);
      // It waits at the start of a round, if one begins at all.
      late = performance.now() - start > PATIENCE * (far === 'leave' && !begins ? 1.1 : 1);
    } while (far && result.live && result.ran && !stopped && !late && !(loop && !loop.inside) && !(begins && far === 'round'));
    between = false;
    if (again) held = null;
    const bytes = result.live && result.regs ? await memory(ask) : null;
    // A lesson that does not teach the ending lets it run. The page keeps what the line before it did.
    const closing = result.live && result.ran && !stopped && ending(result.line) ? result.line : 0;
    let end = result;
    while (closing && end.live && !stopped) end = await ask('step');
    shown = reported = true; tried.add(text()); stale(false);
    const names = [...changed].filter(number => !far && !whole || !result.regs || result.regs[number] !== (before?.[number] ?? 0n)).map(number => NAME[number]);
    if (result.regs) { drawRegisters(result.regs, names, before, result.crash?.past || !result.ran); last = result.regs; }
    const stored = changes(bytes ? drawMemory(bytes, result.regs) : []);
    drawOutput(result);
    const words = far && result.live && result.ran ? loopWords(far, loop, begins) : stopped ? 'You stopped the program.' : '';
    drawRounds(); drawInstructions(result.live ? Number(result.pc) : undefined);
    if (closing && !end.live) {
      const seen = names.filter(name => !row(result.ran).endsWith('ecall') || watched().includes(name));
      finished(end);
      say(`Line ${result.ran} ran. ${[...seen.map(name => `Now \`${name}\` holds ${signed(result.regs[REGISTER[name]])}. `), stored].join('')}Then lines ${closing} to ${closing + 2} ended the program.`);
    } else if (result.live) {
      stepping = true; next = result.line;
      ui.restart.hidden = false;
      drawExit(null); drawEditor();
      // What a request gives back is not something that the line itself says.
      const go = next ? `Next is line ${next}: \`${row(next)}\`` : `There is no line after line ${result.ran}.`, asked = row(result.ran).endsWith('ecall'), seen = names.filter(name => !asked || watched().includes(name));
      say(!result.ran ? PAST : words ? `${words} ${go}` : `Line ${result.ran} ran. ${[...seen.map(name => `Now \`${name}\` holds ${signed(result.regs[REGISTER[name]])}. `), stored].join('') || (asked ? '' : 'No register changed. ')}` + go);
    } else {
      finished(result);
      if (result.end?.status !== undefined) say(`Line ${result.ran} ran, and the program ended${result.end.status ? ` with exit status ${result.end.status}` : ''}.`);
    }
    on.stepped?.(result);
    if (!end.live) await on.ended?.(end, ask);
    return outcome(end);
  });

  ui.run.addEventListener('click', run);
  ui.step?.addEventListener('click', () => step());
  ui.restart.addEventListener('click', () => step(true));
  ui.round.addEventListener('click', () => step(false, 'round'));
  ui.leave.addEventListener('click', () => step(false, 'leave'));
  // The machine can only stop what it is doing. A stop that comes between two requests is
  // remembered here, and the next one is not sent. It is also asked again until the run is over.
  ui.stop.addEventListener('click', () => { stopped = true; if (!between) interrupt(); clearInterval(stopping); stopping = setInterval(interrupt, 300); });
  ui.code.addEventListener('input', () => {
    stepping = false; ui.restart.hidden = ui.problem.hidden = true;
    next = error = 0;
    if (shown) { stale(true); say('You have changed the program. Run it to see what it does now.'); }
    drawEditor();
    on.edited?.();
  });
  onGone(() => {
    built = null; builds++;
    if (busy || !stepping) return;
    stepping = false; next = 0; ui.restart.hidden = true;
    say('The code runner has stopped. Step starts this program again from its first line.');
    drawEditor();
    on.busy?.();
  });
  new ResizeObserver(() => { drawEditor(); fitRounds(); }).observe(ui.code.parentElement);
  clear();
  return {
    get busy() { return busy; },
    // Between two instructions of the program in the editor.
    get live() { return stepping; },
    get ran() { return ran; },
    get failed() { return failed; },
    get missed() { return missed; },
    get result() { return ui.box.hidden ? ui.registers ?? ui.status : ui.box; },
    load(source, name = here) { here = name; kept.delete(name); missed = null; tried.delete(source); ui.code.value = source; clear(); },
    swap,
    forget() { kept.clear(); tried.clear(); missed = null; },
  };
}
