import { join } from "node:path"
import { fileURLToPath } from "node:url"

import { locales } from "../../utils/src/i18n.ts"
import { makePdfData } from "../pdf-data/make.mts"
import { makeFonts, makeHandwriting } from "./make.mts"

const root = fileURLToPath(new URL("../../", import.meta.url))

const made = await Promise.all([
  makeFonts(locales, join(root, "design-system/fonts")),
  makeHandwriting(join(root, "tools/sign-pdf/fonts")),
  makePdfData(root, join(root, "pdf/data")),
])

console.log(`Made ${made.flat().join(", ")}`)
