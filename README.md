# Trusty Toolkit

Free, open source tools for files and everyday tasks, at [trustytoolkit.com](https://trustytoolkit.com).
A tool runs in your browser where it can, and on the server only where it has to.

There are no tools yet. This is the scaffold they will be built on.

## Getting Started

You need [Node.js](https://nodejs.org) 26 and [pnpm](https://pnpm.io) 12.

```sh
pnpm install
pnpm dev
```

| Command           | What it does                                                       |
| ----------------- | ------------------------------------------------------------------ |
| `pnpm dev`        | Serves the site at `localhost:4321` and reloads it as you edit     |
| `pnpm preview`    | Builds the site and serves it in the Workers runtime, with the API |
| `pnpm check`      | Checks formatting, linting and types, and runs the unit tests      |
| `pnpm test:e2e`   | Tests the built site in a browser, including its accessibility     |
| `pnpm lighthouse` | Audits every built page                                            |
| `pnpm format`     | Formats everything                                                 |

Before the first `pnpm test:e2e`, install its browser with
`pnpm --filter @trustytoolkit/app exec playwright install chromium`. Lighthouse uses your own Chrome.

## Structure

| Folder           | Package                        | What it holds                                                     |
| ---------------- | ------------------------------ | ----------------------------------------------------------------- |
| `app/`           | `@trustytoolkit/app`           | The shell around every tool: layout, routing, texts, and API      |
| `design-system/` | `@trustytoolkit/design-system` | Ark UI components, styled once, and the theme                     |
| `utils/`         | `@trustytoolkit/utils`         | Class names, languages, and the shape of a tool                   |
| `tools/*`        | `@trustytoolkit/<tool>`        | One package for each tool: see [tools/README.md](tools/README.md) |
| `devscripts/`    |                                | Scripts for development and CI, such as the pull request check    |

A tool may use `design-system` and `utils`, but never `app` or another tool. The app finds the
tools by itself, and gives each one a page, a card on the home page and a place in the sitemap.

### Languages

The site is in English for now. A tool lives at `/merge-pdf`, and its Polish page would live at
`/pl/merge-pdf`. To add a language, add its code to `locales` in `utils/src/i18n.ts`. TypeScript
then asks for the shell's texts in `app/src/messages`. A tool gets a page in the new language once
its own texts are translated, so no page is ever half in English.

### Design

The site is a black and white wireframe until the real design arrives. The colors and fonts are in
`design-system/src/theme.css`. Tailwind's own palette is turned off, so a color that isn't in the
theme doesn't exist.

### Hosting

The site is static files on Cloudflare Workers, which are free to serve. Only requests to `/api`
run the Worker in `app/worker`, and only those count toward the free plan's limits. Do work in the
browser unless it can't be done well there. Nothing is deployed automatically yet.

## Contributing

Read [CONTRIBUTING.md](CONTRIBUTING.md) first.

## License

[AGPL-3.0](LICENSE). If you run a changed version as a service, you have to share its source.
