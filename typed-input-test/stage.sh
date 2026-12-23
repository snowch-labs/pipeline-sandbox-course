#!/bin/bash
# Stage the Pages site: the files that offline-course.yml's run 50675995930
# served (revision 2), and the prototype in typed-input/.
# Usage: bash typed-input-test/stage.sh DIR
set -eu
site=$1
rm -rf "$site" && mkdir "$site"
for c in c1 c2 c3; do
  cp -r offline/course "$site/$c"
  echo "lesson rev 2 $c" > "$site/$c/lesson.txt"
  sed -i "s/course-sw-REV/course-sw-2/" "$site/$c/sw.js"
done
cp -r offline/probe "$site/probe"
echo "course rev 2 50675995930" > "$site/offline-marker.txt"
cp -r typed-input "$site/typed-input"
# The testing copy of C Foundry (steps-live-test/copy.py), so that no deployment of
# either page takes the other away.
cp -r steps-live "$site/steps-live"
# The testing copy with Settings (cf-settings-test/copy.py).
cp -r cf-settings "$site/cf-settings"
# Two copies for the owner's trials, each from its own agent: the early start of
# Linux (warm-try-test/copy.py) and C Foundry's chapter 3. Remove each after its decision.
for copy in warm-try ch3-try; do
  if [ -d "$copy" ]; then cp -r "$copy" "$site/$copy"; fi
done
# No runtime file may ever be here: only small text files, and none that is an
# executable, WebAssembly, gzip or tar.
if find "$site" -type f ! -regex '.*\.\(html\|mjs\|js\|css\|json\|txt\|svg\|c\)' | grep .; then echo "Unexpected file type"; exit 1; fi
if find "$site" -type f -size +100k | grep .; then echo "Unexpectedly large file"; exit 1; fi
if find "$site" -type f -print0 | xargs -0 grep -LI . | grep .; then echo "Binary file"; exit 1; fi
