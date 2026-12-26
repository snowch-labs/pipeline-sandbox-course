// SPDX-License-Identifier: MIT
// Decides whether a program does what its goal asks. It reads results, never the
// text of the program, except to choose a hint. No page code, so tests can use it.
//
// The page runs the program as written, and then again with something changed:
//   start    every register but sp starts with another number. This finds a program
//            that works only because a register happened to hold 0;
//   again    the first time a register holds a number, the page puts another there, as
//            the lesson says. This finds an answer that was typed in, or worked out
//            from the wrong register.
// For a program with numbers in memory, the page can also put other numbers there before the
// program starts, or put the whole program at another address. `expect.memory` says what should
// be there when the program ends: {name: [number, ...]}, or a text, or numbers of another size.
// Where the changed register must also end with the new number, a second run changes
// the first register that gets the number, whichever it is. So a program may make a
// number in one register and copy it to another. Either run may show that it is right.
export const REGISTER = {zero: 0, ra: 1, sp: 2, gp: 3, tp: 4, t0: 5, t1: 6, t2: 7, s0: 8, s1: 9,
  ...Object.fromEntries(Array.from({length: 8}, (_, n) => ['a' + n, 10 + n])),
  ...Object.fromEntries(Array.from({length: 10}, (_, n) => ['s' + (n + 2), 18 + n])),
  t3: 28, t4: 29, t5: 30, t6: 31, ...Object.fromEntries(Array.from({length: 32}, (_, n) => ['x' + n, n]))};

export const signed = value => BigInt.asIntN(64, value);
export const shown = out => out.replace(/\n$/, '');
const code = source => source.replace(/#.*/g, '');
// A register that should hold the changed number at the end may get it from another one, so
// the page also changes the number wherever it is first seen. If the number should move
// somewhere else, only its own register counts: two numbers typed the other way round
// would pass if any register did.
const copies = again => Boolean(again.register) && String(again.expect[again.register]) === String(again.to);

// What a lesson says about memory, as bytes: a list of numbers has 8 bytes for each, {words: [...]} has 4,
// {bytes: [...]} has 1, and a text has a byte for each letter and a 0 at the end.
const inMemory = what => typeof what === 'string' ? new TextEncoder().encode(what + '\0') : what.bytes ? new Uint8Array(what.bytes) :
  new Uint8Array((what.words ? new Int32Array(what.words) : new BigInt64Array(what.map(BigInt))).buffer);

// What to ask the runtime for, in the order that verdict() reads it. The limit counts
// instructions, so an endless program ends at once, on a slow phone too.
export function trials(fix) {
  const list = [{}, {start: 1000}], memory = Object.keys(fix.expect.memory ?? {}).map(label => ({label, length: Math.max(...[fix, ...fix.again ?? []].map(({expect}) => inMemory(expect.memory[label]).length))}));
  for (const again of fix.again ?? []) {
    const {register, from, to, set, address} = again;
    if (!register) { list.push({...(set && {set: Object.entries(set).map(([label, numbers]) => ({label, bytes: inMemory(numbers)}))}), ...(address && {address})}); continue; }
    const change = {register, from, to};
    // Twice, for a program that puts the number there twice. Each change is made once.
    list.push({changes: [change, change]});
    if (copies(again)) list.push({changes: [{from, to}]});
  }
  return {trials: list, maxSteps: 20000, ...(memory.length && {memory})};
}

const wrongIn = (result, expect) => Object.keys(expect).filter(name => name in REGISTER)
  .filter(name => !result.regs || signed(result.regs[REGISTER[name]]) !== BigInt(expect[name]));
// The names in `expect.memory` whose numbers are not as they should be. The reply has them in the order
// in which trials() asked, which is the order of `all`.
// What stands after a short text does not count.
const same = (item, what) => { const should = inMemory(what); return item?.bytes?.length >= should.length && should.every((byte, i) => byte === item.bytes[i]); };
const misplaced = (result, expect, all) => Object.keys(all.memory ?? {}).filter((name, i) => !same(result.memory?.[i], expect.memory[name]));
const good = (result, expect, all) => Boolean(result.regs) && result.end.status === 0 && !wrongIn(result, expect).length && !misplaced(result, expect, all).length
  && (expect.out === undefined || shown(result.out) === expect.out);

const USUAL = {
  endless: 'The program did not end. Its last three lines should end the program. Put those three lines back as they were, and look for a line that sends the program round for ever.',
  crash: 'The program did not end as it should. Its last three lines end the program. Put those three lines back as they were.',
  status: 'The last three lines end the program, and one of those lines has changed. Put all three lines back as they were.',
  start: 'Nearly. Your program works only if a register holds 0 before you put anything in it. On another computer that register may hold another number.',
};

function hint(fix, phase, facts) {
  const {source = '', message = '', out = '', result, wrong = [], fails = []} = facts;
  const found = (fix.hints ?? []).find(item => item.phase === phase
    && (!item.message || new RegExp(item.message).test(message))
    && (!item.source || new RegExp(item.source).test(code(source)))
    && (item.out === undefined || new RegExp(item.out).test(out))
    && Object.entries(item.regs ?? {}).every(([name, value]) => result?.regs && signed(result.regs[REGISTER[name]]) === BigInt(value))
    && Object.entries(item.holds ?? {}).every(([name, numbers]) => same(result?.memory?.[Object.keys(fix.expect.memory).indexOf(name)], numbers))
    && (!item.wrong || item.wrong.some(name => wrong.includes(name)))
    && (!item.fails || [...item.fails].sort().join() === [...fails].sort().join()));
  return found;
}

// A hint for a program that was not built, or undefined. The assembler's own words
// still show, with the page's plain words for them.
export const buildHint = (fix, source, build) =>
  hint(fix, 'build', {source, message: build.messages.map(item => item.text).join('\n') + '\n' + build.out})?.text;

// What to say about an outcome of verdict(). A hint may have two texts: `text` points to the place, and
// `more` says plainly what to do there. The second one is for a learner who has been pointed to that place
// before. `told` is a Set that the page keeps. Hints that share the same `more` point to the same place.
export function advice(told, {text, more}) {
  if (!more) return text;
  if (told.has(more)) return more;
  told.add(more);
  return text;
}

// Returns {pass, phase, text}. `usual` is true when the text is not the lesson's own. `more` is the plainer
// text of a hint that has two. `output` is what Output should show, when the text is about that in general.
export function verdict(fix, source, results) {
  const [first, start, ...rest] = results;
  const fail = (phase, facts = {}) => {
    const own = hint(fix, phase, {source, result: first, ...facts});
    return {pass: false, phase, text: own?.text ?? USUAL[phase] ?? fix.general, usual: !own, more: own?.more,
      output: phase === 'output' && !own ? fix.expect.out : undefined};
  };
  if (first.end.stopped) return {pass: false, phase: 'stopped', text: 'The check was stopped.', usual: true};
  if (first.end.steps || first.end.timeout) return fail('endless');
  if (!first.regs || first.end.signal) return fail('crash');
  if (first.end.status !== 0) return fail('status');
  if (fix.expect.out !== undefined && shown(first.out) !== fix.expect.out) return fail('output', {out: shown(first.out)});
  const wrong = wrongIn(first, fix.expect);
  if (wrong.length) return fail('registers', {wrong});
  const places = misplaced(first, fix.expect, fix.expect);
  if (places.length) return fail('memory', {wrong: places});
  if (!good(start, fix.expect, fix.expect)) return fail('start');
  const fails = [];
  for (const again of fix.again ?? []) {
    const runs = [rest.shift()];
    if (copies(again)) runs.push(rest.shift());
    // A run in which the page could not change the number proves nothing.
    if (!runs.some(result => (result.changed > 0 || !again.register && !again.set) && good(result, again.expect, fix.expect))) fails.push(again.name);
  }
  if (fails.length) return fail('again', {fails});
  // Some right answers need another word than `pass`.
  return {pass: true, phase: 'pass', text: hint(fix, 'pass', {source})?.text ?? fix.pass};
}
