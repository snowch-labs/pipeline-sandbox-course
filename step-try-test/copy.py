#!/usr/bin/env python3
"""Write step-try/: a copy of the RISC-V course at COMMIT, for the owner's trial of a lesson that
runs its program in step 2 and goes through it in step 3 (lesson 1.3). Remove it after the decision.

    python3 -B step-try-test/copy.py RISCV_CHECKOUT

The checkout stands at COMMIT and is built here. The copy has its own storage names, because the
testing site shares its web address with the live course. It holds no runtime file: it uses the
published runtime, as the course does.
"""
import re
import shutil
import subprocess
import sys
from pathlib import Path

COMMIT = '82921ef053fb17fbb07ccc3247d3efa3809b0081'
NAME, COURSE = 'step-try', 'riscv-assembly-lab'
OUT = Path(__file__).resolve().parent.parent / NAME
NOTE = ('<p class="copy-note"><strong>A copy for testing, not the course.</strong> Work here is kept apart. '
        '<a href="https://snowch-labs.github.io/riscv-assembly-lab/">Open RISC-V Assembly</a></p>')
CSS = '''
/* THE COPY ONLY: the line that says so. */
.copy-note{margin:.6rem;padding:.4rem .7rem;border:1px dashed var(--line);border-radius:.5rem;font-size:.85rem}
.copy-note a{display:inline-block;padding:.3rem 0}
'''


def main(checkout):
    if subprocess.check_output(['git', '-C', checkout, 'rev-parse', 'HEAD'], text=True).strip() != COMMIT:
        raise SystemExit('The checkout is not at ' + COMMIT)
    subprocess.run(['node', 'build.mjs'], cwd=checkout, check=True)
    shutil.rmtree(OUT, ignore_errors=True)
    shutil.copytree(Path(checkout) / 'out/site', OUT)
    for path in [*OUT.rglob('*.mjs'), OUT / 'sw.js']:
        if path.parent.name != 'shell':
            text = path.read_text()
            path.write_text(re.sub(rf"""(['`])(?:{COURSE}|riscv-assembly)(?=[':])""", rf'\1{NAME}', text))
            if re.search(rf"""['"`]riscv-assembly(-lab)?[:'"`]""", path.read_text()):
                raise SystemExit(f'{path} still has a storage name of the course')
    for path in OUT.rglob('*.html'):
        text = path.read_text().replace('<title>', '<meta name="robots" content="noindex">\n<title>Copy: ', 1)
        path.write_text(text.replace('</header>\n', f'</header>\n{NOTE}\n', 1))
    css = OUT / 'app/riscv.css'
    css.write_text(css.read_text() + CSS)
    (OUT / 'COPY.txt').write_text(
        f'A copy for testing, not a course. Made by step-try-test/copy.py from\nhttps://github.com/snowch-labs/riscv-assembly-lab at {COMMIT}.\n')
    # The list of files that a saved copy is checked against.
    subprocess.run(['node', OUT / 'app/shell/course-files.mjs', OUT], check=True)


if __name__ == '__main__':
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(sys.argv[1])
