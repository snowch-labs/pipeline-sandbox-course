// SPDX-License-Identifier: MIT
// NEW in @lab-platform/shell: what the calculator works out, without a page.
// A number is kept as its bits, a BigInt from 0 to 2^size - 1, so that no answer
// is ever rounded.

export const SIZES = [8, 16, 32, 64];
export const mask = size => (1n << BigInt(size)) - 1n;
export const signed = (bits, size) => BigInt.asIntN(size, bits);
export const bitsIn = (bits, size, base) => bits.toString(base).toUpperCase().padStart(base === 16 ? size / 4 : size, '0').replace(/\B(?=(.{4})+$)/g, ' ');
const number = value => value.toLocaleString('en').replace('-', '−');

// How a number is shown, and typed.
export const READINGS = {unsigned: bits => number(bits), signed: (bits, size) => number(signed(bits, size)), hex: (bits, size) => bitsIn(bits, size, 16)};
export const SHIFTS = ['shl', 'shr', 'sar'];
export const OPERATIONS = {add: '+', sub: '−', and: 'AND', or: 'OR', xor: 'XOR', shl: '<<', shr: '>>', sar: '>> sign'};

// What the size did to an answer. A very long one is not written out.
const cut = (answer, size, then) => `${number(answer).length > 30 ? 'The answer' : number(answer)} does not fit in ${size} bits, so ${then}.`;
const misread = (whole, bits, size) => whole === signed(bits, size) ? '' : cut(whole, size, `the bits read as ${number(signed(bits, size))}`);
// {bits, notes}, or {error}. The notes are {unsigned, signed}, because an answer can be
// right in one reading and not in the other. An empty note says that the answer is right.
export function work(op, a, b, size) {
  const all = mask(size);
  if (SHIFTS.includes(op) && b >= BigInt(size)) return {error: `Shift by 0 to ${size - 1} places.`};
  if (op === 'add' || op === 'sub') {
    const sign = op === 'add' ? 1n : -1n, plain = a + sign * b, whole = signed(a, size) + sign * signed(b, size), bits = plain & all;
    return {bits, notes: {unsigned: plain === bits ? '' : cut(plain, size, `it wraps to ${number(bits)}`), signed: misread(whole, bits, size)}};
  }
  const bits = {and: () => a & b, or: () => a | b, xor: () => a ^ b, shl: () => a << b & all, shr: () => a >> b, sar: () => signed(a, size) >> b & all}[op]();
  if (op !== 'shl') return {bits, notes: {unsigned: '', signed: ''}};
  return {bits, notes: {unsigned: a << b === bits ? '' : 'Some 1 bits went out at the left and are lost.', signed: misread(signed(a, size) << b, bits, size)}};
}

// The carries of an addition, or the borrows of a subtraction. Bit n is the one that enters
// column n. The bit above the top column is the one that is lost.
export function carries(op, a, b, size) {
  if (op === 'add') return a ^ b ^ (a + b);
  const room = mask(size + 1);
  return a ^ b ^ (a - b & room);
}

// The calculator between two keys.
//   bits: the number shown.              left, op: what waits for the second number.
//   last: the last sum, {op, a, b, bits}. fresh: the next digit starts a new number.
//   turned: the sign key made the second number out of the first.
//   notes: of the last answer, as work gives them, for as long as that answer shows.
//   low: the byte whose bits show.       note: what the last key did, if it did not do what it says.
export const start = (size = 32, reading = 'unsigned') => ({size, reading, bits: 0n, left: null, op: null, last: null, fresh: true, turned: false, low: 0, note: '', notes: null});
const value = state => state.reading === 'signed' ? signed(state.bits, state.size) : state.bits;
const base = state => state.reading === 'hex' ? 16n : 10n;
// A changed number is no longer the answer of the last sum.
const changed = (state, bits) => ({...state, bits: bits & mask(state.size), fresh: false, turned: false, last: state.op ? state.last : null, note: '', notes: null});

function digit(state, key) {
  const add = BigInt('0x' + key);
  if (add >= base(state)) return state;
  const old = state.fresh ? 0n : value(state), next = old * base(state) + (old < 0n ? -add : add);
  const most = state.reading === 'signed' ? mask(state.size) >> 1n : mask(state.size), least = -(1n << BigInt(state.size - 1));
  if (next > most || next < least) return {...state, note: `One more digit does not fit in ${state.size} bits.`};
  return changed(state, next);
}
function equals(state) {
  if (!state.op) return state;
  const {op, left: a, bits: b, size} = state, answer = work(op, a, b, size);
  if (answer.error) return {...state, note: answer.error, fresh: true};
  return {...state, bits: answer.bits, left: null, op: null, last: {op, a, b, bits: answer.bits}, notes: answer.notes, fresh: true, turned: false};
}
// Keys: 0 to F, the names in OPERATIONS, equals, clear, sign and back.
export function press(state, key) {
  state = {...state, note: ''};
  if (/^[0-9A-F]$/.test(key)) return digit(state, key);
  if (Object.hasOwn(OPERATIONS, key)) {
    // Another operation in place of the one just chosen.
    if (state.op && state.fresh && !state.turned) return {...state, op: key};
    const done = equals(state);
    return done.op ? done : {...done, left: done.bits, op: key, last: null, fresh: true, turned: false};
  }
  if (key === 'equals') return equals(state);
  if (key === 'clear') return start(state.size, state.reading);
  // A minus sign shows only in the signed reading and leaves hex as it is.
  // After an operation the next digit still starts the second number.
  if (key === 'sign') {
    const own = {fresh: state.fresh, turned: state.fresh && Boolean(state.op)};
    if (state.reading === 'hex') return {...changed(state, -state.bits), ...own};
    const next = {...changed({...state, reading: 'signed'}, -state.bits), ...own};
    return {...next, note: misread(-value(state), next.bits, state.size)};
  }
  if (key === 'back') return changed(state, state.fresh ? 0n : value(state) / base(state));
  return state;
}
export const flip = (state, bit) => changed(state, state.bits ^ 1n << BigInt(bit));
export const read = (state, reading) => ({...state, reading});
export function resize(state, size) {
  // A signed number keeps its value in a larger size. A smaller size keeps the lowest bits.
  const fit = bits => (state.reading === 'signed' ? signed(bits, state.size) : bits) & mask(size);
  const same = bits => state.reading === 'signed' ? signed(fit(bits), size) === signed(bits, state.size) : fit(bits) === bits;
  const lost = !same(state.bits) || state.left !== null && !same(state.left);
  return {...state, size, bits: fit(state.bits), left: state.left === null ? null : fit(state.left), last: null, notes: null, low: Math.min(state.low, size / 8 - 1),
    note: lost ? `Only the lowest ${size} bits are kept.` : ''};
}

// What the learner should know now. Hexadecimal shows the same number as unsigned.
export const noteOf = state => state.note || (state.notes?.[state.reading === 'signed' ? 'signed' : 'unsigned'] ?? '');

// The line above the numbers: 240 + 16 =
export function sum(state) {
  const {last, op, left, size, reading} = state, tell = bits => READINGS[reading](bits, size);
  if (last) return `${tell(last.a)} ${OPERATIONS[last.op]} ${SHIFTS.includes(last.op) ? reading === 'hex' ? last.b.toString(16).toUpperCase() : number(last.b) : tell(last.b)} =`;
  return op ? `${tell(left)} ${OPERATIONS[op]}` : '';
}

// The last sum on paper, for eight columns: {columns, rows: [{name, kind, cells}], why}.
export function working(state) {
  const {last, low, size, reading} = state;
  if (!last) return null;
  const columns = [7, 6, 5, 4, 3, 2, 1, 0].map(bit => low * 8 + bit), {op, a, b, bits} = last;
  const tell = part => READINGS[reading](part, size), short = part => tell(part).length <= 9;
  const cells = from => columns.map(bit => String(from >> BigInt(bit) & 1n)), rows = [], adds = op === 'add', sums = adds || op === 'sub';
  let why = {
    add: 'A 1 in the Carry row comes from the column on its right, where the sum was 2 or 3.',
    sub: 'A 1 in the Borrow row means that the column on its right took 1 from this column.',
    and: 'A result bit is 1 where both bits are 1.',
    or: 'A result bit is 1 where at least one bit is 1.',
    xor: 'A result bit is 1 where the two bits differ.',
  }[op] ?? (b === 0n ? 'The bits move 0 places, so nothing changes.' : `Each bit moves ${b === 1n ? '1 place' : `${b} places`} to the ${op === 'shl' ? 'left' : 'right'}. ` +
    (op === 'sar' ? 'Copies of the leftmost bit fill the empty places.' : 'Zeros fill the empty places.'));
  if (sums) {
    const over = carries(op, a, b, size);
    rows.push({name: adds ? 'Carry' : 'Borrow', kind: 'carry', cells: cells(over).map(cell => cell === '1' ? cell : '')});
    if (over >> BigInt(size) & 1n) why += adds ? ` The carry out of bit ${size - 1} has no place, so it is lost.` : ` Bit ${size - 1} has to borrow too, but there is no column on its left.`;
  }
  rows.push({name: short(a) ? tell(a) : 'First', kind: '', cells: cells(a)});
  if (!SHIFTS.includes(op)) rows.push({name: `${OPERATIONS[op]} ${short(b) ? tell(b) : 'second'}`, kind: '', cells: cells(b)});
  rows.push({name: 'Result', kind: 'result', cells: cells(bits)});
  return {columns, rows, why};
}
