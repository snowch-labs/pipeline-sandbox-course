// SPDX-License-Identifier: MIT
// Plain words for a program that did not build or did not end well. No page code, so
// tests can use it. Text in `backticks` is shown as code.
import {REGISTER} from './check.mjs';

const NUMBER = /^[-+]?(0x[0-9a-f]+|0b[01]+|\d+)$/i;
// Characters that a phone keyboard or a copied document puts in place of plain ones.
const ODD = {'\u2212': 'a minus sign', '\u2013': 'a minus sign', '\u2014': 'a minus sign', '\u201c': 'a quotation mark', '\u201d': 'a quotation mark',
  '\u2018': 'a quotation mark', '\u2019': 'a quotation mark', '\u00a0': 'a space', '\u202f': 'a space', '\uff0c': 'a comma', '\u201a': 'a comma', '\u060c': 'a comma'};
const TEXT = /"(?:[^"\\]|\\.)*"/g;
// A line without its comment, and with every text in quotation marks emptied.
const plain = row => row.replace(TEXT, '""').replace(/#.*/, '');

// The first thing to look at after a failed build: {line, text}. Line 0 is the whole
// program. The page shows the assembler's own words under it.
export function buildHelp(source, build) {
  const rows = source.split('\n').map(plain);
  const first = build.messages.find(item => item.kind !== 'warning');
  if (build.stage === 'size') return {line: 0, text: 'The program is too long for this page. Make the program shorter.'};
  if (build.stage === 'memory') return {line: 0, text: 'The program is too large to build here. Make the program smaller.'};
  // A lost quotation mark makes the assembler read on to the end of the program, so
  // its own message is about something else.
  const open = rows.findIndex(row => row.replace(/""/g, '').includes('"'));
  if (open >= 0) return {line: open + 1, text: 'One quotation mark is missing on this line. The text needs a quotation mark before it and another after it.'};
  if (build.stage === 'link') {
    if (/_start' not defined/.test(build.out)) {
      const label = rows.findIndex(row => /^\s*_start\s*:/.test(row));
      if (label >= 0) return {line: label + 1, text: 'The label is here, but the tools that build the program cannot find it. A line above the label has to say `.globl` and then the name of the label.'};
      return {line: 0, text: 'The computer does not know where to begin. The label `_start` has to stand above the first instruction, with a colon after it.'};
    }
    const name = /undefined reference to `(.+?)'/.exec(first?.text ?? '')?.[1];
    if (name in REGISTER) return {line: first.line, text: `This line uses the register \`${name}\` as if it were the name of a place in memory. To load from the address in \`${name}\` write a 0 and then \`${name}\` in round brackets.`};
    if (name) return {line: first.line, text: `This line uses the name \`${name}\` but nothing in the program has that name. Check the spelling.`};
    return {line: first?.line ?? 0, text: 'The assembler could read every line, but the parts do not fit together.'};
  }
  if (!first) return {line: 0, text: 'The assembler could not read the program.'};
  const {line} = first, code = rows[line - 1] ?? '';
  const odd = [...code].find(char => ODD[char]);
  if (odd) return {line, text: `This line has a character that only looks like ${ODD[odd]}. Delete that character and type it again. Some keyboards change a character as you type.`};
  if (code.includes('//')) return {line, text: 'A comment starts with `#` here, not with two slashes.'};
  const strange = [...code].find(char => char.charCodeAt(0) > 126);
  if (strange) return {line, text: `The assembler cannot read the character \`${strange}\` on this line. Delete that character.`};
  const op = /^\s*(?:[\w.$]+:\s*)?(\S+)/.exec(code)?.[1] ?? '';
  // A number that stands for an instruction. The assembler's own words are about its length.
  if (op === '.insn') return {line, text: /^value conflicts/.test(first.text) ? 'This number cannot be an instruction of 4 bytes. After `.insn` write 0x and then all eight digits, and compare each digit.' :
    'After `.insn` the assembler needs one number: 0x and then eight digits, with no space between them.'};
  if (/^unrecognized opcode/.test(first.text)) {
    if (/^[_a-z]\w*$/i.test(op) && code.trim() === op && rows.some(row => new RegExp(`\\.globl\\s+${op}\\b`).test(row))) return {line, text: 'A label ends with a colon. Put a colon after the name on this line.'};
    return {line, text: `The assembler does not know \`${op}\` on this line. Check the spelling, and put a space after the name of the instruction.`};
  }
  if (/improper shift amount/i.test(first.text)) return {line, text: `A shift moves the bits by 0 to ${/w$/.test(op) ? 31 : 63} places. Change the number after \`${op}\` on this line.`};
  if (/^illegal operands|requires absolute expression/.test(first.text)) return {line, text: operands(op.toLowerCase(), code, rows)};
  if (/already defined/.test(first.text)) return {line, text: 'The program has the label on this line twice. A label can mark only one place.'};
  if (/unknown pseudo-op/.test(first.text)) return {line, text: `The assembler does not know \`${op}\` on this line. Check the spelling.`};
  if (/^junk at end of line/.test(first.text) && /\.(ascii|asciz|string)\b/.test(code)) return {line, text: 'The text on this line needs one quotation mark before it and one after it, and none inside.'};
  if (/^junk/.test(first.text) && /\.(byte|half|word|dword|quad)\b/.test(code)) return {line, text: 'The assembler cannot read all the numbers on this line. Write only numbers, with a comma between two of them.'};
  if (/^lui expression not in range/.test(first.text)) return {line, text: `The number after \`${op}\` has to be from 0 to 1048575, because it has 20 bits.`};
  if (/^unsupported large constant/.test(first.text)) return {line, text: 'The number on this line needs more than 64 bits, and a register has only 64.'};
  if (/^bad expression|^junk/.test(first.text)) return {line, text: 'There is something extra or misspelt on this line.'};
  return {line, text: 'The assembler could not read this line.'};
}

const all = (shape, ...names) => Object.fromEntries(names.map(name => [name, shape]));
const SMALL = ['addi', 'addiw', 'andi', 'ori', 'xori', 'slti', 'sltiu'];
const SHAPE = {
  ...all(['register', 'register', 'number'], ...SMALL, 'slli', 'srli', 'srai'),
  ...all(['register', 'register', 'register'], 'add', 'addw', 'sub', 'subw', 'and', 'or', 'xor', 'slt', 'sltu', 'sgt', 'sgtu', 'sll', 'srl', 'sra',
    'mul', 'mulw', 'mulh', 'mulhu', 'mulhsu', 'div', 'divu', 'rem', 'remu', 'divw', 'divuw', 'remw', 'remuw'),
  ...all(['register', 'register', 'name'], 'beq', 'bne', 'blt', 'bge', 'bltu', 'bgeu', 'bgt', 'ble', 'bgtu', 'bleu'),
  ...all(['register', 'register'], 'not', 'neg'), jr: ['register'],
  li: ['register', 'number'], lui: ['register', 'number'], auipc: ['register', 'number'], mv: ['register', 'register'], la: ['register', 'name'],
};
// A load or a store: a register, and then the place in memory.
const MOVES = ['lb', 'lbu', 'lh', 'lhu', 'lw', 'lwu', 'ld', 'sb', 'sh', 'sw', 'sd'];
const LETTER = 'For the number of a letter, write that one letter with a single quotation mark on each side.';
const NEEDS = {
  'register register number': 'two registers and then a number', 'register register register': 'three registers',
  'register register name': 'two registers and then the name of a label', 'register number': 'a register and then a number',
  'register register': 'two registers', 'register name': 'a register and then the name of a label', 'register place': 'a register, a comma, a number and then a register in round brackets', register: 'one register',
};
function operands(op, code, rows) {
  const shape = MOVES.includes(op) ? ['register', 'place'] : SHAPE[op];
  if (!shape) return `The assembler knows \`${op}\` but not what follows it. Check the registers, the numbers and the commas.`;
  // A space or a comma between single quotation marks is a number, and not a part of the line.
  const parts = code.replace(/^\s*(?:[\w.$]+:\s*)?\S+/, '').replace(/'[ ,]'/g, "'x'").split(',').map(part => part.trim());
  const needs = `After \`${op}\` the assembler needs ${NEEDS[shape.join(' ')]}.`;
  // What is wrong with a part that should be a register.
  const noRegister = (part, lower = part.toLowerCase()) => {
    if (lower in REGISTER) return `Write the names of registers in small letters: \`${lower}\` and not \`${part}\` here.`;
    if (lower === 'xo') return 'There is a letter O in this line where a zero should be. The register is `x0` with a zero.';
    if (NUMBER.test(part) || /['"]/.test(part)) return `${needs} There is a number where a register should be.`;
    if (part.includes('(')) return `${needs} Only a load or a store can use brackets. Load the number into a register first.`;
    if (rows.some(row => row.trim().startsWith(`${part}:`))) return `${needs} The name \`${part}\` marks a place in the program, and it is not a register.`;
    return `The assembler does not know a register called \`${part}\` here. Check the spelling.`;
  };
  if (MOVES.includes(op)) {
    const [first, place = ''] = parts, [, before, inside] = /^(.*?)\s*\(\s*([\w.$]+)\s*\)$/.exec(place) ?? [];
    if (parts.length === 1 && /^\w+\s+\S/.test(first)) return `${needs} Put a comma after the first register.`;
    if (first.includes('(')) return `${needs} The part with the brackets comes after the comma.`;
    if (!first && parts.length > 1) return `${needs} The first register is missing.`;
    if (first && !(first in REGISTER)) return noRegister(first);
    if (inside && !(inside in REGISTER)) return noRegister(inside);
    if (inside && parts.length > 2) return `${needs} There is too much here.`;
    if (before in REGISTER) return `${needs} There is a register where the number should be.`;
    if (NUMBER.test(before) && (Number(before) > 2047 || Number(before) < -2048)) return `${needs} The number has to be from -2048 to 2047.`;
    if (/^[A-Za-z_]/.test(before ?? '')) return `${needs} There is a name where the number should be.`;
    return `${needs} ${/\(\s*\)|\([^)]*$/.test(code) || !/\(/.test(code) ? 'The brackets go around the register that holds the address.' : 'Only a register goes in the brackets, and nothing comes after the brackets.'}`;
  }
  if (parts.length > shape.length) return `${needs} There is too much here.`;
  if (parts.length < shape.length || parts.some(part => part === '' || /\s/.test(part))) return `${needs} Put a comma after each part except the last.`;
  for (const [i, kind] of shape.entries()) {
    const part = parts[i];
    if (kind === 'register' && !(part in REGISTER)) return noRegister(part);
    if (kind === 'number') {
      if (part in REGISTER) return `${needs} There is a register where the number should be.`;
      if (SMALL.includes(op) && NUMBER.test(part) && (Number(part) > 2047 || Number(part) < -2048)) return `The number after \`${op}\` has to be from -2048 to 2047.`;
      if (op === 'li' && rows.some(row => new RegExp(`^\\s*${part.replace(/[^\w]/g, '')}\\s*:`).test(row))) return `The name \`${part}\` stands for an address, and \`li\` cannot find out what that address is. Use \`la\` to put the address in a register.`;
      if (/['"]/.test(part)) return LETTER;
      if (!NUMBER.test(part)) return /^[_a-z.]\w*$/i.test(part) && !rows.some(row => new RegExp(`^\\s*(${part}\\s*:|\\.equ\\s+${part}\\b)`).test(row))
        ? `Nothing in the program says what \`${part}\` is. ${part.length === 1 ? LETTER : 'Check the spelling, or write a number.'}` : 'The assembler could not work out the number on this line. Look at the lines that the number depends on.';
    }
  }
  return `The assembler knows \`${op}\` but not what follows it. Check the registers, the numbers and the commas.`;
}

// A step outside the program. Line 0 is no line of it.
export const PAST = 'The processor went on past the last line. What the processor runs now is not part of your program.';

// How a program ended, when it did not end well: {line, text}, or null when it did.
export function endHelp({end, crash}) {
  if (!end || end.status !== undefined) return null;
  if (end.stopped) return {line: 0, text: 'You stopped the program.'};
  if (end.memory) return {line: 0, text: 'The program used more memory than this small computer has, so the system stopped the program.'};
  if (end.timeout) return {line: 0, text: 'The program was still running after 5 seconds, so it was stopped.'};
  // The program starts at 0x10000 and is small. Far from there, only a jump can have brought it.
  if (crash?.past && (crash.address < 0x10000 || crash.address >= 0x200000)) return {line: 0, text: `The program jumped to address ${crash.address}, where it has no instruction. So the system stopped the program.`};
  if (crash?.past) return {line: 0, text: 'The program ran past its last line and never asked the system to end it. So the system stopped the program.'};
  const line = crash?.line ?? 0, here = line ? 'This line' : 'An instruction';
  if (end.signal === 11 || end.signal === 7) return {line, text: `${here} used a part of memory that the program may not use, so the system stopped the program.`};
  if (end.signal === 5) return {line, text: `${here} asks for a debugger, and there is none here, so the program ended.`};
  if (end.signal === 4) return {line, text: `${line ? 'This line is' : 'The program used'} an instruction that this processor does not have, so the system stopped the program.`};
  return {line, text: `${here} caused a fault, so the system stopped the program.`};
}
