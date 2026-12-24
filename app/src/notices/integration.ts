import { existsSync, readdirSync, readFileSync, realpathSync } from "node:fs"
import { join, relative, resolve } from "node:path"
import { fileURLToPath } from "node:url"

import type { AstroIntegration } from "astro"

import { contents, packed, vendored } from "./contents.ts"
import { packages } from "./packages.ts"
import { emptyShipment, note, noteCopied, problemsOf } from "./shipment.ts"

const root = fileURLToPath(new URL("../../../", import.meta.url))

/** What Astro serves as it is, so the bundler never sees it. */
const copied = join("app", "public")

/** Files of the workspace's own packages are found through a link in `node_modules`. */
const realPath = (path: string): string => {
  const [file = ""] = resolve(root, "app", path).split("?")
  return existsSync(file) ? realpathSync(file) : path
}

/** What to note for a file or module of the build: itself, or what is packed in it. */
const originsOf = (id: string): string[] => {
  const [file = ""] = id.split("?")
  if (!relative(root, file).replaceAll("\\", "/").startsWith(packed)) return [id]
  const sources: string[] = JSON.parse(
    readFileSync(file.replace(/\.bin$/, ".sources.json"), "utf8"),
  )
  return sources.map((source) => realPath(join(root, source)))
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
          for (const file of output.originalFileNames.map(realPath).flatMap(originsOf)) {
            note(shipment, file, root)
          }
        } else if (this.environment?.name === "client") {
          // The other environment writes the pages. Its files are served, and its code isn't.
          for (const [id, { renderedLength }] of Object.entries(output.modules)) {
            if (renderedLength > 0) for (const origin of originsOf(id)) note(shipment, origin, root)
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
        for (const file of readdirSync(join(root, copied), { recursive: true, encoding: "utf8" })) {
          noteCopied(shipment, join(copied, file))
        }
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
