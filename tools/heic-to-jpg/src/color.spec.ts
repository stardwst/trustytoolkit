import { rgbOnly } from "@trustytoolkit/image/converter/picture"
import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import { profileFor } from "./color.ts"

/** The three numbers of a tag in an ICC profile. */
const position = (profile: Uint8Array, name: string): number[] => {
  const view = new DataView(profile.buffer)
  const textAt = (at: number) => String.fromCharCode(...profile.subarray(at, at + 4))
  const entry = Array.from({ length: view.getUint32(128) }, (_, index) => 132 + index * 12).find(
    (at) => textAt(at) === name,
  )
  const start = view.getUint32((entry ?? 0) + 4)
  return [8, 12, 16].map((at) => view.getInt32(start + at) / 65536)
}

const profileOf = (primaries: number, transfer: number): Uint8Array => {
  const profile = profileFor(primaries, transfer, 6)
  if (profile === undefined || profile === "unknown") throw new Error("There is no profile.")
  return profile
}

describe("colors stated as numbers", () => {
  context("when they are Display P3", () => {
    it("become a profile with the colors of Apple's", () => {
      const profile = profileOf(12, 13)
      expect(rgbOnly(profileOf(12, 13) as Uint8Array<ArrayBuffer>)).toBeDefined()
      expect(new DataView(profile.buffer).getUint32(0)).toBe(profile.length)
      const published = {
        rXYZ: [0.5151, 0.2412, -0.0011],
        gXYZ: [0.292, 0.6922, 0.0419],
        bXYZ: [0.1571, 0.0666, 0.7841],
      }
      for (const [name, values] of Object.entries(published)) {
        position(profile, name).forEach((value, at) => expect(value).toBeCloseTo(values[at]!, 3))
      }
    })
  })

  context("when they are sRGB's, or left open", () => {
    it("need no profile", () => {
      expect(profileFor(1, 13, 6)).toBeUndefined()
      expect(profileFor(1, 1, 1)).toBeUndefined()
      expect(profileFor(2, 2, 2)).toBeUndefined()
    })
  })

  context("when they are for HDR", () => {
    it("leaves it to what is said about HDR", () => {
      expect(profileFor(9, 16, 9)).toBeUndefined()
      expect(profileFor(9, 18, 9)).toBeUndefined()
    })
  })

  context("when they can't be carried over", () => {
    it("says so", () => {
      expect(profileFor(10, 13, 6)).toBe("unknown")
      expect(profileFor(12, 9, 6)).toBe("unknown")
      expect(profileFor(12, 13, 14)).toBe("unknown")
    })
  })
})
