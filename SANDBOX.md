# Differences from the code under test

Code under test:

- the course pipeline, `snowch-labs/c-foundry` worktree at `babd0e4`:
  `release.py`, `.github/workflows/release.yml`, the Pages path of
  `.github/workflows/verify.yml`, `release.pin`, `RELEASE.md`;
- the course site and builder at `3efa505`: `site/`, `course.sha256`,
  `build.py`, `tests/hosted.py`.

The first test used older code (pipeline `bfd7259`, site `fae4912`). The
sandbox was re-synced to the code above on 2026-12-20.

The shared side is in `snowch-labs/pipeline-sandbox-shared`, which has its own
SANDBOX.md.

## Substitutions

| Original | Sandbox |
|---|---|
| `snowch-labs/c-foundry`, `COURSE = 'c-foundry'` | `snowch-labs/pipeline-sandbox-course`, `pipeline-sandbox-course` |
| `snowch-labs/course-and-lab-shared`, `MIRROR = 'course-and-lab-shared/'` | `snowch-labs/pipeline-sandbox-shared`, `pipeline-sandbox-shared/` |
| Pages paths `/c-foundry/`, `/course-and-lab-shared/` | `/pipeline-sandbox-course/`, `/pipeline-sandbox-shared/` |
| shared revision `216e43d5…` in `build.py` `REV` and in release.yml's hosted checkout | `3b229bd8dc55fe7ec9be8ee2bdfeb640eb0f5622`, the first commit of the shared sandbox |

`release.py` therefore checks the identity
`https://github.com/snowch-labs/pipeline-sandbox-shared/.github/workflows/release.yml@refs/heads/main`.
The `LEGACY` home-page digests in release.py are unchanged.

## Files copied with only those substitutions

`release.py` (`WEEKLY` differed during the test only, deviation 7), `release.pin`, `RELEASE.md`,
`build.py` (from the builder worktree), `tests/hosted.py` (from the builder
worktree), `site/` and `course.sha256` (from the builder worktree,
unchanged).

## Deviations

1. `.github/workflows/release.yml`: the `legacy` job keeps its `needs` and
   `if` (with the weekly string of deviation 7) but its steps are replaced
   by one notice. The real steps run `build.py live`, `tests/hosted.py`,
   `rc6_release.py` and Chrome against the real RC.4 or RC.6 guest or a
   plain build of main, which the sandbox does not have. Its timeout is 5
   minutes instead of 30.
2. `.github/workflows/sandbox-legacy-bootstrap.yml` is new and runs only by
   hand. c-foundry has RC.4 live before any pipeline release, and release.py
   fails on a site it does not recognise. The workflow deploys `legacy/site/`,
   the course's older `site/` from the pipeline worktree, whose `index.html`
   has the SHA-256 that `LEGACY` names `rc4`. It was run once before the
   first release.yml run.
3. `.github/workflows/sandbox-ungated-release.yml` was added in the first
   commit for a test of stage before main was protected. The owner protected
   main first, so it never ran, and it is removed.
4. `experiments/synthetic/build_pair.py` is new. The shared sandbox's
   synthetic `build.sh` runs it from the course checkout, as the real build
   runs course code. It writes a pair of a few kilobytes: `source.tar`,
   `offline.tar` (with `source.tar`, `SHA256SUMS`, `web/<course>/…` from
   `site/` byte for byte, a generated `linux/site/index.html` that names the
   versioned source URL, `linux/release.mjs`, placeholder licence files) and
   the shared mirror row. Nothing in it is a real runtime, guest or licence
   text.
5. `tests/release-browser.cjs` is not copied. The hosted job's browser step
   then takes its "Known gap" branch, as it does for every current course
   revision.
6. Main is pushed to directly. The real repository requires a reviewed pull
   request. The owner added a minimal ruleset "Protect main" (restrict
   deletions, block force pushes, no pull request) only so that
   `GITHUB_REF_PROTECTED` is true.
7. Schedules. After each test the two `schedule` triggers are removed, so
   that the sandbox stays idle. It runs on a push to main or by hand. During
   the first test no scheduled run ever started (crons `17,47 * * * *` were
   on main from 21:53 to after 23:17 UTC on 2026-12-19). For the second test
   they were back from 00:05 to 01:27 UTC on 2026-12-20: the 30-minute
   entry `17,47 * * * *` unchanged, and the weekly entry `7 6 * * 2`
   replaced by `12,42 * * * *` so that a "weekly" run could fire during the
   test. `release.py`'s `WEEKLY` and the two `github.event.schedule == ...`
   conditions in release.yml used the same replacement string. No
   scheduled run started in that window either: three 30-minute slots
   (00:17, 00:47, 01:17) and three "weekly" slots (00:12, 00:42, 01:12).
   A Blocked state (`release.pin` set to the unpublished `v0.1.0-rc.99`)
   was held from 00:35 to 00:47 and from 00:51 to 01:26.
   Both are back to the code under test now, without the schedules.
8. `.github/workflows/verify.yml` is a cut-down port of c-foundry's
   verify.yml, for its manual Pages deployment only. It keeps the
   `workflow_dispatch` `deploy` input, the workflow concurrency, the
   "Save checksums", "Check the reviewed course inventory" and "Stage only
   the verified course" steps, and the `pages` job with the
   `c-foundry-pages` concurrency group and `release.py manual`, with only
   the repository names changed. Dropped: the pull_request, push and
   schedule triggers, the `rc6` input and the `rc6-source` job (RC.6 does
   not exist here). The real build (`build.py preflight` and `live`, the
   unit tests, the RC.4 runtime, Chrome and GCC) is replaced by a step
   marked SANDBOX that copies `site/` byte for byte and adds three
   placeholder files, `linux/LICENSE.txt`, `linux/guest.mjs` and
   `linux/site/index.html`, and no `linux/release.mjs`. That is the shape
   of a plain build that `release.py`'s `plain()` recognises.
   `pages.sha256` is the sandbox's own pin of that build's `SHA256SUMS`,
   not c-foundry's. The `hosted` job keeps the inventory download and reads
   back every built file with `tests/hosted.py`'s `check`. It drops
   `rc6_release.py current` (not copied) and the browser test.
9. `.github/workflows/sandbox-attest-probe.yml` is new, sandbox only, and
   runs only by hand. For one shared release it runs release.py's own
   `attested()` (the plan filter) and `attest()` on the two files on a
   GitHub runner, and prints gh's real stderr, the unfiltered attestation
   lookup and whether `attest()` counts the answer as a definite verdict.
   It deploys nothing and saves no cache.
10. `sandbox-legacy-bootstrap.yml` still uses the old run-wide group
   `pages-release`, which no other workflow uses any more. It is not run
   again.

## Not exercised

- Scheduled runs: GitHub started none in either test while the crons were on
  main (deviation 7).
- The `legacy` job's real checks of the RC.4 and RC.6 sites.
- `tests/release-browser.cjs` and any browser test of a release.
- The course's own CI (the rest of `verify.yml`), the real plain build and
  the manual RC.6 deployment.
- The `github-pages` environment rule "main only, no reviewers": the sandbox
  uses whatever GitHub created when Pages was enabled.

## State left behind

- Pages serves the pipeline release v0.1.0-rc.17. `release.pin` is
  `latest`. No schedules.
- Commits pushed with `[skip ci]` (`951ab57`) moved main during a deploy
  run to test the head-of-main guard. Several commits only change
  `release.pin` for the tests of the manual deployment and of a Blocked
  state.
