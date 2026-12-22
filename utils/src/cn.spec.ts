import { describe, expect, it } from "vitest"

import { cn } from "./cn.ts"

describe("cn", () => {
  it("keeps the last of two conflicting utilities", () => {
    expect(cn("px-4 py-2", "px-2")).toBe("py-2 px-2")
  })

  it("treats the design system's colors as colors", () => {
    expect(cn("text-sm text-ink", "text-muted")).toBe("text-sm text-muted")
    expect(cn("border border-ink", "border-surface")).toBe("border border-surface")
  })

  it("leaves out what is falsy", () => {
    expect(cn("border", false, undefined, { underline: true, italic: false })).toBe(
      "border underline",
    )
  })
})
