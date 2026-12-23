import type { Font } from "opentype.js"

import { boxAround, type Art, type Point } from "./art.ts"

/** Loads a part of the handwriting font. Each has the letters of some languages. */
export type LoadFont = () => Promise<Font>

/** `missing` are the letters that the font doesn't have. */
export type Writing = { art: Art } | { missing: string[] }

const size = 100

const has = (font: Font, letter: string) => font.charToGlyphIndex(letter) > 0

/** The parts that a text takes, in order. A part is loaded only when those before it lack a letter. */
const fontsFor = async (letters: string[], loads: readonly LoadFont[]): Promise<Font[]> => {
  const [load, ...others] = loads
  if (load === undefined || letters.length === 0) return []
  const font = await load()
  const rest = letters.filter((letter) => !has(font, letter))
  return [font, ...(await fontsFor(rest, others))]
}

/** Sets a text in handwriting, as outlines, so that nobody needs the font to see it. */
export const write = async (text: string, loads: readonly LoadFont[]): Promise<Writing> => {
  const letters = Array.from(text.normalize("NFC").trim().replace(/\s+/g, " "))
  const fonts = await fontsFor(letters, loads)
  const missing = letters.filter((letter) => !fonts.some((font) => has(font, letter)))
  if (missing.length > 0) return { missing: [...new Set(missing)] }

  const paths: string[] = []
  const corners: Point[] = []
  let x = 0
  for (const [index, letter] of letters.entries()) {
    const font = fonts.find((candidate) => has(candidate, letter))
    if (font === undefined) continue
    const glyph = font.charToGlyph(letter)
    const path = glyph.getPath(x, 0, size)
    if (path.commands.length > 0) {
      const { x1, y1, x2, y2 } = path.getBoundingBox()
      paths.push(path.toPathData(2))
      corners.push([x1, y1], [x2, y2])
    }
    const next = letters[index + 1]
    const kerning =
      next !== undefined && has(font, next)
        ? font.getKerningValue(glyph, font.charToGlyph(next))
        : 0
    x += (((glyph.advanceWidth ?? 0) + kerning) * size) / font.unitsPerEm
  }
  return { art: { paths, box: boxAround(corners) } }
}
