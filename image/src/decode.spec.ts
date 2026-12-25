import { afterEach, context, describe, expect, it, vi } from "@trustytoolkit/utils/test"

import { decodeAsStored } from "./decode.ts"

const file = new Blob()

/** A browser that decodes to a picture of 9 by 5 pixels, clear where `isClear` says so. */
const pretend = (isClear: (x: number, y: number) => boolean) => {
  const bitmap = { width: 9, height: 5, close: vi.fn() }
  let alpha = 0
  const brush = {
    clearRect: () => {
      alpha = 0
    },
    drawImage: (_: unknown, x: number, y: number) => {
      alpha = isClear(x, y) ? 0 : 255
    },
    getImageData: () => ({ data: [0, 0, 0, alpha] }),
  }
  // It is also asked for a sample, to see whether it keeps colors.
  const sample = { width: 1, height: 1, close: () => {} }
  vi.stubGlobal("createImageBitmap", async (blob: Blob) => (blob === file ? bitmap : sample))
  vi.stubGlobal(
    "OffscreenCanvas",
    class {
      getContext = () => brush
    },
  )
  return bitmap
}

describe("decoding a JPG", () => {
  afterEach(() => vi.unstubAllGlobals())

  it("gives the picture", async () => {
    const bitmap = pretend(() => false)
    expect((await decodeAsStored(file, new Uint8Array(), "jpeg")).bitmap).toBe(bitmap)
    expect(bitmap.close).not.toHaveBeenCalled()
  })

  context("when the browser gives an empty picture for a file that is cut short", () => {
    it("doesn't take it, also if only the end is missing", async () => {
      for (const isClear of [() => true, (_: number, y: number) => y > 3]) {
        const bitmap = pretend(isClear)
        // oxlint-disable-next-line no-await-in-loop
        await expect(decodeAsStored(file, new Uint8Array(), "jpeg")).rejects.toThrow("damaged")
        expect(bitmap.close).toHaveBeenCalled()
      }
    })
  })
})

describe("decoding a WebP", () => {
  it("lets it be transparent", async () => {
    const bitmap = pretend(() => true)
    const { bitmap: decoded } = await decodeAsStored(file, new Uint8Array(12), "webp")
    expect(decoded).toBe(bitmap)
    vi.unstubAllGlobals()
  })
})
