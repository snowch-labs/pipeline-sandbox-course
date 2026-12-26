// SPDX-License-Identifier: MIT
// What the table of instructions shows: a row for each instruction that the processor gets, with the
// line that it comes from, its address and its number. It has no page code, so tests can use it.

// The runtime's words for an instruction, in the form that the lessons use. `distance` shows a jump as
// far as it goes, and otherwise a jump to a label shows the name.
function words({address, text}, distance) {
  const [, op, rest = ''] = /^(\S+)\s*(.*)$/.exec(text), jump = /(^|,)([0-9a-f]+) <([^>]+)>$/.exec(rest);
  let parts = rest;
  if (jump) {
    const by = parseInt(jump[2], 16) - address, name = jump[3];
    parts = rest.slice(0, jump.index) + jump[1] + (distance || name.includes('+') ? `.${by < 0 ? '-' : '+'}${Math.abs(by)}` : name);
  }
  if (/^s(ll|rl|ra)iw?$/.test(op)) parts = parts.replace(/0x[0-9a-f]+$/, number => String(Number(number)));
  return `${op} ${parts.replace(/\bzero\b/g, 'x0').replace(/,/g, ', ')}`.trim();
}

// `code` is what a build gives. The runtime has no words for data between the instructions, or for a
// number that is no instruction. One of 2 bytes has four digits.
export const instructions = (code, distance = false) => code.map((item, i) => ({address: item.address, line: item.line,
  number: '0x' + item.word.toString(16).padStart(code[i + 1]?.address - item.address === 2 ? 4 : 8, '0'), text: /^\./.test(item.text) ? 'only a number' : words(item, distance)}));
