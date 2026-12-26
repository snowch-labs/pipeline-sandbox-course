// SPDX-License-Identifier: MIT
// What the Memory table shows: a row for each number that the program has given a name to, or
// that stands after one. A lesson says how to read each name: as numbers of 8 bytes, as `words`
// of 4 bytes, as `instructions` of 4 bytes, or as single `bytes`, `hex` bytes or `letters`, or with `false` not at all. It has no page code, so tests can use it.
const PLACES = 4, MOST = 32;
const signed = (view, at) => view.getBigInt64(at, true), one = (view, at) => view.getUint8(at);
const KIND = {
  numbers: {size: 8, read: signed},
  words: {size: 4, read: (view, at) => view.getInt32(at, true)},
  bytes: {size: 1, read: one}, letters: {size: 1, read: one},
  instructions: {size: 4, read: (view, at) => `0x${view.getUint32(at, true).toString(16).padStart(8, '0')}`},
  hex: {size: 1, read: (view, at) => `0x${one(view, at).toString(16).padStart(2, '0')}`},
};
const letter = number => number === 32 ? 'space' : number === 10 ? 'new line' : number > 32 && number < 127 ? `\`${String.fromCharCode(number)}\`` : '';

// The labels of a built program that name numbers in memory, as requests for their bytes. `kinds`
// has the kind for some names, or is `true` when the lesson has numbers of 8 bytes only.
export const places = (labels, kinds = true) => labels.filter(({section}) => section !== '.text')
  .map(({name, address, size}) => ({label: name, address, size, kind: kinds[name] ?? (kinds === true || size >= 8 ? 'numbers' : 'bytes')}))
  .filter(({kind, size}) => kind && size >= KIND[kind].size).slice(0, PLACES)
  .map(({size, ...place}) => ({...place, length: Math.min(size, MOST * KIND[place.kind].size)}));

// `held` has the bytes of each place, in the same order, and `before` those of the step before.
// `registers` are [name, number] pairs. A register points to a row when it holds the
// address of any byte in it. Only a row of `letters` has a `letter`, and it is empty for a number that is none.
export function rows(wanted, held, before, registers) {
  return wanted.flatMap(({label, address, kind}, i) => {
    const {size, read} = KIND[kind], value = (bytes, at) => read(new DataView(bytes.buffer, bytes.byteOffset, bytes.length), at);
    return Array.from({length: Math.floor((held[i]?.length ?? 0) / size)}, (_, n) => {
      const at = n * size, start = address + at, now = value(held[i], at), then = before?.[i] ? value(before[i], at) : undefined;
      return {address: start, name: n ? '' : label, value: now, was: then === now ? undefined : then, ...(kind === 'letters' && {letter: letter(now)}),
        here: registers.filter(([, number]) => number >= BigInt(start) && number < BigInt(start + size)).map(([name, number]) => ({name, at: Number(number)}))};
    });
  });
}

// What a line stored, in words. A line that changes many rows is not read out row by row.
export function changes(all) {
  const changed = all.filter(({was}) => was !== undefined);
  if (changed.length > 2) return `Now ${changed.length} rows of the Memory table have changed. `;
  return changed.map(({address, name, value, letter}) => `Now memory at ${name ? `\`${name}\`` : address} holds ${letter ? `${value}, the ${/^`[a-z]`$/i.test(letter) ? 'letter ' : letter.startsWith('`') ? 'character ' : ''}${letter}` : value}. `).join('');
}
