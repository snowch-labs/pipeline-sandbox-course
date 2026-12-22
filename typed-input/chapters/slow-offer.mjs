// After three slow builds in a row, one offer to switch to the faster compiler.
// PROTOTYPE: the shared shell gets its own version, with the same words.
import { chooseCompiler, chosenCompiler } from '../machine.mjs';

const KEY = 'typed-input-prototype:slow-build-offer';
const SLOW_MS = 8000, IN_A_ROW = 3;
const OFFER = 'Builds are slow on this device. Switch to the faster compiler? It gives fewer warnings.';

// after: the element that the notice stands under.
export function mountSlowOffer(after) {
  let slow = 0, due = false, notice = null;
  const answered = () => { try { return localStorage.getItem(KEY) === 'no'; } catch { return false; } };
  function show() {
    due = false;
    notice?.remove();
    notice = document.createElement('div');
    notice.className = 'slow-offer';
    const words = document.createElement('p');
    words.setAttribute('role', 'status');
    words.tabIndex = -1;
    const actions = document.createElement('div');
    actions.className = 'controls';
    const button = (text, press) => {
      const node = Object.assign(document.createElement('button'), {type: 'button', textContent: text});
      node.addEventListener('click', press);
      actions.append(node);
    };
    // The tapped button is gone, so the focus goes to the words in its place.
    const finish = text => { actions.remove(); words.textContent = text; words.focus({preventScroll: true}); notice.classList.add('is-answered'); };
    button('Switch', () => {
      const kept = chooseCompiler('tinycc');
      slow = 0;
      finish(kept ? 'Your next build uses the faster compiler. You can change this in Settings.' : 'Your browser did not keep this choice, so nothing changed.');
    });
    button('Not now', () => {
      try { localStorage.setItem(KEY, 'no'); } catch { /* It may ask again on the next visit. */ }
      finish('Nothing changed. You can choose the compiler in Settings.');
    });
    notice.append(words, actions);
    after.after(notice);
    words.textContent = OFFER;
  }
  return {
    show,
    // One build: how long it took by itself, and whether the faster compiler would work here.
    built({buildMs, faster}) {
      if (!(buildMs >= 0)) return;
      if (notice?.classList.contains('is-answered')) { notice.remove(); notice = null; }
      slow = buildMs >= SLOW_MS && faster ? slow + 1 : 0;
      due = slow >= IN_A_ROW && !notice && !answered() && chosenCompiler() === 'gcc';
    },
    // Nothing is running or waiting for the learner now. Returns whether the offer came.
    quiet() {
      if (!due) return false;
      show();
      return true;
    },
    remove() { notice?.remove(); notice = null; due = false; slow = 0; },
  };
}
