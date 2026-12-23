import cyrillic from "@fontsource/caveat/files/caveat-cyrillic-500-normal.woff?url&no-inline"
import cyrillicExtended from "@fontsource/caveat/files/caveat-cyrillic-ext-500-normal.woff?url&no-inline"
import latin from "@fontsource/caveat/files/caveat-latin-500-normal.woff?url&no-inline"
import latinExtended from "@fontsource/caveat/files/caveat-latin-ext-500-normal.woff?url&no-inline"
import type { Font } from "opentype.js"

import { write, type LoadFont, type Writing } from "./letters.ts"

const loaderOf = (url: string): LoadFont => {
  let font: Promise<Font> | undefined
  const load = async (): Promise<Font> => {
    const [{ parse }, response] = await Promise.all([import("opentype.js"), fetch(url)])
    if (!response.ok) throw new Error("The font couldn't be loaded.")
    return parse(await response.arrayBuffer())
  }
  return () => {
    // Forgotten if it fails, so that the next text tries again.
    font ??= load().catch((error: unknown) => {
      font = undefined
      throw error
    })
    return font
  }
}

const loads = [latin, latinExtended, cyrillic, cyrillicExtended].map(loaderOf)

/** Sets a text in handwriting. The font is loaded with the first one. */
export const handwrite = (text: string): Promise<Writing> => write(text, loads)
