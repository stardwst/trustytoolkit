import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import type { Recipe } from "../encode.ts"
import type { Kind } from "../inspect.ts"
import { compress, type Image, type Strength, type Tools } from "./compress.ts"

const photo: Kind = { format: "jpeg", lossless: false, palette: false }
const graphic: Kind = { format: "png", lossless: true, palette: false }

const image = (kind: Kind, size: number): Image => ({
  kind,
  original: new Uint8Array(size),
  pixels: { width: 100, height: 100, data: new Uint8ClampedArray(40_000) },
})

const lossy = ({ width, height }: { width: number; height: number }, recipe: Recipe) => {
  if (recipe.format === "png") return recipe.colors ? 0.5 * width * height : width * height
  return recipe.quality === "lossless" ? 2000 : (recipe.quality / 100) * width * height
}

/** Codecs whose files are as large as a made-up rule says, so that the choices can be seen. */
const tools = (packed = 1): Tools => ({
  encode: (pixels, recipe) => Promise.resolve(new Uint8Array(Math.round(lossy(pixels, recipe)))),
  repack: (bytes) => Promise.resolve(new Uint8Array(Math.round(bytes.length * packed))),
  scale: (pixels, size) => ({ ...pixels, ...size }),
})

describe("compress", () => {
  it("makes the file smaller the stronger it is", async () => {
    const sizes = await Promise.all(
      (["light", "balanced", "strong"] as const).map(async (strength) => {
        const { blob } = await compress(image(photo, 20_000), { strength }, tools())
        return blob.size
      }),
    )
    expect(sizes).toEqual([8500, 7500, 5500])
  })

  context("when each pixel of a JPG has its own color", () => {
    it("keeps it that way at a light setting, and only there", async () => {
      // Its size is all that is told, after how often brightness and the two colors are saved.
      const frame = (light: number) =>
        Uint8Array.from([
          0xff,
          0xd8,
          0xff,
          0xc0,
          0,
          17,
          8,
          0,
          100,
          0,
          100,
          3,
          1,
          light,
          0,
          2,
          0x11,
          1,
          3,
          0x11,
          1,
          ...new Uint8Array(20_000),
        ])
      const chromaFor = async (original: Uint8Array<ArrayBuffer>, strength: Strength) => {
        const recipes: Recipe[] = []
        const { encode, ...rest } = tools()
        const noting: Tools["encode"] = (pixels, recipe) => {
          recipes.push(recipe)
          return encode(pixels, recipe)
        }
        await compress({ ...image(photo, 0), original }, { strength }, { ...rest, encode: noting })
        const [recipe] = recipes
        return recipe?.format === "jpeg" ? recipe.chroma : "none"
      }
      expect(await chromaFor(frame(0x11), "light")).toBe(1)
      expect(await chromaFor(frame(0x22), "light")).toBe(2)
      expect(await chromaFor(frame(0x11), "balanced")).toBeUndefined()
    })
  })

  context("when browsers don't agree on what is see-through in a PNG", () => {
    it("only packs it, and loses colors only for a limit", async () => {
      const unclear = { ...image(graphic, 20_000), unclear: true }
      for (const strength of ["light", "balanced", "strong"] as const) {
        // oxlint-disable-next-line no-await-in-loop
        const result = await compress(unclear, { strength }, tools(0.9))
        expect(result).toMatchObject({ kept: true, blob: { size: 18_000 } })
      }
      const { kept } = await compress(unclear, { limit: 6000 }, tools(0.9))
      expect(kept).toBe(false)
    })
  })

  context("when a lower quality makes a tiny file larger", () => {
    it("never lets a stronger setting give a larger file", async () => {
      const contrary: Tools = {
        ...tools(),
        encode: (_, recipe) =>
          Promise.resolve(
            new Uint8Array(recipe.format === "png" ? 0 : 500 - Number(recipe.quality)),
          ),
      }
      for (const strength of ["light", "balanced", "strong"] as const) {
        // oxlint-disable-next-line no-await-in-loop
        const result = await compress(image(photo, 600), { strength }, contrary)
        expect(result.blob.size).toBe(415)
      }
    })
  })

  context("when the file can hardly get smaller", () => {
    it("keeps the original's pixels rather than make it larger or worse", async () => {
      for (const size of [3000, 7600]) {
        // oxlint-disable-next-line no-await-in-loop
        const result = await compress(image(photo, size), { strength: "balanced" }, tools())
        expect(result).toMatchObject({ kept: true, blob: { size } })
      }
    })
  })

  context("when a PNG is compressed lightly", () => {
    it("only packs it more tightly", async () => {
      const result = await compress(image(graphic, 20_000), { strength: "light" }, tools(0.8))
      expect(result).toMatchObject({ kept: true, blob: { size: 16_000 } })
    })
  })

  context("when a PNG is reduced to a list of colors", () => {
    /** Files of the given sizes: packed, with 256 colors, and with 128. */
    const sizes = async (packed: number, many: number, few: number) => {
      const fake: Tools = {
        ...tools(),
        encode: (_, recipe) =>
          Promise.resolve(
            new Uint8Array(recipe.format === "png" && recipe.colors?.count === 128 ? few : many),
          ),
        repack: () => Promise.resolve(new Uint8Array(packed)),
      }
      const results = await Promise.all(
        (["light", "balanced", "strong"] as const).map((strength) =>
          compress(image(graphic, 20_000), { strength }, fake),
        ),
      )
      return results.map(({ blob, kept }) => [blob.size, kept])
    }

    it("never lets a stronger setting give a larger file", async () => {
      expect(await sizes(9000, 4000, 5000)).toEqual([
        [9000, true],
        [4000, false],
        [4000, false],
      ])
    })

    it("keeps every pixel unless losing some saves 5% over packing", async () => {
      expect(await sizes(4000, 3900, 5000)).toEqual([
        [4000, true],
        [4000, true],
        [4000, true],
      ])
    })
  })

  context("when a WebP was saved without loss", () => {
    it("stays without loss if that is smaller", async () => {
      const logo: Kind = { format: "webp", lossless: true, palette: false }
      const result = await compress(image(logo, 9000), { strength: "strong" }, tools())
      expect(result.blob.size).toBe(2000)
    })
  })

  context("when a PNG has more pixels than a list of colors can be made for", () => {
    const large: Image = {
      kind: graphic,
      original: new Uint8Array(30_000),
      pixels: { width: 6000, height: 4000, data: new Uint8ClampedArray() },
    }
    const sizes: number[] = []
    // A file is as large as one for every 1000 pixels, and a list only comes up to 4096 × 4096.
    const limited: Tools = {
      encode: (pixels, recipe) => {
        const area = pixels.width * pixels.height
        sizes.push(area)
        const refused = recipe.format === "png" && recipe.colors && area > 4096 * 4096
        return Promise.resolve(refused ? undefined : new Uint8Array(Math.round(area / 1000)))
      },
      repack: (bytes) => Promise.resolve(bytes),
      scale: (pixels, size) => ({ ...pixels, ...size }),
    }

    it("keeps its pixels at every strength", async () => {
      for (const strength of ["light", "balanced", "strong"] as const) {
        // oxlint-disable-next-line no-await-in-loop
        const result = await compress(large, { strength }, limited)
        expect(result).toMatchObject({ width: 6000, height: 4000, kept: true })
      }
    })

    it("loses only as many as a list needs, if that gets it under the limit", async () => {
      const result = await compress(large, { limit: 20_000 }, limited)
      expect(result).toMatchObject({ width: 5016, height: 3344, fits: true, kept: false })
    })
  })

  context("when the original is damaged and can't be handed back", () => {
    const damaged = (size: number, kind = photo) => ({ ...image(kind, size), damaged: true })

    it("takes any smaller file, if need be with a stronger setting", async () => {
      const results = await Promise.all(
        [8600, 8000, 6000].flatMap((size) =>
          [{ strength: "light" } as const, { limit: 50_000 }].map((goal) =>
            compress(damaged(size), goal, tools()),
          ),
        ),
      )
      expect(results.map(({ blob, kept }) => [blob.size, kept])).toEqual([
        [8500, false],
        [8500, false],
        [7500, false],
        [7500, false],
        [5500, false],
        [5500, false],
      ])
    })

    it("tells if there is none", async () => {
      for (const goal of [{ strength: "light" }, { limit: 50_000 }] as const) {
        // oxlint-disable-next-line no-await-in-loop
        expect((await compress(damaged(5000), goal, tools())).kept).toBe(true)
      }
    })

    it("writes a PNG anew, which costs it nothing", async () => {
      const result = await compress(damaged(3000, graphic), { strength: "light" }, tools())
      expect(result.kept).toBe(false)
    })
  })

  context("when the original shows sideways", () => {
    const turned: Kind = { format: "webp", lossless: false, palette: false }
    const sideways = { ...image(turned, 3000), sideways: true }

    it("writes the picture anew, even if that makes the file larger", async () => {
      for (const goal of [{ strength: "balanced" }, { limit: 10_000 }] as const) {
        // oxlint-disable-next-line no-await-in-loop
        const result = await compress(sideways, goal, tools())
        expect(result).toMatchObject({ kept: false, fits: true })
        expect(result.blob.size).toBeGreaterThan(3000)
      }
    })

    it("turns one saved without loss the same way, if that fits the limit", async () => {
      const logo = { ...sideways, kind: { ...turned, lossless: true } }
      const result = await compress(logo, { limit: 2500 }, tools())
      expect(result.blob.size).toBe(2000)
    })
  })

  context("when a PNG shows sideways", () => {
    const sideways = { ...image(graphic, 3000), sideways: true }

    it("never hands back the original, however little there is to save", async () => {
      const larger: Tools = { ...tools(), encode: () => Promise.resolve(new Uint8Array(3500)) }
      for (const goal of [
        { strength: "light" },
        { strength: "balanced" },
        { strength: "strong" },
        { limit: 10_000 },
      ] as const) {
        // oxlint-disable-next-line no-await-in-loop
        const result = await compress(sideways, goal, larger)
        expect(result).toMatchObject({ kept: false, blob: { size: 3500 } })
      }
    })
  })

  context("when there is a limit", () => {
    it("leaves a file alone that is already under it", async () => {
      const result = await compress(image(photo, 9000), { limit: 9000 }, tools())
      expect(result).toMatchObject({ kept: true, fits: true, blob: { size: 9000 } })
    })

    it("lowers the quality first", async () => {
      const result = await compress(image(photo, 20_000), { limit: 7000 }, tools())
      expect(result).toMatchObject({ width: 100, height: 100, fits: true })
      expect(result.blob.size).toBeLessThanOrEqual(7000)
      expect(result.blob.size).toBeGreaterThan(6400)
    })

    it("then takes away pixels, and keeps the proportions", async () => {
      for (const kind of [photo, graphic]) {
        // oxlint-disable-next-line no-await-in-loop
        const result = await compress(image(kind, 20_000), { limit: 1000 }, tools())
        expect(result.fits).toBe(true)
        expect(result.width).toBeLessThan(60)
        expect(result.width).toBe(result.height)
        expect(result.blob.size).toBeLessThanOrEqual(1000)
      }
    })

    it("says so if nothing is small enough", async () => {
      const heavy: Tools = { ...tools(), encode: () => Promise.resolve(new Uint8Array(500)) }
      const result = await compress(image(photo, 20_000), { limit: 100 }, heavy)
      expect(result).toMatchObject({ fits: false, blob: { size: 500 } })
    })
  })
})
