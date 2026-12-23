#!/usr/bin/env python3
"""Write warm-try/: a copy of the C Foundry course, for the owner's trial of an early
start of Linux (c-foundry issue 54). Remove it after the decision.

    python3 -B warm-try-test/copy.py C_FOUNDRY_CHECKOUT

The copy is the course at COMMIT, with only the changes below and the trial's panel. It
has its own storage names, because the testing site shares its web address with the live
course. It holds no runtime file: it uses the published runtime, as the course does.
Every change must match the number of times given, or the script stops.
"""
import re
import shutil
import subprocess
import sys
from pathlib import Path

COMMIT = 'a2140c89394c8a77466fc0a2a713368cf6d6e2c9'
NAME = 'warm-try'
HERE = Path(__file__).resolve().parent
OUT = HERE.parent / 'warm-try'
NOTE = ('<p class="copy-note"><strong>A copy for testing, not the course.</strong> Work here is kept apart. '
        '<a href="https://snowch-labs.github.io/c-foundry/">Open C Foundry</a></p>')
CSS = '''
/* THE COPY ONLY: the line that says so, and the trial's panel. */
.copy-note,.trial{margin:.6rem;padding:.4rem .7rem;border:1px dashed var(--line);border-radius:.5rem;font-size:.85rem}
.copy-note a{display:inline-block;padding:.3rem 0}
.trial summary,.trial label{display:block;min-height:44px;line-height:44px}
.trial textarea{width:100%;box-sizing:border-box}
'''


def change(path, *swaps):
    text = path.read_text()
    for old, new, times in swaps:
        if text.count(old) != times:
            raise SystemExit(f'{path}: {old!r} is there {text.count(old)} times, not {times}')
        text = text.replace(old, new)
    path.write_text(text)


def main(checkout):
    shutil.rmtree(OUT, ignore_errors=True)
    listing = subprocess.check_output(['git', '-C', checkout, 'ls-tree', '-r', '--name-only', COMMIT, 'site', 'runtime.json'], text=True)
    for name in listing.splitlines():
        path = OUT / name.removeprefix('site/')
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(subprocess.check_output(['git', '-C', checkout, 'show', f'{COMMIT}:{name}']))
    change(OUT / 'app.mjs',
           ("  appId: 'c-foundry',\n", f"  appId: '{NAME}',\n", 1),
           ("  runner: {\n", "  runner: {\n    globalName: 'cFoundryCodeRunner',\n", 1),
           # The trial's panel, and its choice.
           ("import { mountEarlyStart } from './early.mjs';\n", "import { mountEarlyStart } from './early.mjs';\nimport * as trial from './trial.mjs';\n", 1),
           ("const lessonOpened = mountEarlyStart({\n", "trial.attach(runner);\nconst lessonOpened = mountEarlyStart({\n  report: trial.report,\n", 1),
           ("  introduced: () => { try { return ", "  introduced: () => { try { return trial.on() && ", 1))
    change(OUT / 'home.mjs', ("'c-foundry:pilot:'", f"'{NAME}:pilot:'", 1))
    change(OUT / 'chapters/pilot.mjs', ("'c-foundry:", f"'{NAME}:", 5))
    change(OUT / 'machine.mjs', ("'c-foundry:compiler'", f"'{NAME}:compiler'", 1))
    change(OUT / 'early.mjs', ("'c-foundry:linux'", f"'{NAME}:linux'", 1))
    for path in OUT.rglob('*'):
        if path.suffix in ('.mjs', '.js') and re.search(r"""['"`]c-foundry[:'"`]""", path.read_text().replace("'c-foundry-base'", '')):
            raise SystemExit(f'{path} still has a storage name of the course')
    for path in OUT.rglob('*.html'):
        change(path, ('<title>', '<meta name="robots" content="noindex">\n<title>Copy: ', 1))
        if '<header class="site-header">' in path.read_text():
            change(path, ('</header>\n', f'</header>\n{NOTE}\n', 1))
    css = OUT / 'course.css'
    css.write_text(css.read_text() + CSS)
    shutil.copyfile(HERE / 'trial.mjs', OUT / 'trial.mjs')
    change(OUT / 'trial.mjs', ('@VERSION@', COMMIT[:7], 1))
    (OUT / 'COPY.txt').write_text(
        f'A copy for testing, not a course. Made by warm-try-test/copy.py from\nhttps://github.com/snowch-labs/c-foundry at {COMMIT}.\n')


if __name__ == '__main__':
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(sys.argv[1])
