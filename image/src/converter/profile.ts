import { screenProfile, srgbPrimaries } from "../color.ts"

type Bytes = Uint8Array<ArrayBuffer>

const latin = (bytes: Uint8Array, at: number): string =>
  String.fromCharCode(...bytes.subarray(at, at + 4))

/** How a profile for gray gets from stored numbers to light, as that part of the profile. */
const grayCurve = (profile: Bytes): Bytes | undefined => {
  const view = new DataView(profile.buffer)
  const count = profile.length < 132 ? 0 : view.getUint32(128)
  for (let at = 132; at < 132 + count * 12 && at + 12 <= profile.length; at += 12) {
    if (latin(profile, at) !== "kTRC") continue
    const [start, size] = [view.getUint32(at + 4), view.getUint32(at + 8)]
    return start + size <= profile.length ? profile.slice(start, start + size) : undefined
  }
  return undefined
}

/**
 * A file's color profile as one for a picture's pixels, which have three colors even where the file
 * has shades of gray. `undefined` if it is for something else, such as print.
 */
export const profileForPixels = (profile: Bytes, isGray: boolean): Bytes | undefined => {
  if (profile.length <= 128) return undefined
  const space = latin(profile, 16)
  if (space === "RGB ") return profile
  const curve = isGray && space === "GRAY" ? grayCurve(profile) : undefined
  return curve && screenProfile(srgbPrimaries, curve)
}
