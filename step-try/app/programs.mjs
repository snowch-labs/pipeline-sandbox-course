// SPDX-License-Identifier: MIT
// The learner's own programs in the playground, kept in this browser under their names.
// A program is {id, name, source}. One that came from a lesson has the lesson's id in
// `from`, and a challenge has its id in `challenge`.
export const KEY = 'step-try:playground';
const EMPTY = {open: null, programs: [], done: []};

export function read() {
  try {
    const kept = JSON.parse(localStorage.getItem(KEY));
    const text = value => typeof value === 'string';
    return {open: kept.open ?? null, done: (kept.done ?? []).filter(text),
      programs: kept.programs.filter(item => text(item?.id) && text(item.name) && text(item.source))};
  } catch { return structuredClone(EMPTY); }
}
// Changes what is kept now, so that another tab's programs stay. False when the browser does not allow it.
export function change(act) {
  const kept = read();
  act(kept);
  try { localStorage.setItem(KEY, JSON.stringify(kept)); return true; } catch { return false; }
}
// The name, with a number after it if another program has it.
export function freeName(name, programs, id) {
  const taken = new Set(programs.filter(item => item.id !== id).map(item => item.name)), plain = name.replace(/ \(\d+\)$/, '');
  if (!taken.has(name)) return name;
  for (let n = 2; ; n++) if (!taken.has(`${plain} (${n})`)) return `${plain} (${n})`;
}
// The programs here and the ones from a file with work, as one record. None is lost: a program that
// is here in the same words stays one, and every other one comes in under a free name.
export function join(here, inFile) {
  const parse = text => { const kept = JSON.parse(text); if (!Array.isArray(kept.programs)) throw Error('No programs.'); return kept; };
  let mine, theirs;
  try { theirs = parse(inFile); } catch { return here; }
  try { mine = parse(here); } catch { return inFile; }
  const text = value => typeof value === 'string', own = mine.programs.filter(item => text(item?.source));
  let changed = false;
  for (const item of theirs.programs) {
    if (!(text(item?.id) && text(item.name) && text(item.source)) || own.some(({source}) => source === item.source)) continue;
    const added = {...item, name: freeName(item.name, own)};
    if (own.some(({id}) => id === item.id)) added.id = `${item.id}-${Date.now().toString(36)}-${own.length}`;
    // The page opens a challenge's own program by this mark, and the one that is here keeps it.
    if (own.some(({challenge}) => challenge && challenge === item.challenge)) delete added.challenge;
    mine.programs.push(added); own.push(added); changed = true;
  }
  const done = list => Array.isArray(list) ? list.filter(text) : [], more = done(theirs.done).filter(id => !done(mine.done).includes(id));
  if (!changed && !more.length) return here;
  return JSON.stringify({...mine, done: [...done(mine.done), ...more]});
}
export const fileName = name => (name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'program') + '.s';

// The way from a lesson to the playground. The program goes along in the address, so
// nothing of the lesson's own work is touched, and a new tab works too.
// `fixing` says that it is the program of a lesson's last step, whose goal goes along too.
export const address = (link, from, program, fixing) => link.getAttribute('href').split('#')[0] + '#' + new URLSearchParams({from, ...(fixing && {part: 'fix'}), program});
export function arrived(hash) {
  const said = new URLSearchParams(hash.slice(1)), from = said.get('from'), source = said.get('program');
  return from && source !== null ? {from, source, ...(said.get('part') === 'fix' && {part: 'fix'})} : null;
}
