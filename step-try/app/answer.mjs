// SPDX-License-Identifier: MIT
// The answer that a learner can ask for after some wrong tries. No page code, so tests can use it.
export const TRIES = 3;
const OPEN = /^\s*# (Your code|Write your program) here$/m;

// The program to mend with the answer in it.
export const solved = ({program, solution}) => solution.change.reduce((text, [from, to]) => text.replace(from, () => to), program);

// {lead, code}: the lines to change, and where they go. Where the learner writes the lines, it is a whole program.
export function answerTo(fix) {
  const whole = solved(fix);
  if (OPEN.test(fix.program)) return {lead: 'This is one program that passes. Other programs can pass too.', code: whole.trimEnd().replace(/\n{3,}/g, '\n\n')};
  const old = fix.program.split('\n'), now = whole.split('\n');
  let start = 0, end = 0;
  while (old[start] === now[start]) start++;
  while (end < Math.min(old.length, now.length) - start && old.at(-1 - end) === now.at(-1 - end)) end++;
  const from = start + 1, to = old.length - end, lines = now.slice(start, now.length - end);
  const these = lines.length === 1 ? 'this line goes' : 'these lines go';
  const place = to === from ? `line ${from}` : `lines ${from} ${to === from + 1 ? 'and' : 'to'} ${to}`;
  const where = to < from ? `${these} after line ${start}` : lines.length === to - start ? `${place} should be` : `${these} in place of ${place}`;
  return {lead: `In the program you were given, ${where}:`, code: lines.join('\n')};
}

// The wrong tries of one program: {misses, tried}, with the program of the last one in `tried`.
// A program that has not changed since then, or since it was given, is no new try.
export function missed({misses = 0, tried}, source, given) {
  const same = source.trimEnd() === (tried ?? given).trimEnd();
  return same ? {misses, tried} : {misses: misses + 1, tried: source};
}
