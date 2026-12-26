// SPDX-License-Identifier: MIT
// Each lesson's work, kept in this browser.
const PREFIX = 'step-try:lesson:';
export const key = id => PREFIX + id;
export const isRecord = key => key === null || key.startsWith(PREFIX);
export const isWork = key => key.startsWith(PREFIX);
export function read(id) {
  try {
    const record = JSON.parse(localStorage.getItem(PREFIX + id));
    return record && typeof record === 'object' ? record : {};
  } catch { return {}; }
}
export function forget(id) { try { localStorage.removeItem(PREFIX + id); } catch { /* there is nothing to forget */ } }
// Whether this browser keeps anything at all.
export function works() {
  try {
    const name = 'step-try:trial';
    localStorage.setItem(name, '1');
    localStorage.removeItem(name);
    return true;
  } catch { return false; }
}
// False when the browser does not allow it.
export function write(id, record) {
  try { localStorage.setItem(PREFIX + id, JSON.stringify(record)); return true; } catch { return false; }
}
