import { bare, checkDigit, isWhole, visible } from "./checks.ts"
import { code39 } from "./code39.ts"
import { code128 } from "./code128.ts"
import { ean13, ean8 } from "./ean.ts"
import { itf } from "./itf.ts"

type Kind = {
  draw: (text: string) => string
  /** How many signs of what it draws make a module. */
  signs: 1 | 2
  /** The light modules that a scanner needs on each side. */
  quiet: readonly [left: number, right: number]
  /** How wide a module is in print, in millimeters: at least, and as the SVG has it. */
  module: { least: number; usual: number }
} & (
  | { digits: number }
  /** What a text may have, and how much of it. */
  | { allowed: RegExp; most: number }
)

/** `digits` counts the check digit. Sizes are those of GS1 for shops, and for boxes in a warehouse. */
export const kinds = {
  code128: {
    draw: code128,
    signs: 1,
    quiet: [10, 10],
    module: { least: 0.25, usual: 0.33 },
    allowed: /[ -~]/,
    most: 80,
  },
  ean13: {
    draw: ean13,
    signs: 1,
    quiet: [11, 7],
    module: { least: 0.264, usual: 0.33 },
    digits: 13,
  },
  upca: {
    draw: (digits) => ean13(`0${digits}`),
    signs: 1,
    quiet: [9, 9],
    module: { least: 0.264, usual: 0.33 },
    digits: 12,
  },
  ean8: { draw: ean8, signs: 1, quiet: [7, 7], module: { least: 0.264, usual: 0.33 }, digits: 8 },
  code39: {
    draw: code39,
    signs: 1,
    quiet: [10, 10],
    module: { least: 0.25, usual: 0.33 },
    allowed: /[0-9A-Z\-. $/+%]/,
    most: 40,
  },
  itf14: {
    draw: itf,
    signs: 2,
    quiet: [10, 10],
    module: { least: 0.495, usual: 0.495 },
    digits: 14,
  },
} satisfies Record<string, Kind>

export type Type = keyof typeof kinds

export const types = Object.keys(kinds) as Type[]

/** `text` is what a scanner reads. `modules` is 1 where it is dark. An ITF-14 has two signs for each module. */
export type Barcode = { type: Type; text: string; modules: string }

export type Problem =
  /** These can't be in such a code. */
  | { problem: "letters"; letters: string[] }
  /** Between two cells that were copied from a table. */
  | { problem: "tab" }
  | { problem: "long"; used: number; most: number }
  /** So many digits more, as beside the barcode of a magazine or book. */
  | { problem: "extra"; digits: number }
  /** Not all digits are there yet. */
  | { problem: "short"; used: number; least: number }
  /** The last digit doesn't fit the others. */
  | { problem: "check"; last: string; right: number }

const strangers = (text: string, allowed: RegExp): Problem | undefined => {
  const found = new Set(Array.from(text).filter((letter) => !allowed.test(letter)))
  if (found.has("\t")) return { problem: "tab" }
  return found.size === 0 ? undefined : { problem: "letters", letters: [...found] }
}

/** How many of the digits are those of a second, small barcode, which only an EAN-13 or a UPC-A can have. */
const extraIn = (text: string, digits: number): number | undefined => {
  const extra = text.length - digits
  if (digits < 12 || !(extra === 2 || extra === 5)) return undefined
  // Fourteen can also be the number of a box.
  const isBox = text.length === 14 && isWhole(text)
  return isWhole(text.slice(0, digits)) && !isBox ? extra : undefined
}

/** Takes numbers as they are printed, with spaces or hyphens between their groups. */
const number = (typed: string, digits: number): string | Problem => {
  const text = bare(typed)
  const used = text.length
  const stranger = strangers(text, /\d/)
  if (stranger) return stranger
  if (used < digits - 1) return { problem: "short", used, least: digits - 1 }
  const extra = extraIn(text, digits)
  if (extra !== undefined) return { problem: "extra", digits: extra }
  if (used > digits) return { problem: "long", used, most: digits }
  if (used === digits - 1) return `${text}${checkDigit(text)}`
  if (isWhole(text)) return text
  return { problem: "check", last: text.slice(-1), right: checkDigit(text.slice(0, -1)) }
}

const words = (typed: string, allowed: RegExp, most: number): string | Problem => {
  const used = typed.length
  return strangers(typed, allowed) ?? (used > most ? { problem: "long", used, most } : typed)
}

/**
 * Text that was copied can hold signs that nobody sees, and spaces that only keep words together. Neither
 * can be in a barcode. Code 39 has no small letters, so they become capitals.
 */
const prepared = (typed: string, type: Type) => {
  const text = visible(typed).replaceAll(/\p{Zs}/gu, " ")
  return type === "code39" ? text.replaceAll(/[a-z]/g, (letter) => letter.toUpperCase()) : text
}

export const encode = (typed: string, type: Type): Barcode | Problem => {
  const kind: Kind = kinds[type]
  const text =
    "digits" in kind
      ? number(typed, kind.digits)
      : words(prepared(typed, type), kind.allowed, kind.most)
  return typeof text === "string" ? { type, text, modules: kind.draw(text) } : text
}
