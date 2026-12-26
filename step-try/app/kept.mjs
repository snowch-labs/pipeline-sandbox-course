// SPDX-License-Identifier: MIT
// The part of Settings that saves the course: every lesson, and the files that run programs. It is
// the shared panel, with this course's words. The browser also keeps those files after a run,
// without a question. shell/course-copy.mjs saves the lessons, and sw.js reads them.
import {mountCourseCopy} from './shell/course-copy.mjs';
import {mountRuntimeOffline} from './shell/runtime-offline.mjs';
import {text} from './save-words.mjs';
import {NAMES, available, labels, openFrame, release} from './machine.mjs';

export const copy = mountCourseCopy({appId: NAMES.appId, root: new URL('../', import.meta.url).href});
// The tests wait for this: the copy has done its work for this visit.
copy.updated.then(() => { window.courseCopyReady = true; });

// The shell's own message for a frame that does not load speaks of Linux. An error with a code that
// the shell does not know keeps its message.
async function frame() {
  try {
    const opened = await openFrame();
    if (!opened.isReady) await opened.retry();
    return opened;
  } catch {
    throw Object.assign(Error('The details could not be loaded. Check your connection, then try again.'), {code: 'course-frame'});
  }
}

let panel;
// Puts the part into Settings, once. It fetches nothing of the runtime until the learner asks for it.
// False while runtime.json cannot be read, and then the next call tries again.
let mounting;
export const showKept = () => mounting ??= available().then(pin => {
  if (!pin) { mounting = null; return false; }
  let storage = null;
  try { storage = localStorage; } catch { /* The browser blocks it. */ }
  panel = mountRuntimeOffline({runtime: frame, label: pin.tag.replace(/-(v\d)/, ' $1'), appId: NAMES.appId, stop: release, labels: labels(), text, storage,
    after: '#course-status', addons: false, exportsWork: true, course: copy,
    offerAfter: () => document.querySelector('article[data-lesson] [data-status], [data-playground] [data-status]'),
    report: document.querySelector('a[href$="#report-a-concern"]')?.href});
  return true;
});

// A program has run with the files of this version, so the files of older versions can go. No
// learner has to remove them. Only files that nobody saved go (shell/runtime-offline.mjs).
export async function tidyKept() {
  await showKept();
  if (!panel) return;
  await panel.tidy();
  // Only a learner who saved the course with an older version is offered the new one here. The
  // others find the button in Settings.
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(`${NAMES.appId}:runtime:saved`)); } catch { /* The browser blocks it. */ }
  if (saved && panel.state.version && saved.version !== panel.state.version) await panel.built();
}
