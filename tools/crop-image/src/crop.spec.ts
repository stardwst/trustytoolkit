import type { Recipe } from "@trustytoolkit/image/encode"
import type { Kind } from "@trustytoolkit/image/inspect"
import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import { crop, type Image, type Tools } from "./crop.ts"
import type { Area } from "./frame.ts"

const area: Area = { left: 10, top: 20, width: 30, height: 40 }
const whole: Area = { left: 0, top: 0, width: 100, height: 80 }

const image = (kind: Partial<Kind>, more: Partial<Image> = {}): Image => ({
  width: 100,
  height: 80,
  bytes: 1000,
  chroma: 1,
  original: new Uint8Array(7),
  kind: { format: "png", lossless: true, palette: false, ...kind },
  ...more,
})

/** Notes what is asked for, and gives a file whose size depends on the quality. */
const tools = (sizeOf: (recipe: Recipe) => number = () => 500) => {
  const recipes: Recipe[] = []
  const cuts: Area[] = []
  const all: Tools = {
    encode: (_, recipe) => {
      recipes.push(recipe)
      return Promise.resolve(new Uint8Array(sizeOf(recipe)))
    },
    cut: (part) => {
      cuts.push(part)
      return { width: part.width, height: part.height, data: new Uint8ClampedArray() }
    },
  }
  return { all, recipes, cuts }
}

describe("cropping", () => {
  context("when a part of an image is kept", () => {
    it("cuts exactly that, and stays in the format", async () => {
      const { all, recipes, cuts } = tools()
      const { blob, ...result } = await crop(image({}), area, all)
      expect(result).toEqual({ format: "png", quality: undefined, width: 30, height: 40 })
      expect(blob.type).toBe("image/png")
      expect(cuts).toEqual([area])
      expect(recipes).toEqual([{ format: "png" }])
    })
  })

  context("when a WebP was saved without loss", () => {
    it("saves the part without loss too", async () => {
      const { all, recipes } = tools()
      await crop(image({ format: "webp", lossless: true }), area, all)
      expect(recipes).toEqual([{ format: "webp", quality: "lossless" }])
    })
  })

  context("when a part would take more bytes than all of the image did", () => {
    const heavy = (quality: number) => (recipe: Recipe) =>
      "quality" in recipe && Number(recipe.quality) >= quality ? 1500 : 900

    it("lowers the quality, as that of the image was low too", async () => {
      const { all, recipes } = tools(heavy(90))
      const { blob, quality } = await crop(image({ format: "jpeg", lossless: false }), area, all)
      expect([blob.size, quality]).toEqual([900, 80])
      expect(recipes).toEqual([
        { format: "jpeg", quality: 90, chroma: 1 },
        { format: "jpeg", quality: 80, chroma: 1 },
      ])
    })

    it("first saves the colors as coarse as they came, and never coarser", async () => {
      const { all, recipes } = tools((recipe) =>
        "chroma" in recipe && recipe.chroma === 2 ? 900 : 1500,
      )
      const source = image({ format: "jpeg", lossless: false }, { chroma: 2 })
      expect((await crop(source, area, all)).quality).toBe(90)
      expect(recipes.at(-1)).toEqual({ format: "jpeg", quality: 90, chroma: 2 })
    })

    it("stops at 80, even if it is still larger", async () => {
      for (const format of ["jpeg", "webp"] as const) {
        const { all } = tools(heavy(0))
        // oxlint-disable-next-line no-await-in-loop
        const { blob, quality } = await crop(image({ format, lossless: false }), area, all)
        expect([blob.size, quality]).toEqual([1500, 80])
      }
    })
  })

  context("when the frame holds all of the image", () => {
    it("gives back the same picture, not saved again", async () => {
      const { all, recipes } = tools()
      const { blob, quality } = await crop(image({ format: "jpeg", lossless: false }), whole, all)
      expect(blob.size).toBe(7)
      expect(quality).toBeUndefined()
      expect(recipes).toEqual([])
    })

    it("writes it anew if it can't be handed back", async () => {
      const { all, recipes } = tools()
      await crop(image({}, { original: undefined }), whole, all)
      expect(recipes).toHaveLength(1)
    })
  })
})
