import { fileURLToPath } from "node:url"

import { locales } from "../../utils/src/i18n.ts"
import { makeFonts, makeHandwriting } from "./make.mts"

const folderIn = (workspace: string): string =>
  fileURLToPath(new URL(`../../${workspace}/fonts/`, import.meta.url))

const made = await Promise.all([
  makeFonts(locales, folderIn("design-system")),
  makeHandwriting(folderIn("tools/sign-pdf")),
])

console.log(`Made ${made.flat().join(", ")}`)
