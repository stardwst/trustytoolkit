import { existsSync, realpathSync } from "node:fs"
import { resolve } from "node:path"
import { fileURLToPath } from "node:url"

import type { AstroIntegration } from "astro"

import { contents, vendored } from "./contents.ts"
import { packages } from "./packages.ts"
import { emptyShipment, note, problemsOf } from "./shipment.ts"

const root = fileURLToPath(new URL("../../../", import.meta.url))

/** Files of the workspace's own packages are found through a link in `node_modules`. */
const realPath = (path: string): string => {
  const [file = ""] = resolve(root, "app", path).split("?")
  return existsSync(file) ? realpathSync(file) : path
}

/** Fails a build that puts something in the browser that the page about licenses doesn't name. */
export const checkNotices = (): AstroIntegration => {
  const shipment = emptyShipment()

  const watch = {
    name: "check-notices",
    generateBundle(
      this: { environment?: { name: string } },
      _options: unknown,
      bundle: Record<string, Output>,
    ) {
      for (const output of Object.values(bundle)) {
        if (output.type === "asset") {
          for (const file of output.originalFileNames) note(shipment, realPath(file), root)
        } else if (this.environment?.name === "client") {
          // The other environment writes the pages. Its files are served, and its code isn't.
          for (const [id, { renderedLength }] of Object.entries(output.modules)) {
            if (renderedLength > 0) note(shipment, id, root)
          }
        }
      }
    },
  }

  return {
    name: "check-notices",
    hooks: {
      "astro:config:setup": ({ updateConfig }) => {
        updateConfig({ vite: { plugins: [watch], worker: { plugins: () => [watch] } } })
      },
      "astro:build:done": () => {
        const problems = problemsOf(shipment, { packages, contents, vendored })
        if (problems.length > 0) {
          throw new Error(
            `The notices in app/src/notices don't match this build:\n- ${problems.join("\n- ")}`,
          )
        }
      },
    },
  }
}

type Output =
  | { type: "asset"; originalFileNames: string[] }
  | { type: "chunk"; modules: Record<string, { renderedLength: number }> }
