import { isWhole } from "./checks.ts"
import { kinds, type Barcode, type Type } from "./encode.ts"
import type { Drawing } from "./layout.ts"

const products: Partial<Record<number, Type>> = { 8: "ean8", 12: "upca", 13: "ean13", 14: "itf14" }

/** The type that a product's number calls for, if it was typed whole for another one. */
export const betterType = (typed: string, type: Type): Type | undefined => {
  const digits = typed.replaceAll(/[\s-]/g, "")
  const better = /^\d+$/.test(digits) ? products[digits.length] : undefined
  return better !== undefined && better !== type && isWhole(digits) ? better : undefined
}

/** The last digit, if it was left to the page to work out. */
export const addedDigit = (typed: string, { type, text }: Barcode): string | undefined =>
  "digits" in kinds[type] && typed.replaceAll(/[\s-]/g, "").length < text.length
    ? text.slice(-1)
    : undefined

/** Spaces that came along when a text was copied, and that a scanner would read too. */
export const hasEdges = (typed: string, type: Type): boolean =>
  "allowed" in kinds[type] && typed.trim() !== typed

/** The narrowest print that common scanners read, in centimeters, with the light edges. */
export const printWidth = ({ width }: Drawing, type: Type): number =>
  Math.ceil(width * kinds[type].module.least - 0.001) / 10

/** Common hand scanners take in about ten centimeters at once. */
export const isLong = (drawing: Drawing, type: Type): boolean =>
  type !== "itf14" && printWidth(drawing, type) > 10
