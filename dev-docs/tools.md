# Tools

Each folder in `tools/` is one tool and one package. Its folder name is its address:
`tools/merge-pdf` is served at `/merge-pdf`. Nothing has to be registered in the app. What a tool
does is described in its PRD, in `.product/`.

![Merge PDF in the shared tool layout](./merge-pdf.png)

## Where things belong

- **App** owns the site header, navigation, page layout, title, privacy dialog and footer. A page
  that waits for a file is centered. A tool that somebody can use begins at the top, so that what they
  press stays in place while more comes below it. The shell mounts one dot matrix and reserves space for the tool as its size changes.
- **Design system** owns the Lagoon palette, typeface ([Google Sans](./translations.md#fonts)),
  background renderer, controls and `Workspace`. Improve a shared control here so every tool gets the
  change.
- **Tool** owns the task, messages, optional artwork, worker and state. Compose shared controls
  in `Tool.astro` or its React island. A tool needs no page styles or background listeners.
- **Image** opens, scales and writes images. It also has the parts that several tools show: a list of
  images to work on, and a converter.
- **PDF** opens, changes and writes PDFs, and has the page picker that several tools show.
- **Utils** defines the metadata contract and shared non-UI helpers.

A tool never imports from another tool. What two of them need goes into one of the shared packages.

## Add a tool

The examples are a simplified `tools/merge-pdf`.

```
tools/merge-pdf/
├── package.json      # @trustytoolkit/merge-pdf
├── tsconfig.json     # { "extends": "../../tsconfig.astro.json", "include": ["src"] }
└── src/
    ├── tool.ts       # Its address and texts
    ├── Tool.astro    # What the shell renders below the title
    ├── MergePdf.tsx  # The interactive part
    ├── Illustration.astro  # Optional decorative SVG
    └── wordmark.svg        # Optional lettering for one language
```

`package.json` lists what the tool uses. The versions marked `catalog:` are in
`pnpm-workspace.yaml`:

```json
{
  "name": "@trustytoolkit/merge-pdf",
  "version": "0.0.0",
  "private": true,
  "license": "AGPL-3.0-only",
  "type": "module",
  "scripts": {
    "typecheck": "tsc --noEmit --runExternalCode"
  },
  "dependencies": {
    "@trustytoolkit/design-system": "workspace:*",
    "@trustytoolkit/utils": "workspace:*",
    "react": "catalog:",
    "react-dom": "catalog:"
  },
  "devDependencies": {
    "@types/react": "catalog:",
    "@types/react-dom": "catalog:",
    "astro": "catalog:",
    "typescript": "catalog:"
  }
}
```

`--runExternalCode` lets TypeScript load the mapper from `tsconfig.astro.json`, which is how it checks
`Tool.astro`.

`src/tool.ts` tells the shell about the tool. `title` and `description` are required, and are also
what search engines show. Add any other texts that the tool needs:

```ts
import { defineTool } from "@trustytoolkit/utils/tool"

export default defineTool({
  slug: "merge-pdf",
  messages: {
    en: {
      title: "Merge PDF",
      description: "Combine PDF files into one, in your browser.",
      merge: "Merge",
    },
  },
})
```

`src/Tool.astro` hands the texts to the interactive part:

```astro
---
import type { Locale } from "@trustytoolkit/utils/i18n"

import { MergePdf } from "./MergePdf.tsx"
import tool from "./tool.ts"

type Props = { locale: Locale }

const { locale } = Astro.props
const messages = tool.messages[locale] ?? tool.messages.en
---

<MergePdf client:load {locale} {messages} />
```

`src/MergePdf.tsx` starts with a `LocaleProvider`, so that the design system writes numbers and file
sizes the page's way:

```tsx
import { Button } from "@trustytoolkit/design-system/button"
import { LocaleProvider } from "@trustytoolkit/design-system/locale"
import { Actions, Workspace } from "@trustytoolkit/design-system/workspace"

type Props = { locale: string; messages: { merge: string } }

export const MergePdf = ({ locale, messages }: Props) => (
  <LocaleProvider locale={locale}>
    <Workspace>
      <Actions>
        <Button>{messages.merge}</Button>
      </Actions>
    </Workspace>
  </LocaleProvider>
)
```

Run `pnpm install` for a new folder, and restart `pnpm dev` so that it finds the tool.

## Customize the shared layout

The shell renders the localized title and description by default. These additions are independent.

- Add `src/Illustration.astro` to have the catalog pick up an illustration. Use a decorative SVG
  with a `viewBox` and `aria-hidden="true"`. Optional SVG groups with `data-layer="top"` or
  `data-layer="middle"` lift on primary action hover or keyboard focus when motion is enabled.
- For custom lettering, import a local SVG with `import wordmark from "./wordmark.svg?url"` in
  `tool.ts`. Set `wordmark` on the matching language next to `title`. Keep the text title for
  the accessible heading, catalog and metadata. Languages without an SVG get a text heading.
  Use a tight viewBox with consistent cap height. Width follows the artwork up to the width of
  the page. In forced colors the heading always uses text.
- Pass `active={files.length > 0}` or your equivalent state to `Workspace` to hide the illustration
  during work. An optional `activeDescription` message replaces the introduction while active.
- Supply `privacy: { label, explanation }` in each language only when the tool can make the
  stated guarantee. Both buttons open the same dialog without unmounting the interactive view.

Use `Actions` for the main buttons, `Notices` for warnings and `Status` for the current result.
They are exported alongside `Workspace`. Pass localized messages and keep processing decisions
in the tool.

For file tools, `FileUpload` provides selection, dropping, removal and optional reordering.
Use `choose` for the main action, `prompt` for its drop hint and `add` for the smaller picker
below the list. Pass the current files, the localized summary and any validation problems from
the tool. The component has no knowledge of file formats or what processing will follow.

The tools that convert, compress and resize pictures follow these rules, and a new one should too:

- **What is in a file decides what it is, not its name.** Pictures saved from websites and chats often
  have a wrong ending. `kindsOf` in `@trustytoolkit/image/neighbors` looks at the first bytes on the
  page. `refusal` says what a file is instead, that its ending is wrong, and which tool takes it. That
  tool has to take it whatever its ending: pass `offers` to `FileUpload`, not `accept`, which would turn
  a file away by its name. `app/e2e/file-kinds.e2e.ts` tries every kind with every ending.
- **Requests begin with any file, and never depend on it.** The page may turn a file down at once, by its
  first bytes. The worker starts all the same, whatever the file's name, content or size, and loads all
  that it will ever load, to the end. If it didn't, the server could tell which files are of the tool's
  kind. `open` of the two clients in `image` does that, and `loaded` in `@trustytoolkit/utils/worker`
  where a worker's own code is all there is. `app/e2e/requests.ts` compares a file that works with a
  broken one, an empty one and others that the tool doesn't take. It answers slowly, and marks a request
  that was cut off.

For tools that take typed text, use `Field` with `Textarea`; `tools/word-counter` is an example:

- Pass `active` to `Workspace` from the start. With the first letter, the page would jump.
- Take the text from `useTyped`, in `@trustytoolkit/design-system/typed`. It has what people type before
  React runs, and is empty for somebody who comes back to the page. `useResultArea` and `useReturn` do that
  for a text area with a result and for what else the page holds, such as a chosen file.
- Chromium needs seconds for many lines in a text area: 0.3 s for 5,000, and four times that for twice as
  many. A second text area on the page takes about 1 s, and Hebrew or Arabic several times as long. A
  first `dir` for 5,000 lines that are already there takes 1 to 5 s, so give it one from the start.
  `useLongText` from `@trustytoolkit/design-system/long-text` is `useTyped` with only the beginning of
  a long text in the text area; the word counter and the case converter use it. For a long result,
  `beginningOf` from `@trustytoolkit/utils/beginning` does the same. Say so on the page, and let Copy give
  all of it. Where a text has to stay whole, list a long paste like a file (`isLong` in
  `@trustytoolkit/utils/paste`), and draw a long table only where it is in view; `tools/text-compare` is an
  example.
- A text area turns every line break into a line feed. Say so where that matters.
- Take files that are dropped next to the picker with `useDrop`, from `@trustytoolkit/design-system/drop`.
  The browser would open them in place of the page otherwise, and the text would be gone.
- Spread `confidential`, from `@trustytoolkit/design-system/field`, on the text area. Some browsers keep
  what is typed for the next visit, or send it away to check it, to suggest how it goes on or to
  translate it. Add `literal` for a link or code, which a phone would correct otherwise.
- For work in a worker, `useLatest` from `@trustytoolkit/design-system/latest` skips to the newest text, and
  `@trustytoolkit/design-system/timing` tells when a person has paused or the work takes long.
- `useCopy`, from `@trustytoolkit/design-system/copy`, copies a result and tells how that went.
- Set `dir={directionOf(text) ?? "ltr"}`, from `@trustytoolkit/utils/direction`. `dir="auto"` freezes Chromium for
  seconds on a very long line.
- Load a worker or a data file with the page, and not when the text needs it. `tracesOf` in
  `app/e2e/typing.ts` checks that requests stay the same whatever is typed, and that nothing is kept.
- Make what has to be random or secret in the browser, in an effect. What is made while the site is
  built is the same for everyone; `tools/password-generator` is an example.

## Processing and checks

A page can only send data to this site, so that people's files stay in their browser. A tool that
needs another address, such as a model to download, adds it to `connect-src` in
`app/public/_headers`. `pnpm dev` doesn't apply the policy; `pnpm preview` and the E2E tests do.

Do long work in a Web Worker, which also keeps a heavy library out of the page: it loads when the
worker starts. `@trustytoolkit/utils/worker` runs the jobs on both sides: `serve` in the worker, and
`connect` on the page. `src/worker.ts` and `src/MergePdf.tsx` in `tools/merge-pdf` show how. To end a job that nobody waits for,
give `run` a signal, and call `breathe` in the job now and then. Ending the worker would do it too, but the
next one may ask the server for its file, which tells when somebody uses the tool.

The E2E and Lighthouse checks cover the new page by themselves. Add an E2E test for what the tool
does, and open the page with `openTool`, which waits until the page reacts to people.

The tests run in Chromium, Firefox and WebKit. Before reading pixels from a canvas, ask
`canvasProblem` in `@trustytoolkit/utils/canvas`, as some browsers answer with noise. When a tool
fails, ask `isLacking` in `@trustytoolkit/utils/browser` about what the tool needs, to know whether
the browser is to blame.

Once the tool has specs of its own, add `vitest` and a `"test": "vitest run"` script. Specs that
render a component also need `jsdom`, `@testing-library/react`, `@testing-library/user-event`, and
the `vitest.config.ts` and `vitest.setup.ts` that `design-system` has.

## Other people's software

Everything by other people that reaches the browser has to be on the page at `/licenses`, and has to
be under a license that AGPL-3.0-only allows. `pnpm build` compares the site with
`app/src/notices` and fails if they differ:

- Add a new package to `packages.ts`. The page takes its version, license, copyright and source from
  the package itself.
- Describe what a package has inside of it in `contents.ts`: libraries compiled to WebAssembly,
  copied code and fonts. Look at the sources, as the package's own label can be wrong or incomplete.
  Put license texts that the package leaves out in `texts/`, word for word.
- When a described package gets a new version, look at what is in it again, and then change
  `reviewed`.
- A license that `terms.ts` doesn't have yet needs a check against AGPL-3.0-only first.
- A file that a script makes from a package's files is under `made` in `contents.ts`. One that holds
  several is in the folder `packed`, with a list of them next to it, and the build looks for each.
- Describe other people's files that are in this repository under `vendored` in `contents.ts`. The
  build notices fonts, WebAssembly and data files, and in `app/public` also scripts and styles.

The build can't see these, so look out for them in reviews:

- Styles that a CSS file takes from a package with `@import`. A spec notices the package, but only if
  it is in `dependencies`.
- What a package puts into the HTML while a page is built, such as an icon, a script or a text. The
  same spec notices the package.
- Packages in `devDependencies` that reach the browser in one of these two ways.
- Other people's code that is copied into a file of ours, and pictures.
- What is inside of a package or a WebAssembly file, beyond what `contents.ts` says. Go through the
  notices in each source file that is compiled: a library's own license can leave some out.

## Deploying

The footer links to the source of the running version, as AGPL-3.0 requires. A build takes the commit
from `WORKERS_CI_COMMIT_SHA` (Cloudflare's builds) or `GITHUB_SHA`, and otherwise from git. It links to
the repository if there is no commit or something isn't committed.

Deploy only commits that are pushed to the public repository. From any other, the link leads to a
page that doesn't exist, or to source that isn't what runs. When you build on your own machine to
deploy, use `pnpm build --force`: without it, Turborepo can reuse a build of an earlier commit.
