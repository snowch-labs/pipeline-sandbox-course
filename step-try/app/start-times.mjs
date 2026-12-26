// SPDX-License-Identifier: MIT
// How long programs take to get ready on this device, from the last five page openings in
// this tab. README.md says what the times are for. Nothing is sent anywhere.
//
// An opening counts when the page's first start came from Run or Step, that run gave a
// result, and every file was on the device already. Then it has two times:
//   ready    from the start of the machine until it can take a program
//   result   from Run or Step to the result of that first run, as the code runner measures it
const MANY = 5;
export const middle = numbers => [...numbers].sort((a, b) => a - b)[numbers.length >> 1];

// `storage()` gives the tab's storage, and may throw. `changed()` hears of new times.
export function startTimes({runner, version, storage = () => sessionStorage, now = () => performance.now(), changed = () => {}}) {
  const place = `step-try:start-times:${version}`;
  const read = () => {
    let kept;
    try { kept = JSON.parse(storage().getItem(place)); } catch { /* It is not ours, or storage is refused. */ }
    const pairs = Array.isArray(kept?.pairs) ? kept.pairs.filter(pair => Array.isArray(pair) && pair.length === 2 && pair.every(Number.isFinite)) : [];
    return {started: kept?.started === true, pairs};
  };
  const write = kept => { try { storage().setItem(place, JSON.stringify(kept)); return true; } catch { return false; } };
  const allowed = write(read());
  let first = true, began = null, ready = null, here;
  runner.addEventListener('change', async () => {
    // The first run has ended. A program that did not build has no result.
    if (ready === null || runner.busy) return;
    const pair = [ready, runner.lastRunMs];
    ready = null;
    if (runner.completedRuns !== 1 || !await here()) return;
    write({started: true, pairs: [...read().pairs, pair].slice(-MANY)});
    changed();
  });
  return {
    starting() {
      began = first && !runner.job?.preparing ? now() : null;
      first = false;
      ready = null;
    },
    // `files` is how many of the runtime's files were on the device before the start, and
    // all() how many there are. It is asked after the first result, so it costs no time.
    // One may be missing: sw.js, which the browser keeps in its own way. Where nothing is
    // kept, `files` is undefined and nobody can tell. Then the first start of this version
    // in this tab is left out.
    ready(files, all) {
      const kept = read();
      if (began !== null) ready = now() - began;
      here = async () => files === undefined ? kept.started : files > 0 && await all().catch(() => Infinity) - files <= 1;
      began = null;
      write({...kept, started: true});
    },
    // Null when this browser does not keep the times.
    get said() {
      if (!allowed) return null;
      const {pairs} = read();
      return pairs.length < MANY ? {count: pairs.length, of: MANY} : {count: MANY, of: MANY, ready: middle(pairs.map(([ready]) => ready)), result: middle(pairs.map(([, result]) => result))};
    },
  };
}
// Rounded up, so a time over a limit never shows as the limit.
export const seconds = ms => `${(Math.ceil(ms / 100) / 10).toFixed(1)} s`;
