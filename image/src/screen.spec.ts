import { afterEach, context, describe, expect, it, vi } from "@trustytoolkit/utils/test"

import { png, type Bytes } from "./fixtures.ts"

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
const careFor = async (bytes: Bytes) => (await import("./screen.ts")).careFor(bytes, "png")

const p3 = png([["cICP", Uint8Array.of(12, 13, 0, 1)]])

describe("careFor", () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.resetModules()
  })

  context("when the browser keeps the colors of a picture", () => {
    it("leaves it to the browser", async () => {
      browser(200, 16, 47)
      expect(await careFor(png())).toEqual({ adjusted: false })
      expect(await careFor(p3)).toEqual({ adjusted: false })
    })
  })

  context("when the browser fits them to the screen", () => {
    it("has it take the numbers in an sRGB picture as they are", async () => {
      browser(183, 43, 52)
      const care = { options: { colorSpaceConversion: "none" }, adjusted: false }
      expect(await careFor(png())).toEqual(care)
      expect(await careFor(png([["sRGB", "\0"]]))).toEqual(care)
    })

    it("turns the numbers of any other into sRGB", async () => {
      browser(183, 43, 52)
      const { options, change, adjusted } = await careFor(p3)
      expect([options, adjusted]).toEqual([{ colorSpaceConversion: "none" }, false])
      const pixels = Uint8ClampedArray.of(200, 16, 46, 255)
      change?.(pixels)
      expect([...pixels]).toEqual([219, 0, 37, 255])
    })

    it("takes the numbers as they are if what a file says about them makes no sense", async () => {
      browser(183, 43, 52)
      const care = { options: { colorSpaceConversion: "none" }, adjusted: false }
      expect(await careFor(png([["iCCP", "name\0\0junk"]]))).toEqual(care)
    })

    it("says that the colors are off if there is no way to keep them", async () => {
      browser(183, 43, 52)
      const hdr = png([["cICP", Uint8Array.of(9, 16, 0, 1)]])
      expect(await careFor(hdr)).toEqual({ adjusted: true })
    })
  })
})
