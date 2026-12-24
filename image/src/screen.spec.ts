import { afterEach, context, describe, expect, it, vi } from "@trustytoolkit/utils/test"

import { png } from "./fixtures.ts"

/** A browser whose canvas gives this color for the pixel that is known. */
const browser = (...color: number[]) => {
  const brush = { drawImage: () => {}, getImageData: () => ({ data: [...color, 255] }) }
  vi.stubGlobal("createImageBitmap", async () => ({ close: () => {} }))
  vi.stubGlobal(
    "OffscreenCanvas",
    class {
      getContext = () => brush
    },
  )
}

/** As a new worker has it, which hasn't looked at the browser yet. */
const careFor = async (bytes: Uint8Array) => (await import("./screen.ts")).careFor(bytes, "png")

const p3 = png([["cICP", Uint8Array.of(12, 13, 0, 1)]])

describe("careFor", () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.resetModules()
  })

  context("when the browser keeps the colors of a picture", () => {
    it("leaves it to the browser", async () => {
      browser(200, 16, 47)
      expect(await careFor(png())).toEqual({ options: undefined, adjusted: false })
      expect(await careFor(p3)).toEqual({ options: undefined, adjusted: false })
    })
  })

  context("when the browser fits them to the screen", () => {
    it("has it take the numbers in an sRGB picture as they are", async () => {
      browser(183, 43, 52)
      const care = { options: { colorSpaceConversion: "none" }, adjusted: false }
      expect(await careFor(png())).toEqual(care)
      expect(await careFor(png([["sRGB", "\0"]]))).toEqual(care)
    })

    it("says that the colors of any other are off", async () => {
      browser(183, 43, 52)
      expect(await careFor(p3)).toEqual({ options: undefined, adjusted: true })
    })
  })
})
