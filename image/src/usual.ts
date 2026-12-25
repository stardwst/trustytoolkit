import { inverse, product, screenProfile, srgb, srgbPrimaries, type Matrix } from "./color.ts"
import { lightsIn, positionIn } from "./converter/onScreen.ts"
import type { Tone } from "./converter/pngColors.ts"
import { colorOf } from "./scale.ts"

type Bytes = Uint8Array<ArrayBuffer>

/** Changes pixels in place. How opaque they are stays. */
export type Change = (pixels: Uint8ClampedArray) => void

/** How much of X, Y and Z each of a profile's colors has. */
const matrixOf = (profile: Bytes): Matrix | undefined => {
  const [red, green, blue] = ["rXYZ", "gXYZ", "bXYZ"].map((name) => positionIn(profile, name))
  if (!red || !green || !blue) return undefined
  return [0, 1, 2].map((axis) => [red, green, blue].map((color) => color[axis])) as Matrix
}

/**
 * How to turn numbers that stand for the colors of a profile into those of ordinary screens. What lies
 * beyond them becomes the closest that they have, as when a browser does it. `undefined` if the profile
 * isn't a simple one, but has tables, as some for scanners do.
 */
export const toUsual = ({
  profile,
  tone,
}: {
  profile?: Bytes
  tone?: Tone
}): Change | undefined => {
  const screen = screenProfile(srgbPrimaries, srgb)
  const stated = profile ?? (tone && screen)
  const lights = stated && lightsIn(stated)
  const own = stated && matrixOf(stated)
  const usual = matrixOf(screen)
  if (!lights || !own || !usual) return undefined
  const [[a, b, c], [d, e, f], [g, h, i]] = product(inverse(usual), own)
  const [reds, greens, blues] = lights.map((light) =>
    Float64Array.from({ length: 256 }, (_, value) => light(tone ? tone(value / 255) : value / 255)),
  ) as [Float64Array, Float64Array, Float64Array]
  return (pixels) => {
    for (let at = 0; at < pixels.length; at += 4) {
      const red = reds[pixels[at]!]!
      const green = greens[pixels[at + 1]!]!
      const blue = blues[pixels[at + 2]!]!
      pixels[at] = colorOf(a * red + b * green + c * blue)
      pixels[at + 1] = colorOf(d * red + e * green + f * blue)
      pixels[at + 2] = colorOf(g * red + h * green + i * blue)
    }
  }
}
