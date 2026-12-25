import { createHash } from "node:crypto"

import { fontStyles, fontUrls } from "@trustytoolkit/design-system/fonts"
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

/** A language's fonts for its pages' heads: styles, the hash that lets the CSP accept them, and files. */
export const fontsOf = (locale: Locale) => {
  const styles = fontStyles(locale, urls)
  const hash = createHash("sha256").update(styles).digest("base64")
  return { styles, hash: `sha256-${hash}` as const, files: fontUrls(locale, urls) }
}
