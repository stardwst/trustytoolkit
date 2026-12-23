import { isLacking } from "./browser.ts"
import { context, describe, expect, it, vi } from "./test.ts"

const parts = ["OffscreenCanvas", "CompressionStream", "WebAssembly"]

describe("isLacking", () => {
  context("when the browser has all that the tools need", () => {
    it("is false", () => {
      parts.forEach((name) => vi.stubGlobal(name, {}))
      expect(isLacking()).toBe(false)
      vi.unstubAllGlobals()
    })
  })

  for (const missing of parts) {
    context(`when there is no ${missing}`, () => {
      it("is true", () => {
        parts.forEach((name) => vi.stubGlobal(name, {}))
        Reflect.deleteProperty(globalThis, missing)
        expect(isLacking()).toBe(true)
        vi.unstubAllGlobals()
      })
    })
  }
})
