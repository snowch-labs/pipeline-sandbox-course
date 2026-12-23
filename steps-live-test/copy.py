#!/usr/bin/env python3
"""Write steps-live/: a copy of the C Foundry course, for testing on Pages.

    python3 -B steps-live-test/copy.py C_FOUNDRY_CHECKOUT

The copy is the course as built at COMMIT, with only the changes below. The
sandbox shares its web address with the live course, so the copy has its own
storage names, and it runs Linux in its own frame. It holds no runtime file.
Every change must match the number of times given, or the script stops.
"""
import re
import shutil
import subprocess
import sys
from pathlib import Path

COMMIT = 'e8c532850fcae7f8045f7d77f919f903b596432c'  # c-foundry pull request 30
NAME = 'steps-live-copy'
VERSION = 'v0.2.0-rc.2'
HERE = Path(__file__).resolve().parent
OUT = HERE.parent / 'steps-live'
NOTE = ('<p class="copy-note"><strong>A copy for testing, not the course.</strong> Work here is kept apart. '
        '<a href="https://snowch-labs.github.io/c-foundry/">Open C Foundry</a></p>')
CSS = '''
/* THE COPY ONLY: the line that says so. */
.copy-note{margin:.6rem 0;padding:.4rem .7rem;border:1px dashed var(--line);border-radius:.5rem;font-size:.85rem}
.copy-note a{display:inline-block;padding:.3rem 0}
'''


def change(path, *swaps):
    text = path.read_text()
    for old, new, times in swaps:
        if text.count(old) != times:
            raise SystemExit(f'{path}: {old!r} is there {text.count(old)} times, not {times}')
        text = text.replace(old, new)
    path.write_text(text)


def main(checkout):
    for target in (OUT, HERE / 'from-course'):
        shutil.rmtree(target, ignore_errors=True)
    listing = subprocess.check_output(['git', '-C', checkout, 'ls-tree', '-r', '--name-only', COMMIT, 'site', 'runtime.json'], text=True)
    for name in listing.splitlines():
        path = OUT / name.removeprefix('site/')
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(subprocess.check_output(['git', '-C', checkout, 'show', f'{COMMIT}:{name}']))

    # Its own storage names. The theme's name comes from the page's address.
    change(OUT / 'app.mjs',
           ("  appId: 'c-foundry',\n", f"  appId: '{NAME}',\n", 1),
           ("  runner: {\n", "  runner: {\n    globalName: 'cFoundryCodeRunner',\n", 1),
           # No saving of Linux: the saved and kept copies belong to the course.
           ("    linux = mountRuntimeOffline({runtime, label, ...RUNTIME_OFFLINE, appId: shell.appId, after: '#offline-status',\n"
            "      offerAfter: afterOutput, text: OFFER, storage, stop: () => runner.release()});\n", '', 1),
           ("'Lesson pages need a connection, even with Linux saved.'",
            "'This copy for testing needs a connection. It does not save Linux, and it does not use a saved one.'", 1))
    change(OUT / 'home.mjs', ("'c-foundry:pilot:'", f"'{NAME}:pilot:'", 1))
    change(OUT / 'chapters/pilot.mjs', ("'c-foundry:", f"'{NAME}:", 5))
    change(OUT / 'machine.mjs',
           ("'c-foundry:compiler'", f"'{NAME}:compiler'", 1),
           # Its own frame: the runtime's own frame would use the course's saved Linux.
           ('openRuntimeFrame(pin.runtime_url,', f"openRuntimeFrame(new URL('frame/{VERSION}/', ROOT).href,", 1))
    for path in OUT.rglob('*'):
        if path.suffix in ('.mjs', '.js') and re.search(r"""['"`]c-foundry[:'"`]""", path.read_text()):
            raise SystemExit(f'{path} still has a storage name of the course')

    # Marked as a copy, on every page.
    for path in OUT.rglob('*.html'):
        if '<header class="site-header">' not in path.read_text():
            change(path, ('<title>', '<meta name="robots" content="noindex">\n<title>Copy: ', 1))
            continue
        change(path, ('<title>', '<meta name="robots" content="noindex">\n<title>Copy: ', 1), ('</header>\n', f'</header>\n{NOTE}\n', 1))
    css = OUT / 'course.css'
    css.write_text(css.read_text() + CSS)
    (OUT / 'COPY.txt').write_text(
        f'A copy for testing, not a course. Made by steps-live-test/copy.py from\nhttps://github.com/snowch-labs/c-foundry at {COMMIT}.\n')
    shutil.copytree(HERE / 'frame', OUT / 'frame' / VERSION)

    # The course's own test of the steps, for each browser and this address.
    tests = HERE / 'from-course'
    tests.mkdir()
    for name in ('steps-browser.cjs', 'fix-steps.json'):
        (tests / name).write_bytes(subprocess.check_output(['git', '-C', checkout, 'show', f'{COMMIT}:tests/{name}']))
    text = (tests / 'steps-browser.cjs').read_text()
    text = text.replace('c-foundry:', NAME + ':')
    (tests / 'steps-browser.cjs').write_text(text)
    change(tests / 'steps-browser.cjs',
           ("const { chromium } = require('playwright');", "const {launch, ROOT} = require('../open.cjs');", 1),
           ("process.env.ROOT || 'http://127.0.0.1:8156/c-foundry/'", 'ROOT', 1),
           ('await chromium.launch({executablePath: process.env.CHROMIUM, headless: true})', 'await launch()', 1))


if __name__ == '__main__':
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(sys.argv[1])
