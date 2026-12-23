# Contributing

Thanks for helping. Write issues and pull requests so that someone can pick them up without having
followed the conversation behind them.

## Issues

Search for an existing issue first, then use the issue form. Say what happened or should change,
and why it matters. For a bug, add the steps to reproduce it. Keep secrets and private files out.

## Preparing Changes

Keep changes focused. Follow [CODING.md](CODING.md) for code and tests, and
[dev-docs/tools.md](dev-docs/tools.md) for a new tool. Run `pnpm check` and `pnpm test:e2e` before you
open a pull request.

The E2E tests run in Chromium, Firefox and WebKit, which Safari is built on. Get them once with
`pnpm --filter @trustytoolkit/app exec playwright install chromium firefox webkit`. To try one test in
one browser, run `playwright test merge-pdf.e2e.ts --project=firefox` the same way. The projects are in
`app/playwright.config.ts`.

## Pull Requests

Titles use `type(optional-scope): concise imperative summary`. The types are `build`, `chore`,
`ci`, `docs`, `feat`, `fix`, `perf`, `poc`, `refactor`, `revert`, `style` and `test`.

Write something under What, Why and Impact in the template. Remove its comments, and its Screenshot section if
nothing visible changed. Pull requests are squashed, so the title and description become the commit.

Don't credit an AI tool as an author, whether in the title, the description or a commit, with lines
such as `Co-authored-by` or "Generated with". The `Verify` check fails if you do.
