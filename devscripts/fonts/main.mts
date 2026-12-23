import { fileURLToPath } from "node:url"

import { locales } from "../../utils/src/i18n.ts"
import { makeFonts } from "./make.mts"

const folder = fileURLToPath(new URL("../../design-system/fonts/", import.meta.url))

console.log(`Made ${(await makeFonts(locales, folder)).join(", ")}`)
