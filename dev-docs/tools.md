# Tools

Each folder in `tools/` is one tool and one package. Its folder name is its address:
`tools/merge-pdf` is served at `/merge-pdf`. Nothing has to be registered in the app. What a tool
does is described in its PRD, in `.product/`.

The examples are a simplified `tools/merge-pdf`.

```
tools/merge-pdf/
├── package.json      # @trustytoolkit/merge-pdf
├── tsconfig.json     # { "extends": "../../tsconfig.astro.json", "include": ["src"] }
└── src/
    ├── tool.ts       # Its address and texts
    ├── Tool.astro    # What the shell renders below the title
    └── MergePdf.tsx  # The interactive part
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

type Props = { locale: string; messages: { merge: string } }

export const MergePdf = ({ locale, messages }: Props) => (
  <LocaleProvider locale={locale}>
    <Button>{messages.merge}</Button>
  </LocaleProvider>
)
```

Run `pnpm install` for a new folder, and restart `pnpm dev` so that it finds the tool.

A page can only send data to this site, so that people's files stay in their browser. A tool that
needs another address, such as a model to download, adds it to `connect-src` in
`app/public/_headers`. `pnpm dev` doesn't apply the policy; `pnpm preview` and the E2E tests do.

Do long work in a Web Worker, which also keeps a heavy library out of the page: it loads when the
worker starts. `src/client.ts` and `src/worker.ts` in `tools/merge-pdf` show how.

The E2E and Lighthouse checks cover the new page by themselves. Add an E2E test for what the tool
does, and open the page with `openTool`, which waits until the page reacts to people.
Once the tool has specs of its own, add `vitest` and a `"test": "vitest run"` script. Specs that
render a component also need `jsdom`, `@testing-library/react`, `@testing-library/user-event`, and
the `vitest.config.ts` and `vitest.setup.ts` that `design-system` has.
