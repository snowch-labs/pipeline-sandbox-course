// THE TEST COPY ONLY: the panel of the trial. It lists the time of each build and what
// the early start of Linux did, in this browser only, and copies them as a report.
// The version of the course, set by copy.py. Each version has its own list of times.
const VERSION = '@VERSION@';
const RUNS = 'warm-try:trial-runs:' + VERSION, OFF = 'warm-try:trial-off';
const get = key => { try { return localStorage.getItem(key); } catch { return null; } };
const set = (key, value) => { try { localStorage.setItem(key, value); } catch { /* Then it lasts until the page closes. */ } };
const s = ms => (ms / 1000).toFixed(1) + ' s';
const events = [];
let runs = [], clicked = null, note = '', battery = null;
try { runs = JSON.parse(get(RUNS) ?? '[]'); } catch { runs = []; }

export const on = () => get(OFF) !== '1';
const words = {
  'not-saved': 'Linux is not saved on this device yet. Choose Build and run once, wait a minute, then reload the page.',
  'other-tab': 'Another tab has Linux. Close the other tab, then reload the page.',
  spared: 'No early start: the browser reports data saving or a low battery.',
  starting: 'Linux is starting early.',
  building: 'Linux builds its own tiny program.',
  done: 'The early start is done.',
  waited: 'Your build ended the tiny one.',
  restarted: 'The tiny build took too long, so Linux started again for your build.',
  refused: 'A file was not on this device, so the early start ended.',
  off: 'No early start in this visit.',
};
export function report(event, detail) {
  events.push([event, performance.now(), detail]);
  note = words[event] ?? event;
  show();
}

const box = document.createElement('details');
box.className = 'trial';
box.open = true;
box.innerHTML = `<summary>Trial: does an early start of Linux help?</summary>
<label><input type="checkbox" data-trial-on> Start Linux early (the page reloads)</label>
<p data-trial-note role="status"></p>
<p>Scroll the page in the first ten seconds, and note if the page sticks.</p>
<ol data-trial-list></ol>
<p><button type="button" class="button" data-trial-copy>Copy the report</button> <button type="button" class="button" data-trial-clear>Clear the list</button></p>
<textarea data-trial-text aria-label="The report" readonly rows="6" hidden></textarea>`;
document.querySelector('.copy-note').after(box);
const part = name => box.querySelector(`[data-trial-${name}]`);
part('on').checked = on();
part('on').addEventListener('change', event => { set(OFF, event.target.checked ? '0' : '1'); location.reload(); });

const line = run => `early start ${run.early ? 'on' : 'off'}${run.first ? '' : ', later build of the visit'}: ${s(run.took)} from your tap to the result. ` +
  `Tapped ${s(run.tapped)} after the page opened` + (run.did.length ? `. Early start: ${run.did.join(', ')}` : '');
function show() {
  part('note').textContent = on() ? note : 'The early start is off.';
  part('list').replaceChildren(...runs.map(run => Object.assign(document.createElement('li'), {textContent: line(run)})));
}
const text = () => ['C Foundry trial: early start of Linux, version ' + VERSION, new Date().toISOString(), navigator.userAgent,
  `Screen ${screen.width} x ${screen.height}, ${navigator.hardwareConcurrency ?? '?'} cores, memory ${navigator.deviceMemory ?? '?'} GB as the browser tells it`,
  'Battery now: ' + (battery ? Math.round(battery.level * 100) + ' %' + (battery.charging ? ', charging' : '') : 'the browser does not tell'),
  ...runs.map((run, at) => `${at + 1}. ${line(run)}${run.battery === undefined ? '' : `. Battery ${run.battery} %`}`),
  'This visit: ' + (events.map(([name, at, detail]) => `${name} ${s(at)}${detail ? ' ' + detail : ''}`).join(', ') || 'no early start')].join('\n');
part('copy').addEventListener('click', async event => {
  const area = part('text');
  area.value = text();
  area.hidden = false;
  try {
    await navigator.clipboard.writeText(area.value);
    event.target.textContent = 'Copied';
  } catch {
    area.select();
    event.target.textContent = 'Not copied. Copy the text below';
  }
  setTimeout(() => { event.target.textContent = 'Copy the report'; }, 3000);
});
part('clear').addEventListener('click', () => { runs = []; set(RUNS, '[]'); show(); });

export function attach(runner) {
  navigator.getBattery?.().then(found => { battery = found; }).catch(() => {});
  document.addEventListener('click', event => {
    const button = event.target.closest?.('[data-build]');
    if (button && button.getAttribute('aria-disabled') !== 'true') clicked = {at: performance.now(), did: events.map(([name, at]) => `${name} ${s(at)}`)};
  }, true);
  let builds = runner.completedRuns;
  runner.addEventListener('change', () => {
    if (runner.completedRuns === builds) return;
    const first = builds === 0;
    builds = runner.completedRuns;
    runs.push({early: on(), first, took: runner.lastRunMs, tapped: clicked?.at ?? 0, did: first ? clicked?.did ?? [] : [],
      ...(battery ? {battery: Math.round(battery.level * 100)} : {})});
    runs = runs.slice(-30);
    set(RUNS, JSON.stringify(runs));
    show();
  });
}
show();
