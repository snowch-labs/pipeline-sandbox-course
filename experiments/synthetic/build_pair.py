# SPDX-License-Identifier: MIT
"""SANDBOX: synthetic stand-in for the course's RC.6 capture and assemble.sh.

The real build runs build.py live, rebuild.sh, bench.cjs and assemble.sh for
about 75 minutes. This writes a pair of a few kilobytes with the layout the
release contract requires. Nothing in it is a real runtime, guest or licence.

  build_pair.py capture <dir>             write <dir>/web/... and <dir>/SHA256SUMS,
                                          print the record bench.cjs would print
  build_pair.py assemble <dir> <pin> <out>  write <out>/source.tar and <out>/offline.tar

Run from the course checkout, with SHARED set to the shared runtime checkout
and SITE_URL set as the release workflow sets it.
"""
import gzip
import hashlib
import io
import json
import os
from pathlib import Path
import subprocess
import sys
import tarfile

MIRROR = 'pipeline-sandbox-shared/linux/complete-corresponding-source.tar.gz'
KIT = {
    'OFFLINE.md': b'# Synthetic offline bundle\n\nThis bundle was made by the release pipeline sandbox. '
                  b'It holds no runtime, guest or third-party code.\n',
    'BUILD-LICENSE.txt': b'Synthetic build licence placeholder. The sandbox bundle holds only MIT-licensed test files.\n',
}


def sha256(data):
    return hashlib.sha256(data).hexdigest()


def git(*args):
    return subprocess.run(['git', *args], check=True, capture_output=True).stdout


def site_files():
    """site/ at HEAD of the course checkout, byte for byte."""
    out = {}
    for entry in git('ls-tree', '-r', '-z', '--full-tree', 'HEAD', 'site').decode().split('\0'):
        if entry:
            meta, path = entry.split('\t', 1)
            out[path.removeprefix('site/')] = git('cat-file', 'blob', meta.split()[2])
    return out


def tar(members):
    buffer = io.BytesIO()
    with tarfile.open(fileobj=buffer, mode='w', format=tarfile.GNU_FORMAT) as archive:
        for name in sorted(members):
            info = tarfile.TarInfo(name)
            info.mtime = 0
            info.size = len(members[name])
            archive.addfile(info, io.BytesIO(members[name]))
    return buffer.getvalue()


def capture(directory):
    shared = Path(os.environ['SHARED'])
    manifest = json.loads((shared/'platform/release/manifest.json').read_text())
    site_url = os.environ['SITE_URL']
    course = Path(git('remote', 'get-url', 'origin').decode().strip()).name.removesuffix('.git')
    tag, source_name, repo = manifest['tag'], manifest['assets']['source'], manifest['course']['repository']
    shared_repo = os.environ.get('SHARED_REPOSITORY', 'snowch-labs/pipeline-sandbox-shared')
    label = 'RC.' + tag.rsplit('.', 1)[1]
    nonce = '{}-{}-{}'.format(os.environ.get('GITHUB_RUN_ID', 'local'), os.environ.get('GITHUB_RUN_ATTEMPT', '0'),
                              os.environ.get('GITHUB_JOB', ''))
    web = {f'{course}/{name}': data for name, data in site_files().items()}
    supplement = tar({'session-helper/README': b'synthetic helper source for ' + tag.encode() + b'\n'})
    web[f'{course}/review/source-supplement.tar'] = supplement
    web[MIRROR] = (shared/'pages/linux/complete-corresponding-source.tar.gz').read_bytes()
    url = f'https://github.com/{shared_repo}/releases/download/{tag}/{source_name}'
    web[f'{course}/linux/site/index.html'] = (
        f'<!doctype html><title>Notices</title><h1>Runtime source and notices (synthetic)</h1>'
        f'<p><a href="{url}">Complete {label} course source (tar)</a></p>\n').encode()
    web[f'{course}/linux/site/terms.html'] = b'<h1>Licence texts (synthetic placeholders)</h1>\n'
    web[f'{course}/linux/guest.mjs'] = b'// synthetic guest stand-in\nexport const guest = null;\n'
    web[f'{course}/linux/LICENSE.txt'] = b'MIT (synthetic sandbox runtime stand-in)\n'
    web[f'{course}/linux/release.mjs'] = (
        'export const tag=' + json.dumps(tag) + ',label=' + json.dumps(label) + ',source=' + json.dumps(source_name)
        + ',supplement=' + json.dumps(dict(bytes=len(supplement), sha256=sha256(supplement)), separators=(',', ':'))
        + ';\n').encode()
    prepared = gzip.compress(b'synthetic snapshot ' + nonce.encode() + b'\n', mtime=0)
    descriptor = dict(sha256=sha256(prepared), size=len(prepared))
    spec = json.dumps(descriptor, separators=(',', ':'))
    web[f'{course}/linux/site/prepared.gz'] = prepared
    web[f'{course}/linux/site/trial.mjs'] = ('export const spec=' + spec + ',options={tiny:true,stdin:true};\n').encode()
    binding = '[' + json.dumps(site_url) + ',' + spec + ']'
    web[f'{course}/linux/site/profile-data.mjs'] = (b'export const profile={"synthetic":true};\n'
                                                   + ('export const hosted=' + json.dumps(binding) + ';\n').encode())
    for name in ('GPL-2', 'LGPL-2', 'LGPL-2.1'):
        web[f'{course}/review/{name}.txt'] = (f'Placeholder for the {name} text. This synthetic sandbox bundle '
                                              'contains no code under that licence.\n').encode()
    web[f'{course}/review/index.html'] = b'<h1>Added licences and rebuild instructions (synthetic)</h1>\n'
    root = Path(directory)
    for name, data in web.items():
        (root/'web'/name).parent.mkdir(parents=True, exist_ok=True)
        (root/'web'/name).write_bytes(data)
    (root/'SHA256SUMS').write_text(''.join(f'{sha256(data)}  {name}\n' for name, data in sorted(web.items())))
    print(json.dumps(dict(dir=str(root), sha256=descriptor['sha256'], descriptor=descriptor)))


def assemble(directory, pin, out):
    root, out = Path(directory), Path(out)
    rows = [line.split('  ', 1)[1] for line in (root/'SHA256SUMS').read_text().splitlines()]
    course = next(r for r in rows if not r.startswith('pipeline-sandbox-shared/')).split('/', 1)[0]
    supplement = f'{course}/review/source-supplement.tar'
    source = tar(dict(KIT, **{name: (root/'web'/name).read_bytes() for name in (MIRROR, supplement)}))
    offline = dict(KIT, **{'source.tar': source, 'SHA256SUMS': (root/'SHA256SUMS').read_bytes()})
    offline.update({'web/'+name: (root/'web'/name).read_bytes() for name in rows if name not in (MIRROR, supplement)})
    (out/'source.tar').write_bytes(source)
    (out/'offline.tar').write_bytes(tar(offline))
    print('Assembled', pin, sha256(source), file=sys.stderr)


if __name__ == '__main__':
    if sys.argv[1:2] == ['capture'] and len(sys.argv) == 3:
        Path(sys.argv[2]).mkdir(parents=True)
        capture(sys.argv[2])
    elif sys.argv[1:2] == ['assemble'] and len(sys.argv) == 5:
        assemble(*sys.argv[2:])
    else:
        sys.exit(__doc__)
