import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import { gamma, profileFor, screenProfile, srgb, srgbPrimaries } from "./color.ts"
import { ascii, type Bytes } from "./fixtures.ts"
import { toUsual } from "./usual.ts"

const displayP3 = profileFor(12, 13, 0) as Bytes

const changed = (stated: Parameters<typeof toUsual>[0], ...pixel: number[]): number[] => {
  const pixels = Uint8ClampedArray.from(pixel)
  toUsual(stated)?.(pixels)
  return [...pixels]
}

/** Gives a part of a profile another name. */
const renamed = (profile: Bytes, from: string, to: string): Bytes => {
  const result = profile.slice()
  const names = new TextDecoder("latin1").decode(profile.subarray(132, 260))
  result.set(ascii(to), 132 + names.indexOf(from))
  return result
}

/** A profile whose red has another curve than its green and blue, as one of a measured screen. */
const measured = (): Bytes => {
  const profile = screenProfile(srgbPrimaries, srgb)
  const curve = screenProfile(srgbPrimaries, gamma(1))
  const entryOf = (bytes: Bytes, name: string) =>
    132 + new TextDecoder("latin1").decode(bytes.subarray(132, 260)).indexOf(name)
  const [own, other] = [new DataView(profile.buffer), new DataView(curve.buffer)]
  const start = other.getUint32(entryOf(curve, "rTRC") + 4)
  const size = other.getUint32(entryOf(curve, "rTRC") + 8)
  own.setUint32(entryOf(profile, "rTRC") + 4, profile.length)
  own.setUint32(entryOf(profile, "rTRC") + 8, size)
  return Uint8Array.from([...profile, ...curve.subarray(start, start + size)])
}

describe("toUsual", () => {
  it("gives the same color in the numbers of ordinary screens", () => {
    // What all three browsers make of it.
    expect(changed({ profile: displayP3 }, 120, 160, 80, 255)).toEqual([108, 161, 67, 255])
    expect(changed({ profile: displayP3 }, 90, 90, 90, 255)).toEqual([90, 90, 90, 255])
  })

  it("takes the closest that ordinary screens have for a color beyond them", () => {
    expect(changed({ profile: displayP3 }, 255, 0, 0, 255)).toEqual([255, 0, 0, 255])
  })

  it("leaves how opaque a pixel is", () => {
    expect(changed({ profile: displayP3 }, 120, 160, 80, 128)[3]).toBe(128)
  })

  it("uses the curve of each color", () => {
    // Half of the light takes 188, as screens store it.
    expect(changed({ profile: measured() }, 128, 128, 128, 255)).toEqual([188, 128, 128, 255])
  })

  context("when a file only says how bright its numbers are", () => {
    it("changes that alone", () => {
      const tone = (value: number) => value ** 0.5
      expect(changed({ tone }, 64, 0, 255, 255)).toEqual([128, 0, 255, 255])
    })
  })

  context("when a profile has tables, or is broken", () => {
    it("doesn't guess", () => {
      expect(toUsual({ profile: renamed(displayP3, "cprt", "A2B0") })).toBeUndefined()
      expect(toUsual({ profile: renamed(displayP3, "gXYZ", "none") })).toBeUndefined()
      expect(toUsual({ profile: displayP3.slice(0, 300) })).toBeUndefined()
    })
  })
})
