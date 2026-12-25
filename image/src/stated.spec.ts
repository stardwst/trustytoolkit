import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import { profileFor } from "./color.ts"
import { concat, png, webp, type Bytes } from "./fixtures.ts"
import { colorsOfPixels } from "./stated.ts"

const displayP3 = profileFor(12, 13, 0) as Bytes

const segment = (marker: number, data: Bytes): Bytes =>
  concat([0xff, marker, (data.length + 2) >> 8, (data.length + 2) & 255], data)

describe("colorsOfPixels", () => {
  it("gives the profile of a WebP", async () => {
    expect(await colorsOfPixels(webp(["ICCP", displayP3]), "webp")).toEqual({ profile: displayP3 })
  })

  it("gives how bright the numbers of a PNG are, if it says no more", async () => {
    const { profile, tone } = await colorsOfPixels(
      png([["gAMA", Uint8Array.of(0, 1, 0x86, 0xa0)]]),
      "png",
    )
    expect(profile).toBeUndefined()
    expect(tone?.(0.2)).toBeCloseTo(0.4811, 3)
  })

  it("says that the colors of an HDR picture can't be given", async () => {
    const hdr = png([["cICP", Uint8Array.of(9, 16, 0, 1)]])
    expect((await colorsOfPixels(hdr, "png")).loss).toBe("hdr")
  })

  context("when a JPG is cut short", () => {
    it("still gives its profile, as browsers go by that", async () => {
      const part = concat("ICC_PROFILE\0", [1, 1], displayP3)
      const torn = concat([0xff, 0xd8], segment(0xe2, part), segment(0xda, concat("scan")), [1, 2])
      expect((await colorsOfPixels(torn, "jpeg")).profile).toEqual(displayP3)
    })
  })
})
