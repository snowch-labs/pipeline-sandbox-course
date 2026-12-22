# Pipeline sandbox: course

This repository is a test sandbox for the release pipeline of
`snowch-labs/c-foundry`. Its content is synthetic test content. It deploys a
small course site built by `snowch-labs/pipeline-sandbox-shared`, not a real
runtime or guest.

- `release.py`, `release.pin`, `RELEASE.md` and `.github/workflows/release.yml`
  are copies of the course pipeline with the repository names changed.
- `site/` and `course.sha256` are copies of the course lesson files.
- `experiments/synthetic/build_pair.py` is a synthetic stand-in for the real
  75-minute build. The shared sandbox runs it.
- [SANDBOX.md](SANDBOX.md) lists every difference from the code under test.
- `typed-input/` is a prototype page, not a course: a lesson program that you
  type into while it runs. `.github/workflows/typed-input.yml` puts it on
  Pages beside the last offline test site, by hand. It starts the published
  runtime-linux release from that repository's Pages and holds no runtime file.
  `typed-input/steps/` shows the same lesson step by step.
