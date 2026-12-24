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
      expect(result).toEqual({ format: "png", width: 30, height: 40 })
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

  context("when a JPG came with a low quality", () => {
    it("doesn't make a part of it larger than all of it was", async () => {
      const { all, recipes } = tools((recipe) =>
        "quality" in recipe && recipe.quality === 90 ? 1500 : 900,
      )
      const { blob } = await crop(image({ format: "jpeg", lossless: false }), area, all)
      expect(blob.size).toBe(900)
      expect(recipes.map((recipe) => "quality" in recipe && recipe.quality)).toEqual([90, 80])
    })
  })

  context("when the frame holds all of the image", () => {
    it("gives back the same picture, not saved again", async () => {
      const { all, recipes } = tools()
      const { blob } = await crop(image({ format: "jpeg", lossless: false }), whole, all)
      expect(blob.size).toBe(7)
      expect(recipes).toEqual([])
    })

    it("writes it anew if it can't be handed back", async () => {
      const { all, recipes } = tools()
      await crop(image({}, { original: undefined }), whole, all)
      expect(recipes).toHaveLength(1)
    })
  })
})
