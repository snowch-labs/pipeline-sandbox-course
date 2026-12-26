// SPDX-License-Identifier: MIT
// Offers the learner's own version of a lesson's program as a file, and in the playground.
import {available} from './machine.mjs';
import {address} from './programs.mjs';
import {read} from './records.mjs';
import {saveFile} from './save-file.mjs';

const program = document.querySelector('[data-program]'), button = document.querySelector('[data-download]'), link = document.querySelector('[data-to-playground]');
const saved = read(program.dataset.from).example;
if (typeof saved === 'string' && saved.trim()) program.firstElementChild.textContent = saved;
button.hidden = false;
button.addEventListener('click', () => saveFile(program.dataset.file, program.textContent));
link.href = address(link, program.dataset.from, program.textContent);
available().then(found => document.documentElement.classList.toggle('can-run', Boolean(found)));
