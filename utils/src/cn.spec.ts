import { cn } from "./cn.ts"
import { context, describe, expect, it } from "./test.ts"

describe("cn", () => {
  context("when two utilities conflict", () => {
    it("keeps the last one", () => {
      expect(cn("px-4 py-2", "px-2")).toBe("py-2 px-2")
    })

    it("treats the theme's colors as colors", () => {
      expect(cn("text-sm text-ink", "text-muted")).toBe("text-sm text-muted")
      expect(cn("border border-ink", "border-surface")).toBe("border border-surface")
    })
  })

  context("when a utility uses one of the theme's own names", () => {
    it("tells a size from a color", () => {
      expect(cn("text-lead text-muted", "text-heading")).toBe("text-muted text-heading")
      expect(cn("shadow-key", "shadow-none")).toBe("shadow-none")
      expect(cn("min-h-control", "min-h-32")).toBe("min-h-32")
    })
  })

  context("when a value is falsy", () => {
    it("leaves it out", () => {
      expect(cn("border", false, undefined, { underline: true, italic: false })).toBe(
        "border underline",
      )
    })
  })
})
