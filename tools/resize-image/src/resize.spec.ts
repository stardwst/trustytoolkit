import type { Recipe } from "@trustytoolkit/compress-image/image/encode"
import type { Kind } from "@trustytoolkit/compress-image/image/inspect"
import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import { resize, type Image } from "./resize.ts"

const original = new Uint8Array(77)
const image = (kind: Partial<Kind>): Image => ({
  width: 40,
  height: 30,
  original,
  bytes: 100,
  kind: { format: "jpeg", lossless: false, palette: false, ...kind },
})

/** Resizes, and lists what the codecs were asked for. */
const run = async (
  from: Image,
  size: { width: number; height: number },
  { few = true, bytes = 5 } = {},
) => {
  const recipes: Recipe[] = []
  const made = await resize(from, size, {
    scale: (to) => ({ ...to, data: new Uint8ClampedArray(to.width * to.height * 4) }),
    encode: (_, recipe) => {
      recipes.push(recipe)
      const refused = recipe.format === "png" && recipe.colors !== undefined && !few
      return Promise.resolve(refused ? undefined : new Uint8Array(bytes))
    },
  })
  return { made, recipes }
}

const half = { width: 20, height: 15 }

describe("resize", () => {
  it("keeps the format", async () => {
    const { made, recipes } = await run(image({}), half)
    expect(made).toMatchObject({ ...half, format: "jpeg", blob: { type: "image/jpeg", size: 5 } })
    expect(recipes).toEqual([{ format: "jpeg", quality: 90 }])
  })

  it("keeps an image without loss if it was saved that way", async () => {
    const webp = await run(image({ format: "webp", lossless: true }), half)
    expect(webp.recipes).toEqual([{ format: "webp", quality: "lossless" }])
    const png = await run(image({ format: "png", lossless: true }), half)
    expect(png.recipes).toEqual([{ format: "png" }])
  })

  context("when the file would grow while its picture shrinks", () => {
    const qualities = ({ recipes }: { recipes: Recipe[] }) =>
      recipes.map((recipe) => "quality" in recipe && recipe.quality)

    it("lowers the quality, as the original's was low too", async () => {
      expect(qualities(await run(image({}), half, { bytes: 101 }))).toEqual([90, 80, 70])
    })

    it("leaves the quality high when the picture grows as well", async () => {
      const large = { width: 80, height: 60 }
      expect(qualities(await run(image({}), large, { bytes: 101 }))).toEqual([90])
    })
  })

  context("when a PNG has a list of colors", () => {
    const graphic = image({ format: "png", lossless: true, palette: true })

    it("keeps to one, unless too much would be lost", async () => {
      expect((await run(graphic, half)).recipes).toHaveLength(1)
      expect((await run(graphic, half, { few: false })).recipes.at(-1)).toEqual({ format: "png" })
    })
  })

  context("when the image already has that size", () => {
    it("doesn't touch its quality", async () => {
      const { made, recipes } = await run(image({}), { width: 40, height: 30 })
      expect(made.blob.size).toBe(original.length)
      expect(recipes).toEqual([])
    })
  })
})
