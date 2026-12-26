// SPDX-License-Identifier: MIT
// The loops of a program. This knows nothing about the page, so a test can use it with the
// runtime alone.

// Whether a line of the source jumps back. This is known before the program is built.
export function jumpsBack(source) {
  const labels = new Set();
  for (const line of source.replace(/#.*/g, '').split(/[\n;]/)) {
    const [, label, code] = /^\s*(?:([\w.$]+)\s*:)?\s*(.*?)\s*$/.exec(line);
    if (label) labels.add(label);
    const to = /^(?:b\w+\s.*,|(?:j|tail)\s|jal\s+(?:x0|zero)\s*,)\s*([\w.$]+|\.\s*-.*)$/.exec(code)?.[1];
    if (labels.has(to) || /^(?:\d+b|\.|\.\s*-.*)$/.test(to)) return true;
  }
  return false;
}

// The loops of a built program. A loop is every instruction from which the program can come
// back to that same one. So its parts may stand anywhere, and code between them that leads
// away does not count. `first` is where the program comes in, and a round begins there. The
// loops inside are what still goes round without that instruction. A call comes back too,
// but it is not a loop.
export function loopsOf(code) {
  const after = new Map(code.map(({address}) => [address, []])), before = new Map(code.map(({address}) => [address, []]));
  const texts = new Map(code.map(({address, text}) => [address, text])), back = new Set(), loops = [];
  const join = (from, to) => { if (after.has(to)) { after.get(from).push(to); before.get(to).push(from); if (to <= from) back.add(to); } };
  code.forEach(({address, text}, i) => {
    // `tail` is two instructions: one puts a place near its own into a register, and the next jumps from there.
    const [, off, by] = /^jalr zero,(-?\d+)\((\w+)\)$/.exec(text) ?? [], [, on, far] = /^auipc (\w+),0x([0-9a-f]+)$/.exec(code[i - 1]?.text) ?? [];
    const to = on && on === by ? code[i - 1].address + (parseInt(far, 16) << 12) + Number(off) : parseInt(/^(?:b\w+ .*,|jal zero,)([0-9a-f]+) </.exec(text)?.[1], 16);
    if (to >= 0) join(address, to);
    if (code[i + 1] && !/^jalr? zero,/.test(text) && !exits(code, i)) join(address, code[i + 1].address);
  });
  const reach = (start, ways, within) => {
    const found = new Set([start]);
    for (const at of found) for (const to of ways.get(at)) if (within.has(to)) found.add(to);
    return found;
  };
  const find = within => {
    const seen = new Set();
    for (const start of back) {
      if (!within.has(start) || seen.has(start)) continue;
      const to = reach(start, after, within), from = reach(start, before, within), parts = [...to].filter(at => from.has(at)).sort((a, b) => a - b);
      parts.forEach(at => seen.add(at));
      if (parts.length === 1 && !after.get(start).includes(start)) continue;
      const inside = new Set(parts), first = parts.find(at => before.get(at).some(other => !inside.has(other))) ?? parts[0];
      const used = parts.map(at => texts.get(at)).join('\n');
      loops.push({first, holds: inside, line: code.find(({address}) => address === first).line,
        // The registers that it names. A call may use any of them.
        uses: /^jalr? (?!zero)/m.test(used) ? null : new Set(used.match(/\b(?:[ast]\d+|ra|sp|gp|tp)\b/g))});
      find(new Set(parts.filter(at => at !== first)));
    }
  };
  find(new Set(texts.keys()));
  return loops;
}
// Whether this is the request that ends the program. Nothing comes after it.
function exits(code, i) {
  if (code[i].text !== 'ecall') return false;
  while (i-- > 0 && !/^(?:jal|b)/.test(code[i].text)) if (/^\w+ a7,/.test(code[i].text)) return /^addi a7,zero,9[34]$/.test(code[i].text);
  return false;
}

const KEEP = 5;
// Follows one run of a program, step by step. Each loop knows how many rounds have begun, and
// what `values(state)` gave at the start of the last few. `shown` is the last loop to begin a round.
export function follow(code, values) {
  const loops = loopsOf(code).sort((a, b) => a.holds.size - b.holds.size).map(loop => ({...loop, inside: false, away: false, count: 0, seen: 0, rows: []}));
  const calls = new Set(code.filter(({text}) => /^jalr? (?!zero)/.test(text)).map(({address}) => address));
  let from = null;
  return {
    shown: null,
    several: loops.length > 1,
    // The smallest loop that the program is in now.
    get loop() { return loops.find(loop => loop.inside); },
    // Before Leave the loop: notes how many rounds each one has begun.
    mark() { for (const loop of loops) loop.seen = loop.count; },
    // The one that kept the program since then: the largest that has gone round again. The small
    // ones in it have ended each time. If none has, it is the one with the most rounds.
    get stuck() {
      const within = loops.filter(loop => loop.inside);
      return within.findLast(loop => loop.count > Math.max(1, loop.seen)) ?? within.sort((a, b) => b.count - a.count)[0];
    },
    // Before the state after the first step: the state at the program's start, which the runtime
    // does not give. A register that the first instruction changed held 0. A loop may begin there.
    start({ran, regs, changed = []}) {
      const first = code.find(({line}) => line === ran);
      if (first && regs) this.step({live: true, pc: first.address, regs: Array.from(regs, (value, i) => changed.includes(i) ? 0n : value)});
    },
    // Takes in the state after a step. Says which loop has begun a round, if one has.
    step(state) {
      const pc = Number(state.pc);
      let begins;
      for (const loop of loops) {
        if (state.live && loop.holds.has(pc)) {
          if (!loop.inside) Object.assign(loop, {inside: true, count: 0, seen: 0, rows: []});
          loop.away = false;
          if (pc !== loop.first) continue;
          loop.rows = [...loop.rows, {number: ++loop.count, values: values(state)}].slice(-KEEP);
          begins = this.shown = loop;
        } else if (state.live && loop.inside && (loop.away || calls.has(from))) loop.away = true;   // It called something, and comes back.
        else loop.inside = false;
      }
      from = pc;
      return begins;
    },
  };
}
