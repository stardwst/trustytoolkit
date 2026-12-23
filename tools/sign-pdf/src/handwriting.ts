import type { Font } from "opentype.js"

import cyrillicExtended from "../fonts/caveat-cyrillic-ext.woff?url&no-inline"
import cyrillic from "../fonts/caveat-cyrillic.woff?url&no-inline"
import latinExtended from "../fonts/caveat-latin-ext.woff?url&no-inline"
import latin from "../fonts/caveat-latin.woff?url&no-inline"
import { write, type Writing } from "./letters.ts"

/** The parts of the font, those that most names need first. `pnpm fonts` makes them. */
const urls = [latin, latinExtended, cyrillic, cyrillicExtended]

/**
 * Loads all parts, whatever the text is. With only those that a text needs, the requests would tell
 * the server which letters a person's name has.
 */
const load = async (): Promise<Font[]> => {
  const [{ parse }, ...files] = await Promise.all([
    import("opentype.js"),
    ...urls.map(async (url) => {
      const response = await fetch(url)
      if (!response.ok) throw new Error("The font couldn't be loaded.")
      return response.arrayBuffer()
    }),
  ])
  return files.map((file) => parse(file))
}

let fonts: Promise<Font[]> | undefined

/** Sets a text in handwriting. The font is loaded with the first one. */
export const handwrite = async (text: string): Promise<Writing> => {
  // Forgotten if it fails, so that the next text tries again.
  fonts ??= load().catch((error: unknown) => {
    fonts = undefined
    throw error
  })
  return write(text, await fonts)
}
