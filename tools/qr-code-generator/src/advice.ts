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
const label = "[\\p{L}\\p{N}][\\p{L}\\p{M}\\p{N}-]*"
const domain = new RegExp(
  `^(?:(?:${label}\\.)+(?:\\p{L}[\\p{L}\\p{M}]+|xn--[a-z\\d-]+)|\\d{1,3}(?:\\.\\d{1,3}){3})(?::\\d+)?(?:[/?#]\\S*)?$`,
  "iu",
)

/**
 * Characters that nobody sees, such as a zero-width space or a soft hyphen. Two of them join and part
 * letters in Persian, Hindi and emoji, so they count only at the edge of a word. Those that pick the
 * look of the character before them don't count.
 */
const hidden =
  /(?![\u200C\u200D\p{Variation_Selector}])\p{Default_Ignorable_Code_Point}|(?<=^|[\s/?#&=.:])[\u200C\u200D]|[\u200C\u200D](?=$|[\s/?#&=.:])/gu

const visible = (text: string): string => text.replace(hidden, "").trim()

const isWebLink = (text: string): boolean => /^https?:\/\//i.test(text)

const isLink = (text: string): boolean => scheme.test(text) || domain.test(text)

/** An address that phones may not see as one: `example.com/menu`, without what comes before. */
export const lacksScheme = (text: string): boolean => domain.test(visible(text))

/** Spaces or line breaks around a link, which often come along when it is copied. */
export const hasEdges = (text: string): boolean => {
  const seen = text.replace(hidden, "")
  return seen.trim() !== seen && isLink(seen.trim())
}

/** Characters in or around a link that nobody sees, which come along from chats and documents. */
export const hasHidden = (text: string): boolean => {
  const link = visible(text)
  return text.replace(hidden, "") !== text && (isWebLink(link) || isLink(link))
}

/** A web address with a space or a line break in it, as when it was broken over two lines. */
export const isBroken = (text: string): boolean => {
  const link = visible(text)
  return isWebLink(link) && /\s/.test(link)
}
