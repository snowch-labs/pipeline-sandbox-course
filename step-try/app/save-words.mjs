// SPDX-License-Identifier: MIT
// This course's words for the part of Settings that saves the course (kept.mjs). They stand in
// place of the shared panel's words, which speak of Linux.
const AGAIN = 'The files already here stay.';
const files = (count, one = 'file', more = 'files') => `${count.toLocaleString('en')} ${count === 1 ? one : more}`;
// all: the size of all files together, where it is known.
const saving = (done, total, all) => total ? `Saving: ${done.toLocaleString('en')} of ${files(total)}${all ? `, ${size(all)} in all` : ''}.` : 'Saving.';
// No words here speak of Linux: this course calls it the machine that runs your programs.
export const text = {
  saved: {
    none: 'This course is not saved on this device.',
    partial: `The saved copy of this course is not complete. Save again to finish it. ${AGAIN}`,
    complete: 'Every lesson is saved on this device, with the files that run your programs. You can use this course without a connection.',
  },
  damaged: 'Some of the saved files are damaged. Save the course again to repair them.',
  lessonsLeft: 'The files that run your programs are saved on this device, but the lessons are not.',
  look: 'Show details',
  reading: 'Looking for the saved files on this device\u2026',
  unread: 'The saved files on this device could not be read.',
  size: bytes => `About ${size(bytes)}.`, savedSize: () => '',
  sizeMore: bytes => `About ${size(bytes)} more to save.`, sizeUpTo: bytes => `Up to about ${size(bytes)} more to save.`,
  sizeRepair: bytes => `Saving again downloads the missing and damaged files, at most ${size(bytes)}.`,
  lessonsSize: bytes => `About ${size(bytes)}.`,
  progressName: 'Saving the course', saveStarting: 'Saving\u2026',
  saving: (done, total, all) => `${saving(done, total, all)} You can close this and keep working.`,
  savingStalled: (done, total, all) => `${saving(done, total, all)} A large file may still be on its way. On a slow connection this can take some minutes.`,
  savingAsking: () => 'No file has arrived yet. Your browser may be asking whether this site can keep data. Look for the question near the address bar and answer it. Saving starts after either answer.',
  savingOffline: (done, total, all) => `${saving(done, total, all)} There is no connection, so nothing more arrives. ${AGAIN}`,
  saveBusy: 'The course is already being saved or checked. Try again when that ends.',
  saveElsewhere: 'The course is already being saved in another tab.',
  saveGone: 'The course is not saved: its files were removed while they were being saved.',
  saveUnread: 'The download ended, but the files on this device could not be read, so the course may not be saved.',
  savedAll: 'Every lesson is saved on this device, with the files that run your programs. Every file was checked.',
  savedSome: count => `Saving stopped: ${files(count)} could not be saved. Save again to finish. ${AGAIN}`,
  verified: 'Every saved file was checked and is complete.',
  verifyFailed: (missing, damaged) => `Missing or damaged files: ${missing + damaged}. Save the course again to repair them.`,
  verifyKept: 'Check the files', verifiedKept: 'Every file was checked and is undamaged.',
  verifyKeptFailed: count => `Damaged files: ${count}. Remove the files, or save the course. Both repair them.`,
  verifyNothing: 'There are no files on this device to check.',
  keep: 'Keep the files that run your programs', kept: bytes => `Kept from your visits: ${size(bytes)}, so that programs start sooner.`,
  onDevice: bytes => `On this device: ${size(bytes)}.`,
  removeQuestion: ask, removeKept: 'Remove the files that run your programs',
  removeKeptQuestion: () => 'Remove these files from this device? A program that runs stops first. Your programs and your progress are kept. The next run downloads the files again.',
  removedKept: 'The files were removed.',
  clearing: 'Clearing this site\u2019s data in the browser removes your work and every downloaded file, in every course. Export your work to keep a copy.',
  othersTitle: 'Files of other versions',
  other: (version, bytes, count) => `Version ${version}: ${bytes === null ? files(count) : size(bytes)}. This course does not use version ${version}. Other courses on this site may use that version.`,
  otherRelease: version => `Source files and release page of version ${version}`,
  otherNotices: version => `Notices and licences of version ${version}`,
  otherRemove: version => `Remove version ${version}`,
  otherQuestion: version => `Remove version ${version} from this device? Other courses on this site that use version ${version} will download those files again.`,
  otherRemoved: version => `Version ${version} was removed from this device.`,
  updateOffer: (label, missing) => `The files that run your programs have a new version. Update your saved course? About ${size(missing)}.`,
  updateSave: 'Update the saved course', offer: missing => `Save this course on this device, to use it without a connection? About ${size(missing)}.`,
  offerSave: 'Save this course', offerSaving: 'Saving the course. Settings in the header shows the progress. You can keep working.',
  offerDeclined: 'Nothing was saved. You can save this course in Settings.',
  courseSaving: 'The files that run your programs are saved. The lessons are still being saved.',
  courseSaved: 'Every lesson is saved on this device, with the files that run your programs. Every file was checked.',
  status: {
    withdrawn: () => 'This version of the files that run your programs was withdrawn, so programs cannot run here now.',
    warn: state => `This version of the files that run your programs is ${state}. Your programs still run.`,
    update: 'The files that run your programs have a newer version.', noSave: 'This version cannot be saved.',
  },
};
function size(bytes) { return bytes < 1e5 ? 'less than 0.1 MB' : `${(bytes / 1e6).toFixed(1)} MB`; }
function ask() { return 'Remove the saved lessons and the files that run your programs from this device? A program that runs stops first. Your programs and your progress are kept.'; }
