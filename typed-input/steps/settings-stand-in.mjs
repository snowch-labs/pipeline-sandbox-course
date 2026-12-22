// PROTOTYPE STAND-IN, only to judge the page without these controls on the
// step. The shared shell's Settings button replaces it.
import { chooseCompiler, chosenCompiler } from '../machine.mjs';

const THEME = new URL('../', import.meta.url).pathname + ':header-theme';
const root = document.documentElement, again = document.querySelector('[data-again]');
const button = Object.assign(document.createElement('button'), {type: 'button', id: 'settings-open', title: 'Settings (stand-in)'});
button.setAttribute('aria-haspopup', 'dialog');
button.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.0 5.7L10.2 2.8L13.8 2.8L14.0 5.7L15.1 6.2L17.3 4.2L19.8 6.7L17.8 8.9L18.3 10.0L21.2 10.2L21.2 13.8L18.3 14.0L17.8 15.1L19.8 17.3L17.3 19.8L15.1 17.8L14.0 18.3L13.8 21.2L10.2 21.2L10.0 18.3L8.9 17.8L6.7 19.8L4.2 17.3L6.2 15.1L5.7 14.0L2.8 13.8L2.8 10.2L5.7 10.0L6.2 8.9L4.2 6.7L6.7 4.2L8.9 6.2Z"/><circle cx="12" cy="12" r="3"/></svg><span>Settings</span>';
document.querySelector('header .header-actions').append(button);

const dialog = document.createElement('dialog');
dialog.id = 'settings-stand-in';
dialog.setAttribute('aria-labelledby', 'settings-title');
dialog.innerHTML = `<div class="bar"><h2 id="settings-title">Settings</h2><button type="button" data-close>Close</button></div>
<p class="stand-in-note">A stand-in for this test. The course's own Settings button is being built.</p>
<fieldset><legend>Theme</legend>
<label><input type="radio" name="theme" value=""> Same as this device</label>
<label><input type="radio" name="theme" value="light"> Light</label>
<label><input type="radio" name="theme" value="dark"> Dark</label></fieldset>
<fieldset><legend>Compiler</legend>
<label><input type="radio" name="compiler" value="gcc"> GCC <small>more warnings</small></label>
<label><input type="radio" name="compiler" value="tinycc"> TinyCC <small>faster builds, fewer warnings</small></label>
<p class="stand-in-note">GCC 12.2 or TinyCC builds your code and runs it on Linux in this browser.</p></fieldset>
<fieldset><legend>This lesson</legend><button type="button" data-start-again>Start this lesson again</button></fieldset>
<p role="status" data-said></p>`;
document.body.append(dialog);
const said = dialog.querySelector('[data-said]'), restart = dialog.querySelector('[data-start-again]');

button.addEventListener('click', () => {
  dialog.querySelector(`[name=theme][value="${root.dataset.theme ?? ''}"]`).checked = true;
  dialog.querySelector(`[name=compiler][value=${chosenCompiler()}]`).checked = true;
  said.textContent = '';
  restart.disabled = !document.querySelector('[data-has-work]') || again.getAttribute('aria-disabled') === 'true';
  dialog.showModal();
});
dialog.querySelector('[data-close]').addEventListener('click', () => dialog.close());
dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
dialog.addEventListener('change', ({target}) => {
  if (target.name === 'compiler') {
    const kept = chooseCompiler(target.value);
    if (!kept) dialog.querySelector(`[name=compiler][value=${chosenCompiler()}]`).checked = true;
    said.textContent = kept ? 'Your next build uses ' + (target.value === 'gcc' ? 'GCC.' : 'TinyCC.') : 'Your browser did not keep this choice, so nothing changed.';
    return;
  }
  if (target.value) root.dataset.theme = root.style.colorScheme = target.value;
  else { delete root.dataset.theme; root.style.colorScheme = ''; }
  try {
    sessionStorage.removeItem(THEME);
    if (target.value) localStorage.setItem(THEME, target.value);
    else localStorage.removeItem(THEME);
  } catch { /* For this visit. */ }
});
// The page's own button asks first, and clears this lesson only.
restart.addEventListener('click', () => { dialog.close(); again.click(); });
