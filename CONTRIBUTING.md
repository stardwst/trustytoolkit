# Contributing

Thanks for helping. Write issues and pull requests so that someone can pick them up without having
followed the conversation behind them.

## Issues

Search for an existing issue first, then use the issue form. Say what happened or should change,
and why it matters. For a bug, add the steps to reproduce it. Keep secrets and private files out.

## Code

- Put logic in `.ts` and `.tsx` files and keep `.astro` files thin. TypeScript 7 doesn't check
  `.astro` files yet.
- Use the design system's components. If one is missing, add it there and not in a tool.
- Never write text into a component. It belongs in the tool's or the shell's messages.
- Put a unit test next to its source, as `*.spec.ts`. E2E tests are in `app/e2e`, as `*.e2e.ts`.

Run `pnpm check` and `pnpm test:e2e` before you open a pull request.

## Pull Requests

Titles use `type(optional-scope): concise imperative summary`. The types are `build`, `chore`,
`ci`, `docs`, `feat`, `fix`, `perf`, `poc`, `refactor`, `revert`, `style` and `test`.

Fill in What, Why and Impact in the template. Remove its comments, and its Screenshot section if
nothing visible changed. Pull requests are squashed, so the title and description become the commit.

Don't credit an AI tool as an author, whether in the title, the description or a commit, with lines
such as `Co-authored-by` or "Generated with". The `Verify` check fails if you do.
