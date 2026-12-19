# Differences from the code under test

Code under test:

- the course pipeline, `snowch-labs/c-foundry` worktree at `bfd7259`:
  `release.py`, `.github/workflows/release.yml`, `release.pin`, `RELEASE.md`;
- the course site and builder at `fae4912`: `site/`, `course.sha256`,
  `build.py`, `tests/hosted.py`.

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

`release.py`, `release.pin`, `RELEASE.md`, `build.py` (from the builder
worktree), `tests/hosted.py` (from the builder worktree), `site/` and
`course.sha256` (from the builder worktree, unchanged).

## Deviations

1. `.github/workflows/release.yml`: the `legacy` job keeps its `needs` and
   `if` but its steps are replaced by one notice. The real steps run
   `build.py live`, `tests/hosted.py` and Chrome against the real RC.4 or
   RC.6 guest, which the sandbox does not have.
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
7. After the test, the two `schedule` triggers were removed from release.yml
   so that the sandbox stays idle. It runs on a push to main or by hand.
   During the test no scheduled run ever started (crons `17,47 * * * *` were
   on main from 21:53 to after 23:17 UTC on 2026-12-19).

## Not exercised

- Scheduled runs (the 30-minute and weekly behaviour of `failing()`): GitHub
  started none while the crons were on main.
- The `legacy` job's real checks of the RC.4 and RC.6 sites.
- `tests/release-browser.cjs` and any browser test of a release.
- The course's own CI (`verify.yml`) and the manual RC.4 and RC.6 deployments.
- The `github-pages` environment rule "main only, no reviewers": the sandbox
  uses whatever GitHub created when Pages was enabled.
