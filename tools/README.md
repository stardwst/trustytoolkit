# Tools

Each folder here is one tool and one package. Its folder name is its address: `tools/merge-pdf` is
served at `/merge-pdf`. Nothing has to be registered in the app.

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

<MergePdf client:load {messages} />
```

Load a heavy library with `import()` when a file is added, not with the page. The E2E and
Lighthouse checks cover the new page by themselves. Add an E2E test for what the tool does.
Once the tool has specs of its own, add `vitest` and a `"test": "vitest run"` script.
