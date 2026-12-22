import { readFileSync } from "node:fs"
import { join } from "node:path"

import { describe, expect, it } from "@trustytoolkit/utils/test"

const css = readFileSync(join(import.meta.dirname, "theme.css"), "utf8")

const luminance = (token: string): number => {
  const hex = new RegExp(`--color-${token}: #([0-9a-f]{6});`).exec(css)?.[1]
  if (hex === undefined) throw new Error(`The theme has no ${token}`)
  const [r = 0, g = 0, b = 0] = [0, 2, 4]
    .map((start) => Number.parseInt(hex.slice(start, start + 2), 16) / 255)
    .map((value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

const contrast = (one: string, other: string): number => {
  const [dark = 0, light = 0] = [luminance(one), luminance(other)].toSorted((a, b) => a - b)
  return (light + 0.05) / (dark + 0.05)
}

describe("theme", () => {
  it.each([
    ["ink", ["canvas", "sunken", "surface", "brand-soft", "signal", "signal-soft", "danger-soft"]],
    ["muted", ["canvas", "sunken", "surface", "danger-soft"]],
    ["on-brand", ["brand", "brand-strong"]],
    ["danger", ["canvas", "surface", "danger-soft"]],
  ])("keeps text in %s readable", (text, backgrounds) => {
    const hard = backgrounds.filter((background) => contrast(text, background) < 4.5)
    expect(hard).toEqual([])
  })

  it.each([
    ["edge", ["canvas", "surface"]],
    ["brand", ["canvas", "surface", "brand-soft"]],
  ])("keeps lines and icons in %s easy to find", (line, backgrounds) => {
    const faint = backgrounds.filter((background) => contrast(line, background) < 3)
    expect(faint).toEqual([])
  })
})
