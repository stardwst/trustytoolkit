import { isLacking, type Part } from "./browser.ts"
import { afterEach, context, describe, expect, it, vi } from "./test.ts"

const parts: Part[] = ["OffscreenCanvas", "CompressionStream", "DecompressionStream", "WebAssembly"]

describe("isLacking", () => {
  afterEach(() => vi.unstubAllGlobals())

  context("when the browser has what is asked for", () => {
    it("is false", () => {
      vi.stubGlobal("OffscreenCanvas", {})
      expect(isLacking(...parts)).toBe(false)
    })
  })

  for (const missing of parts) {
    context(`when there is no ${missing}`, () => {
      it("is true for who needs it, and false for who doesn't", () => {
        parts.forEach((name) =>
          vi.stubGlobal(name, name in globalThis ? Reflect.get(globalThis, name) : {}),
        )
        Reflect.deleteProperty(globalThis, missing)
        expect(isLacking(missing)).toBe(true)
        expect(isLacking(...parts.filter((name) => name !== missing))).toBe(false)
      })
    })
  }

  context("when the browser refuses to run WebAssembly", () => {
    it("is true, as if it had none", () => {
      vi.spyOn(WebAssembly, "Module").mockImplementation(() => {
        throw new WebAssembly.CompileError("Blocked.")
      })
      expect(isLacking("WebAssembly")).toBe(true)
      vi.restoreAllMocks()
    })
  })
})
