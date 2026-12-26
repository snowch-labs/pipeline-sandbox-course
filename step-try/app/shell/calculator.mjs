// SPDX-License-Identifier: MIT
// NEW in @lab-platform/shell: the Calculator control in the header, for a course that
// works with bits. The calculator itself (calculator-panel.mjs) loads when it first opens.
// It needs no runtime, and it never reads or changes the learner's program.
import {icon} from './header-controls.mjs';

// side: the corner where the panel opens on a wide screen, 'right' or 'left'. Choose the one
// where it covers less of what the learner needs beside it. A button moves it to the other.
// Call it after mountManuals where a page has both.
export function mountCalculator({headerTargets = ['.header-actions', '.site-nav', 'main>header'], label = 'Calculator', side = 'right', failed = 'The calculator could not be loaded. Check your connection and try again.',
  load = () => import('./calculator-panel.mjs')} = {}) {
  const actions = headerTargets.map(selector => document.querySelector(selector)).find(Boolean);
  if (!actions) return null;
  const button = document.createElement('button');
  button.type = 'button'; button.id = 'calculator-open'; button.className = 'lab-header-control';
  button.dataset.headerAction = 'calculator';
  for (const [name, value] of Object.entries({'aria-haspopup': 'dialog', 'aria-expanded': 'false', 'aria-label': label, title: label})) button.setAttribute(name, value);
  button.innerHTML = `<span class="lab-header-visual" aria-hidden="true">${icon('calculate')}</span><span class="lab-header-label" data-header-label aria-hidden="true"></span>`;
  button.querySelector('[data-header-label]').textContent = label;
  // Order: Code runner, Manuals, Calculator, Settings.
  const next = actions.querySelector(':scope > #app-status-open, :scope > #status-open, :scope > #theme');
  if (next) next.before(button); else actions.append(button);

  let panel = null, loading = false;
  button.addEventListener('click', async () => {
    if (panel) return panel.toggle();
    if (loading) return;
    loading = true;
    try {
      panel = (await load()).createCalculator({button, side});
      panel.toggle();
    } catch (error) {
      console.warn(error);
      const note = document.createElement('p');
      note.className = 'calc-failed'; note.setAttribute('role', 'alert');
      document.querySelector('.calc-failed')?.remove();
      document.body.append(note);
      note.textContent = failed;
      setTimeout(() => note.remove(), 8000);
    }
    loading = false;
  });
  return {button};
}
