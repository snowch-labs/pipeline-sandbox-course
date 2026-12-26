// SPDX-License-Identifier: MIT
// NEW in @lab-platform/shell: the calculator over the lesson. calculator.mjs loads this
// file when the learner first opens the calculator, and calculator-math.mjs works out
// every answer. On a phone the calculator covers the lower part of the page. From 48rem it
// stands in a corner, and the lesson beside it still scrolls and works.
import {flip, noteOf, press, read, READINGS, resize, SIZES, start, sum, working} from './calculator-math.mjs';

const NAMES = {unsigned: 'Unsigned', signed: 'Signed', hex: 'Hex'};
const BACK = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5h11v14H9l-6-7zM12 9.5l5 5M17 9.5l-5 5"/></svg>';
const MOVE = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h15m-4-4 4 4-4 4M20 16H5m4-4-4 4 4 4"/></svg>';
const CLOSE = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="m5 5 14 14M19 5 5 19"/></svg>';
// [key, name for a screen reader, what stands on the key, classes], in rows of six columns.
const digit = key => [key, key, key, ''];
const KEYS = [
  digit('D'), digit('E'), digit('F'), ['and', 'And', 'AND', 'is-other'], ['shl', 'Shift left', '&lt;&lt;<small>left</small>', 'is-other'], ['back', 'Delete the last digit', BACK, 'is-other'],
  digit('A'), digit('B'), digit('C'), ['or', 'Or', 'OR', 'is-other'], ['shr', 'Shift right, fill with zeros', '&gt;&gt;<small>zeros</small>', 'is-other'], ['clear', 'All clear', 'AC', 'is-other'],
  digit('7'), digit('8'), digit('9'), ['xor', 'Exclusive or', 'XOR', 'is-other'], ['sar', 'Shift right, keep the sign', '&gt;&gt;<small>sign</small>', 'is-other'], ['sign', 'Change the sign', '±', 'is-other'],
  digit('4'), digit('5'), digit('6'), ['sub', 'Minus', '−', 'is-other is-wide'], digit('1'), digit('2'), digit('3'), ['add', 'Plus', '+', 'is-other is-wide'],
  ['0', '0', '0', 'is-wide'], ['equals', 'Equals', '=', 'is-wide is-equals'],
];
const TYPED = {'+': 'add', '-': 'sub', '&': 'and', '|': 'or', '^': 'xor', '<': 'shl', '>': 'shr', '=': 'equals', Enter: 'equals', Backspace: 'back', Delete: 'clear'};

export function createCalculator({button, side = 'right', document: doc = globalThis.document} = {}) {
  const panel = doc.createElement('dialog');
  panel.id = 'calculator'; panel.className = 'calc';
  panel.dataset.side = side;
  panel.setAttribute('aria-labelledby', 'calc-title');
  panel.innerHTML = `<div class="calc-top"><h2 id="calc-title" class="calc-hidden">Calculator</h2>
<div class="calc-sizes" role="group" aria-label="Size">${SIZES.map(size => `<button type="button" data-size="${size}" aria-label="${size} bits">${size}${size === 8 ? ' <small>bits</small>' : ''}</button>`).join('')}</div>
<button type="button" class="calc-close calc-other" data-other aria-label="Move to the other side" title="Move to the other side">${MOVE}</button><button type="button" class="calc-close" data-close aria-label="Close">${CLOSE}</button></div>
<div class="calc-two"><div class="calc-face"><p class="calc-sum" data-sum></p>
<div role="group" aria-label="Type the number as">${Object.entries(NAMES).map(([reading, name]) => `<button type="button" class="calc-read" data-reading="${reading}"><span>${name}</span> <b></b></button>`).join('')}</div>
<p class="calc-note" data-note></p>
<div class="calc-bar"><span data-range></span><button type="button" data-move="1" aria-label="Bits further left">◀</button><button type="button" data-move="-1" aria-label="Bits further right">▶</button><button type="button" class="calc-how" data-how></button></div>
<div class="calc-bits" role="group" aria-label="Bits">${'<button type="button" data-bit><small></small> <b></b></button>'.repeat(8)}</div></div>
<div class="calc-under"><div class="calc-keys" data-keys>${KEYS.map(([key, name, face, kind]) => `<button type="button" data-key="${key}" aria-label="${name}"${kind ? ` class="${kind}"` : ''}>${face}</button>`).join('')}</div>
<div class="calc-work" data-work tabindex="-1" hidden></div></div></div>
<p class="calc-hidden" data-heard role="status"></p>`;
  doc.body.append(panel);
  const $ = name => panel.querySelector(`[data-${name}]`), all = name => [...panel.querySelectorAll(`[data-${name}]`)];

  let state = start(), how = false;
  const number = () => panel.querySelector('.calc-read[aria-pressed=true]').focus({preventScroll: true});
  function show(tell = false) {
    const held = panel.contains(doc.activeElement) ? doc.activeElement : null;
    const {size, reading, bits, low} = state, sheet = how ? working(state) : null, columns = [7, 6, 5, 4, 3, 2, 1, 0].map(bit => low * 8 + bit);
    for (const node of all('size')) node.setAttribute('aria-pressed', String(Number(node.dataset.size) === size));
    $('sum').textContent = sum(state);
    for (const node of all('reading')) {
      const text = READINGS[node.dataset.reading](bits, size);
      node.setAttribute('aria-pressed', String(node.dataset.reading === reading));
      node.dataset.long = text.length > 22 ? '2' : text.length > 15 ? '1' : '0';
      // A long number may break after a comma.
      node.lastElementChild.replaceChildren(...text.split(/(?<=,)/).flatMap((part, at) => at ? [doc.createElement('wbr'), part] : [part]));
    }
    $('note').textContent = noteOf(state);
    $('range').textContent = `Bits ${columns[0]} to ${columns[7]}`;
    for (const node of all('move')) {
      node.hidden = size === 8;
      node.setAttribute('aria-disabled', String(Number(node.dataset.move) > 0 ? low >= size / 8 - 1 : low === 0));
    }
    for (const [at, node] of all('bit').entries()) {
      const on = bits >> BigInt(columns[at]) & 1n;
      node.dataset.bit = columns[at];
      node.setAttribute('aria-pressed', String(on === 1n));
      node.setAttribute('aria-label', `Bit ${columns[at]}`);
      node.firstElementChild.textContent = columns[at];
      node.lastElementChild.textContent = on;
    }
    for (const node of all('key')) {
      if (/^[A-F]$/.test(node.dataset.key)) node.disabled = reading !== 'hex';
      if (node.dataset.key.length === 3) node.setAttribute('aria-pressed', String(state.op === node.dataset.key));
    }
    $('how').hidden = !state.last;
    $('how').textContent = sheet ? 'Show keys' : 'Show working';
    $('work').hidden = !sheet;
    // The keys keep their room, so that the calculator does not change its height.
    $('keys').classList.toggle('is-away', Boolean(sheet));
    $('keys').inert = Boolean(sheet);
    $('work').replaceChildren(...sheet ? paper(sheet) : []);
    if (tell) $('heard').textContent = `${NAMES[reading]} ${READINGS[reading](bits, size)}. ${noteOf(state)}`.trim();
    // A part that went away does not take the focus with it.
    if (held && !held.getClientRects().length) number();
  }
  function paper({columns, rows, why}) {
    const make = (tag, text, props = {}) => Object.assign(doc.createElement(tag), {textContent: text}, props);
    const table = make('table', ''), head = make('tr', ''), body = make('tbody', ''), top = make('thead', '');
    head.append(make('th', 'Bit', {scope: 'col'}), ...columns.map(bit => make('th', bit, {scope: 'col'})));
    for (const {name, kind, cells} of rows) {
      const row = make('tr', '', {className: kind ? `is-${kind}` : ''});
      row.append(make('th', name, {scope: 'row'}), ...cells.map(cell => make('td', cell)));
      body.append(row);
    }
    top.append(head); table.append(top, body);
    return [table, make('p', why)];
  }
  const act = next => { state = next; how = false; show(true); };

  let pointer = '';
  panel.addEventListener('pointerdown', event => { pointer = event.pointerType; });
  panel.addEventListener('click', event => {
    // A tap beside the calculator, on the page behind it.
    if (event.target === panel) return close();
    const node = event.target.closest('button');
    if (!node || node.getAttribute('aria-disabled') === 'true') return;
    const {key, size, reading, bit, move} = node.dataset;
    // After a click on a key the learner may go on by typing, so Enter must not press that key
    // again. A finger has no Enter, and a screen reader on a phone keeps its place on the keys.
    if (key) { act(press(state, key)); if (event.detail && pointer === 'mouse') number(); }
    else if (size) act(resize(state, Number(size)));
    else if (reading) { state = read(state, reading); show(true); }
    else if (bit) act(flip(state, bit));
    else if (move) { state = {...state, low: state.low + Number(move)}; show(); }
    else if ('how' in node.dataset) { how = !how; show(); if (how) $('work').focus({preventScroll: true}); }
    else if ('other' in node.dataset) panel.dataset.side = panel.dataset.side === 'left' ? 'right' : 'left';
    else if ('close' in node.dataset) close();
  });
  panel.addEventListener('keydown', event => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key === 'Escape') { event.preventDefault(); return close(); }
    // Enter presses the button that has the focus. On the number and on the working it means equals.
    if (event.key === 'Enter' && !event.target.matches('.calc-read[aria-pressed=true], .calc-work')) return;
    const key = Object.hasOwn(TYPED, event.key) ? TYPED[event.key] : /^[0-9a-f]$/i.test(event.key) ? event.key.toUpperCase() : null;
    if (!key) return;
    event.preventDefault();
    act(press(state, key));
    number();
  });
  panel.addEventListener('close', () => button?.setAttribute('aria-expanded', String(panel.open)));

  const wide = globalThis.matchMedia('(min-width:48rem)');
  function open() {
    if (panel.open) return;
    show();
    if (wide.matches) panel.show(); else panel.showModal();
    button?.setAttribute('aria-expanded', 'true');
    number();
  }
  // A phone that is turned, or a window that changes its width.
  wide.addEventListener('change', () => {
    if (!panel.open) return;
    const held = doc.activeElement;
    panel.close();
    open();
    held?.focus({preventScroll: true});
  });
  function close() {
    if (!panel.open) return;
    panel.close();
    button?.focus({preventScroll: true});
  }
  return {open, close, toggle: () => panel.open ? close() : open()};
}
