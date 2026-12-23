import { createHash } from "node:crypto"

import { fontStyles } from "@trustytoolkit/design-system/fonts"
import type { Locale } from "@trustytoolkit/utils/i18n"

/** The files that `pnpm fonts` made, by path. */
const files = import.meta.glob<string>("../../../design-system/fonts/*.woff2", {
  eager: true,
  query: "?url",
  import: "default",
})

const urls = Object.fromEntries(
  Object.entries(files).map(([path, url]) => [path.slice(path.lastIndexOf("/") + 1), url]),
)

/** A language's font styles for its pages' heads, and the hash that lets the CSP accept them. */
export const fontsOf = (locale: Locale) => {
  const styles = fontStyles(locale, urls)
  const hash = createHash("sha256").update(styles).digest("base64")
  return { styles, hash: `sha256-${hash}` as const }
}
