import { widthOf } from "./picture.ts"
import type { Code } from "./qr/encode.ts"

/** From this version on, a side has about 100 squares, and phones have to come close. */
const dense = 20

export const isDense = ({ version }: Code): boolean => version >= dense

/** What a phone needs for one square, in centimeters, when it is held as people do. */
const square = 0.04
const least = 2

/** The smallest width to print a code at, with its margin, in centimeters and in steps of half. */
export const printWidth = (code: Code): number =>
  Math.max(least, Math.ceil(widthOf(code) * square * 2) / 2)

const scheme = /^[a-z][a-z\d+.-]*:\S+$/iu
const domain = /^(?:[\p{L}\p{N}-]+\.)+\p{L}{2,}(?::\d+)?(?:[/?#]\S*)?$/u

/** An address that phones may not see as one: `example.com/menu`, without what comes before. */
export const lacksScheme = (text: string): boolean => domain.test(text.trim())

/** Spaces or line breaks around a link, which often come along when it is copied. */
export const hasEdges = (text: string): boolean => {
  const link = text.trim()
  return link !== text && (scheme.test(link) || domain.test(link))
}
