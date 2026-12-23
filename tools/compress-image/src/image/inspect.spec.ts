import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import { ascii, jpeg, png, webp } from "./fixtures.ts"
import { inspect } from "./inspect.ts"

describe("inspect", () => {
  it("tells the format by the content", () => {
    expect(inspect(jpeg())).toMatchObject({ format: "jpeg" })
    expect(inspect(png())).toMatchObject({ format: "png", palette: false })
    expect(inspect(webp(["VP8 ", "photo"]))).toMatchObject({ format: "webp", lossless: false })
  })

  it("tells graphics from photos where the format has both", () => {
    expect(inspect(png([], 3))).toMatchObject({ palette: true })
    expect(inspect(webp(["VP8L", "logo"]))).toMatchObject({ lossless: true })
  })

  context("when an image is animated", () => {
    it("says so, as only its first picture would be left", () => {
      expect(inspect(png([["acTL", "12345678"]]))).toEqual({ problem: "animated" })
      expect(inspect(webp(["VP8X", "0123456789"], ["ANIM", "123456"]))).toEqual({
        problem: "animated",
      })
    })
  })

  context("when a file is something else", () => {
    it("says that it isn't one of the formats", () => {
      expect(inspect(ascii("GIF89a"))).toEqual({ problem: "format" })
      expect(inspect(new Uint8Array())).toEqual({ problem: "format" })
    })
  })

  context("when a file is cut short", () => {
    it("says that it is damaged", () => {
      expect(inspect(png().subarray(0, 40))).toEqual({ problem: "damaged" })
      expect(inspect(webp(["VP8 ", "a long photo"]).subarray(0, 24))).toEqual({
        problem: "damaged",
      })
    })
  })
})
