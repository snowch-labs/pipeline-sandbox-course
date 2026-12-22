// PROTOTYPE, not a course: one page that shows typed input for lesson
// programs. It is cut down from the C Foundry course application. It has one
// page, no saved progress outside this page, and no control that saves or
// removes a copy of Linux: such a copy is shared with other pages on this site.
import { mountCodeRunner } from './shell/code-runner-host.mjs';
import { machineBackend } from './shell/backends.mjs';
import { createMachine, environment } from './machine.mjs';
import { reveal } from './router.mjs';
import * as chapter from './chapters/pilot.mjs';

let page = null;
// The lesson in steps shows the two warnings once, in the first-start dialog.
// A learner who closed the dialog before that change sees it once more.
const inSteps = Boolean(document.querySelector('[data-steps]'));
const runner = mountCodeRunner({
    appId: 'typed-input-prototype',
    runLabel: 'Build and run',
    introVersion: inSteps ? 2 : 1,
    headerTargets: ['header .header-actions'],
    // Startup counts towards the limit, and a first start over a slow
    // connection takes minutes. Programs have their own 30 second limit.
    timeoutMs: 360_000,
    text: {
      memoryLabel: 'Emulator memory allocated',
      timeLabel: 'Last build and run',
      measureNote: 'Memory is the emulator’s WebAssembly memory, which holds the guest’s 256 MiB. It excludes the rest of the browser. Time is wall time on this device from Build and run to the result, including any start of Linux.',
      keepReady: 'Keep Linux ready between builds',
      timeoutHelp: 'Linux stops and frees its memory after this time without a build. Saved in this browser.',
      introPolicy: label => `Linux stops after <span data-intro-minutes></span> minutes without a build. Use <strong>${label}</strong> in the header to change the time or free memory sooner. Your code and results are kept.`,
      busyRestart: label => `Wait for the build to finish, or use Stop run in ${label}, then try again.`,
      introPurpose: 'Linux and the C compiler run in this browser tab, on your device’s processor and memory. Keeping Linux ready means later builds, in every lesson and chapter, do not start it again.',
      introPreparing: () => 'Starting Linux and the C compiler. This does not run your program.',
      introRunning: 'Your build continues while this dialog is open.',
      introReady: 'Linux is ready. Choose Back to lesson, then Build and run.',
      introAfterRun: 'Return to the lesson to see the output or the compiler’s messages.',
    },
    messages: {
      idle: 'Linux starts on your first Build and run. It can take a few minutes.',
      startFailed: error => 'Linux could not start. ' + String(error).slice(0, 400) + ' Choose Build and run to try again.',
      waiting: 'Waiting for Linux and the C compiler…',
      busy: 'Another build is running. Wait for it to finish, then try again.',
      idleStopped: minutes => `Linux stopped after ${minutes} minutes without a build. Your code and results are kept.`,
      released: 'Linux stopped and its memory is free. Build and run starts it again.',
      runStopped: 'Build stopped and Linux stopped. Your code and earlier results are kept.',
      failed: 'Linux stopped. Build and run starts it again.',
      prepared: () => 'Linux and the C compiler are ready.',
      ready: 'Ready for another build.',
      crashed: 'Linux stopped unexpectedly. Build and run starts it again.',
      crashError: 'Linux stopped unexpectedly.',
      timeLimit: 'Linux stopped after 6 minutes without a response.',
      timedOut: () => 'Linux stopped after 6 minutes without a response. Your code is kept. Choose Build and run to try again.',
      startTimedOut: () => 'Linux did not start within 6 minutes. Your code is kept. Choose Build and run to try again.',
      cannotStart: 'Linux could not start. Build and run tries again.',
    },
  createBackend: machineBackend(createMachine, {stages: {booting: 'Starting Linux…', running: 'Working…'}}),
  // The recovery dialog saves before it reloads. A failure cancels the reload.
  save: async () => page?.save(),
});

// Source and licences: one block, closed by default, that opens without
// scripts. The header's link and the runner's links open it and move to it.
document.addEventListener('click', event => {
  const link = event.target.closest?.('a[data-source-link]');
  if (!link || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const block = document.getElementById('source-and-licences');
  if (!block || block.closest('[hidden]')) return;
  event.preventDefault();
  // The runner panel covers the page on a phone, and App status makes the page
  // inert, so the link closes them first.
  link.closest('#code-runner-dialog')?.querySelector('[data-runner-close]')?.click();
  reveal(block);
  block.scrollIntoView({block: 'start'});
  block.focus({preventScroll: true});
}, true);
// An address that ends in the block's name opens it, where the browser does
// not. Printing opens it, then closes it again if it was closed.
const named = () => {
  const block = location.hash === '#source-and-licences' && document.getElementById('source-and-licences');
  if (!block || block.closest('details[open]')) return;
  reveal(block);
  block.scrollIntoView({block: 'start'});
};
named();
addEventListener('hashchange', named);
let printing = [];
addEventListener('beforeprint', () => {
  printing = [...document.querySelectorAll('details.source-details:not([open])')];
  for (const box of printing) box.open = true;
});
addEventListener('afterprint', () => {
  for (const box of printing.splice(0)) box.open = false;
});

// The runner panel can start Linux and covers a phone's screen, so it carries
// one short link to the block.
const panel = document.getElementById('code-runner-dialog');
if (panel) {
  const note = document.createElement('p');
  note.className = 'runner-setting-note runner-sources-link';
  note.innerHTML = 'Linux and GCC: <a href="#source-and-licences" data-source-link>Source and licences</a>';
  panel.append(note);
}

// The first-start introduction carries the block's links, so they are on
// screen the first time the browser fetches Linux.
const intro = document.getElementById('code-runner-intro-dialog');
if (intro) {
  if (inSteps) {
    const warning = document.createElement('p');
    warning.id = 'runner-intro-safety';
    warning.innerHTML = '<strong>Use trusted code only. Keep secrets out of the guest.</strong>';
    intro.querySelector('h2').after(warning);
    intro.setAttribute('aria-describedby', warning.id + ' ' + intro.getAttribute('aria-describedby'));
  }
  const sources = document.createElement('section');
  sources.className = 'runner-sources';
  sources.setAttribute('aria-labelledby', 'runner-intro-sources');
  sources.innerHTML = '<h3 id="runner-intro-sources">Source and licences</h3><ul></ul>';
  intro.append(sources);
  const list = sources.querySelector('ul');
  const fill = () => {
    const links = [...document.querySelectorAll('#source-and-licences a[href]')].filter(link => !link.closest('[hidden]'));
    list.replaceChildren(...links.map(link => {
      const item = document.createElement('li');
      const copy = document.createElement('a');
      copy.href = link.href;
      if (link.hasAttribute('download')) copy.setAttribute('download', '');
      copy.textContent = link.textContent;
      item.append(copy);
      return item;
    }));
  };
  fill();
  new MutationObserver(() => { if (intro.open) fill(); }).observe(intro, {attributes: true, attributeFilter: ['open']});
  // The shell cycles Tab between its two actions. With the links after them,
  // the cycle runs Back to lesson, Runner settings, each link, then back.
  intro.addEventListener('keydown', event => {
    if (event.key !== 'Tab') return;
    const back = intro.querySelector('[data-intro-back]'), settings = intro.querySelector('[data-intro-settings]');
    const links = [...list.querySelectorAll('a')], last = links.at(-1), active = document.activeElement;
    if (!last) return;
    let next = null;
    if (!event.shiftKey && active === settings) next = links[0];
    else if (!event.shiftKey && active === last) next = back;
    else if (event.shiftKey && (active === back || active === intro.querySelector('h2'))) next = last;
    else if (event.shiftKey && active === links[0]) next = settings;
    else if (links.includes(active)) {
      event.stopPropagation();
      return;
    }
    if (!next) return;
    event.preventDefault();
    event.stopPropagation();
    next.focus();
  }, true);
}

page = chapter.mount(document.querySelector('body > main'), {runner, environment});
