// SPDX-License-Identifier: MIT
// The page's link to the machine that runs programs. Nothing else knows where it is or
// how it answers. runtime.json names the released runtime, or none. The shared code
// runner owns the machine: it starts it at the first run, shows the introduction with
// the warnings and the source links, and stops it when nobody uses it.
import {machineBackend} from './shell/backends.mjs';
import {defaultText, mountCodeRunner} from './shell/code-runner-host.mjs';
import {checkPin, openRuntimeFrame} from './shell/runtime-frame.mjs';
import {preferenceKeys} from './shell/code-runner-settings.mjs';
import {seconds, startTimes} from './start-times.mjs';

const root = new URL('../', import.meta.url), client = {};
const TITLE = 'The machine that runs your programs';
let pin, runner, frame, early, times;

// The pinned runtime, or null when there is none yet.
export const available = () => pin ??= fetch(new URL('runtime.json', root), {cache: 'no-cache'})
  .then(reply => reply.ok ? reply.json() : null).then(data => checkPin(data, location.origin)).catch(() => null)
  // A file that did not arrive is asked for again the next time.
  .then(found => { if (!found) pin = null; return found; });

// None of these is about the learner's program. A program that does not build is an answer, not a failure.
const WORDS = {
  network: 'The part that runs programs did not arrive. Check your connection, and then try again.',
  'offline-missing': 'You are offline, and the part that runs programs is not on this device yet. Connect to the internet, and then try again.',
  'frame-load': 'The part that runs programs did not load. Check your connection, and then try again.',
  withdrawn: 'This version of the part that runs programs was withdrawn, so programs cannot run here now. You can still read the lessons.',
  damaged: 'The copy on this device of the part that runs programs is damaged, so programs cannot run here now.',
  crash: 'The machine that runs your programs broke down. Your program is kept. Try again.',
  'not-started': 'The machine that runs your programs has stopped. Your program is kept. Try again.',
};
const OTHER = 'Something went wrong on this page, not in your program. Load the page again.';
// The words stand beside the program, where the learner can try again. So the shared
// dialog that offers to load the page again is not needed.
const plain = error => Object.assign(Error(WORDS[error.detail?.frameCode ?? error.code] ?? OTHER), {reload: false, cause: error});
const READY = 'Getting ready\u2026';

// `open` gives the runtime's frame, connected, and `times` hears of each start.
export function machine(open, times) {
  let asked = false, running = false, quiet, frame;
  return {
    async boot({stage, crash}) {
      try {
        times?.starting();
        frame = await open();
        quiet = frame.onEvent(({event, state}) => {
          if (event === 'network' && !running) stage(state === 'waiting' ? 'The network is slow. Still trying\u2026' : READY, 'starting');
          if (event === 'crash' && running) { running = false; crash(Error(WORDS.crash)); }
        });
        asked = true;
        // Asked before the start, so it also says how many files were here already.
        const hello = frame.call('hello');
        hello.catch(() => { /* The start says why. */ });
        await frame.call('start', {}, (done, all) => stage(`${READY} ${Math.min(99, Math.round(done / all * 100))}%`, 'starting'));
        const {features, storage, keep, kept} = await hello;
        if (!['assembly', 'interrupt', 'memory'].every(name => features?.includes(name))) throw Error('This runtime cannot do what the lessons need.');
        running = true;
        times?.ready(storage && keep ? kept?.files ?? 0 : undefined, async () => (await frame.call('usage')).total.files);
      } catch (error) { throw plain(error); }
    },
    async exec({task}, {stage}) {
      try { return {outcome: await task((name, data = {}) => frame.call(name, data), stage)}; } catch (error) { throw plain(error); }
    },
    async destroy() {
      quiet?.();
      running = false;
      if (asked) await frame.call('stop').catch(() => { /* It has ended already. */ });
    },
  };
}
// The page's one frame. Opening it starts nothing.
export const openFrame = async () => { const {runtime_url} = await available(); return frame ??= openRuntimeFrame(runtime_url, {title: TITLE}); };
// The frame for a run, connected. One that was opened early may hang, or be about to fail,
// because the connection was bad at that time. The learner does not wait for it: the run
// drops it and opens a fresh one. Two at once would not do, because a browser can hold
// back a second request for a file until the first one ends.
const PATIENCE = 3500;
async function connect() {
  const opened = await openFrame(), first = opened === early;
  early = null;
  if (first && !opened.isReady) {
    const over = Symbol(), state = await Promise.race([opened.ready.catch(() => {}), new Promise(done => setTimeout(done, PATIENCE, over))]);
    if (state === over) {
      frame = opened.another();
      frame.frame.title = TITLE;
      opened.close();
    }
  }
  await frame.retry();
  return frame;
}

// What each source file of the runtime is, by the start of its name.
const SOURCES = {'runtime-riscv-source': 'The runtime\u2019s own source', 'BUILD.md': 'How to build the runtime', 'gcc-objects': 'The parts of GCC in the runtime',
  tinyemu: 'Source of the emulator', linux: 'Source of Linux', busybox: 'Source of BusyBox', binutils: 'Source of the assembler and linker', musl: 'Source of the C library',
  gcc: 'Source of GCC', emscripten: 'Source of the compiler for the emulator'};
export const label = file => SOURCES[Object.keys(SOURCES).find(start => file.startsWith(start))];
export const labels = () => Object.fromEntries([...document.querySelectorAll('.source-files a')].map(link => link.textContent.trim()).filter(label).map(file => [file, label(file)]));

// The learner has closed the introduction, which holds the warnings.
export const introduced = () => { try { return localStorage.getItem(preferenceKeys(NAMES).intro) === '1'; } catch { return false; } };
// Stops the machine, on a page that has one.
export const release = () => runner?.release();
export const NAMES = {appId: 'step-try', introVersion: 1};
// Opens the runtime's frame while the learner reads, so that the first run waits for less.
// This starts no machine, and it fetches none of the machine's files. Nothing at all is
// fetched until the learner has closed the introduction, which holds the warnings.
function openEarly() {
  if (!introduced()) return;
  const quiet = globalThis.requestIdleCallback ?? (act => setTimeout(act, 200));
  // A frame that does not come is opened again at the first run, which then says why.
  quiet(() => openFrame().then(opened => early = opened).catch(() => {}));
}

const AGAIN = 'Run or Step starts the code runner again.';
// Puts Code runner in the header. Raise introVersion when the introduction says something new that everyone must see.
// `place` is what the page is called.
export function mountRunner(place = 'lesson') {
  const here = words => typeof words === 'string' ? words.replaceAll('the lesson', `the ${place}`) : words;
  runner = mountCodeRunner({
    ...NAMES, headerTargets: ['header .header-actions'], timeoutMs: 360_000, sources: {labels: labels()},
    createBackend: machineBackend(() => machine(connect, times), {stages: {booting: READY}}),
    text: {
      recoveryPlace: place, introBack: `Back to ${place}`,
      memoryLabel: 'Memory in use', timeLabel: 'Last successful run',
      measureNote: 'The runtime does not report its memory yet. The time is from Run or Step to the result of the last program that ran to its end. It includes getting ready.',
      timeoutHelp: 'The code runner stops after this time without a run, and frees its memory. Each page starts the code runner again. Your choice is saved in this browser.',
      stopNote: 'Your programs are kept.',
      introPurpose: 'A small RISC-V computer runs your programs. That computer is made of software, and it is called the guest. The guest uses the processor and memory of your device.',
      introPolicy: name => `The guest stops after <span data-intro-minutes></span> minutes without a run. Use <strong>${name}</strong> in the header to change the time, or to stop the guest sooner. Your programs are kept.`,
      introStatus: Object.fromEntries(Object.entries({
        ...defaultText.introStatus,
        preparing: () => 'The code runner is getting ready. Your program does not run yet.',
        starting: 'The code runner is getting ready. Then your program starts.',
        building: 'Your program is getting ready to run.',
        running: 'Your program is running.',
        done: 'Your program ran to its end. Go back to the lesson to see what your program did.',
        // The reply to one step says nothing of an end.
        finished: 'Your program has done one step. Go back to the lesson to see what changed.',
        'program-failed': 'Your program has ended. Go back to the lesson to see how your program ended.',
        'run-failed': 'The run ended with an error. Go back to the lesson to read the error message.',
        stopped: 'The run was stopped. Your program is kept. Go back to the lesson to run the program again.',
        prepared: 'The code runner is ready. Go back to the lesson, and then choose Run.',
      }).map(([phase, words]) => [phase, here(words)])),
    },
    messages: {
      idle: 'The code runner starts by itself when you choose Run or Step.',
      startFailed: error => error, waiting: READY,
      idleStopped: minutes => `The code runner stopped after ${minutes} minutes without a run. Your programs are kept.`,
      released: `The code runner has stopped, and its memory is free. ${AGAIN}`,
      runStopped: `You stopped the code runner. Your program is kept. ${AGAIN}`,
      failed: `The code runner stopped. ${AGAIN}`,
      prepared: () => 'Ready to run your programs.', ready: 'Ready for another run.',
      crashed: `The code runner stopped. ${AGAIN}`, crashError: WORDS.crash,
      timeLimit: 'The code runner stopped because it did not answer.',
      timedOut: () => 'The code runner did not answer, so it was stopped. Your program is kept. Try again.',
      startTimedOut: () => 'The code runner did not get ready in time. Your program is kept. Try again.',
      cannotStart: `The code runner could not start. ${AGAIN}`,
    },
  });
  // The panel can start the machine too, and it covers most of a phone.
  const more = document.createElement('p'), link = document.createElement('a');
  more.className = 'runner-setting-note runner-sources';
  link.href = '#source-and-licences';
  link.textContent = 'Source and licences';
  more.append(link);
  document.getElementById('code-runner-dialog').append(more);
  available().then(showTimes);
  openEarly();
}
// The times go at the end of the Code runner panel. The page passes no judgement on them.
function showTimes({tag, version}) {
  const part = document.createElement('div'), heading = document.createElement('p'), name = tag.slice(0, -version.length - 1);
  part.className = 'runner-setting-note start-times';
  heading.append(Object.assign(document.createElement('strong'), {textContent: 'Start times on this device'}));
  const draw = () => {
    const said = times.said;
    part.hidden = !said;
    if (said) part.replaceChildren(heading, ...(said.ready === undefined ? [`${said.count} of ${said.of} page openings so far. ${name} ${version}.`] :
      [`Ready: ${seconds(said.ready)} (limit 2 s)`, `First result: ${seconds(said.result)} (limit 3 s)`, `Middle of the last ${said.of} page openings. ${name} ${version}.`])
      .map(text => Object.assign(document.createElement('p'), {textContent: text})));
  };
  times = startTimes({runner, version, changed: draw});
  document.getElementById('code-runner-dialog').append(part);
  draw();
}

// Runs task(ask, stage) on the machine, which starts if it has to. ask(name, data) is one
// of the runtime's commands. The task returns how the program ended, in the shared code
// runner's words. tell(words, phase) hears how far it is.
export const work = (task, tell) => new Promise((done, fail) => runner.execute(client, '', {type: 'run', task}, reply => {
  if (reply.cancelled) fail(Error(reply.stage));
  else if (reply.stage) tell(reply.stage, reply.phase);
  else if (reply.error) fail(Error(reply.error));
  else { done(); tidy(); }
}));
let tidied = false;
function tidy() {
  if (tidied) return;
  tidied = true;
  import('./kept.mjs').then(({tidyKept}) => tidyKept()).catch(() => { tidied = false; });
}
// Ends the program that runs. The machine goes on.
export const interrupt = () => frame.call('interrupt').catch(() => { /* The request that it was for says why. */ });
// The machine has gone, and with it the program that it held.
export const onGone = act => runner.addEventListener('change', () => { if (runner.state === 'stopped') act(); });
