#!/usr/bin/env python3
"""Write project-try/: a copy of the C Foundry course at COMMIT, for the owner's trial of a
project at the end of a part. Remove it after the decision.

    python3 -B project-try-test/copy.py C_FOUNDRY_CHECKOUT

It has its own storage names, because the testing site shares its web address with the live
course. It holds no runtime file: it uses the published runtime, as the course does.
"""
import re
import shutil
import subprocess
import sys
from pathlib import Path

COMMIT = '23127d0501a22c6721e07a5324945cfdba2b2970'
NAME = 'project-try'
HERE = Path(__file__).resolve().parent
OUT = HERE.parent / NAME
NOTE = ('<p class="copy-note"><strong>A copy for testing, not the course.</strong> Work here is kept apart. '
        '<a href="https://snowch-labs.github.io/c-foundry/">Open C Foundry</a></p>')
CSS = '''
/* THE COPY ONLY: the line that says so. */
.copy-note{margin:.6rem;padding:.4rem .7rem;border:1px dashed var(--line);border-radius:.5rem;font-size:.85rem}
.copy-note a{display:inline-block;padding:.3rem 0}
'''


def main(checkout):
    shutil.rmtree(OUT, ignore_errors=True)
    listing = subprocess.check_output(['git', '-C', checkout, 'ls-tree', '-r', '--name-only', COMMIT, 'site', 'runtime.json'], text=True)
    for name in listing.splitlines():
        path = OUT / name.removeprefix('site/')
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(subprocess.check_output(['git', '-C', checkout, 'show', f'{COMMIT}:{name}']))
    for path in [OUT / 'app.mjs', OUT / 'home.mjs', OUT / 'machine.mjs', OUT / 'sw.js', OUT / 'chapters/pilot.mjs']:
        text = path.read_text()
        new = re.sub(r"'c-foundry(?=[':])", f"'{NAME}", text)
        if new == text:
            raise SystemExit(f'{path} has no storage name')
        path.write_text(new)
    for path in OUT.rglob('*'):
        if path.suffix in ('.mjs', '.js') and path.parent.name != 'shell' and re.search(r"""['"`]c-foundry[:'"`]""", path.read_text()):
            raise SystemExit(f'{path} still has a storage name of the course')
    for path in OUT.rglob('*.html'):
        text = path.read_text().replace('<title>', '<meta name="robots" content="noindex">\n<title>Copy: ', 1)
        path.write_text(text.replace('</header>\n', f'</header>\n{NOTE}\n', 1))
    css = OUT / 'c-foundry.css'
    css.write_text(css.read_text() + CSS)
    (OUT / 'COPY.txt').write_text(
        f'A copy for testing, not a course. Made by project-try-test/copy.py from\nhttps://github.com/snowch-labs/c-foundry at {COMMIT}.\n')

    # The list of files that a saved copy is checked against.
    subprocess.run(['node', OUT / 'shell/course-files.mjs', OUT], check=True)


if __name__ == '__main__':
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(sys.argv[1])
