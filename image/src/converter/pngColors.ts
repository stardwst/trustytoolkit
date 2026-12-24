import {
  gamma,
  isHdrCurve,
  profileFor,
  screenProfile,
  srgb,
  srgbPrimaries,
  type Point,
  type Primaries,
} from "../color.ts"
import { profileForPixels } from "./profile.ts"
import type { Loss } from "./protocol.ts"

type Bytes = Uint8Array<ArrayBuffer>

type Colors = { profile?: Bytes; losses: Loss[] }

/** Real profiles have a few kilobytes, or for printers a few hundred. */
const longest = 4_000_000

/** Undoes the compression of what may be made to grow beyond all memory. */
const inflated = async (data: Uint8Array): Promise<Bytes> => {
  const stream = new Blob([data as Bytes]).stream().pipeThrough(new DecompressionStream("deflate"))
  const parts: Uint8Array[] = []
  let size = 0
  for await (const part of stream) {
    size += part.length
    if (size > longest) throw new RangeError("The profile is too long.")
    parts.push(part)
  }
  const whole = new Uint8Array(size)
  let at = 0
  for (const part of parts) {
    whole.set(part, at)
    at += part.length
  }
  return whole
}

const isPoint = ([x, y]: Point): boolean => x >= 0 && y > 0 && x + y <= 1

const primariesIn = (data: Uint8Array): Primaries | undefined => {
  if (data.length !== 32) return undefined
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength)
  // They start with the white, and are whole numbers.
  const [white, ...colors] = [0, 8, 16, 24].map((at): Point => [
    view.getUint32(at) / 100_000,
    view.getUint32(at + 4) / 100_000,
  ])
  const [red, green, blue] = colors
  if (!red || !green || !blue || !white) return undefined
  return [red, green, blue, white].every(isPoint) ? [red, green, blue, white] : undefined
}

const exponentIn = (data: Uint8Array): number | undefined => {
  if (data.length !== 4) return undefined
  const stated = new DataView(data.buffer, data.byteOffset, data.byteLength).getUint32(0)
  const exponent = 100_000 / stated
  // Beyond that nobody would see a picture.
  return exponent >= 0.1 && exponent <= 10 ? exponent : undefined
}

/**
 * Which colors the numbers in a PNG stand for, as an ICC profile that a JPG can carry. A PNG can say
 * so in four ways. The first that is there and makes sense counts, in the order that the PNG
 * specification gives them.
 */
export const colorsOf = async (
  find: (name: string) => Uint8Array | undefined,
  isGray: boolean,
): Promise<Colors> => {
  const [primaries, transfer, matrix] = find("cICP") ?? []
  if (primaries !== undefined && transfer !== undefined && matrix === 0) {
    if (isHdrCurve(transfer)) return { losses: ["hdr"] }
    const profile = profileFor(primaries, transfer, matrix)
    if (profile !== "unknown") return { profile, losses: [] }
  }

  const stored = find("iCCP")
  if (stored) {
    // It comes after a name, a zero, and another for how it is compressed.
    const whole = await inflated(stored.subarray(stored.indexOf(0) + 2)).catch(() => undefined)
    const profile = whole && profileForPixels(whole, isGray)
    return { profile, losses: profile ? [] : ["colors"] }
  }
  if (find("sRGB")) return { losses: [] }

  const points = primariesIn(find("cHRM") ?? new Uint8Array())
  const exponent = exponentIn(find("gAMA") ?? new Uint8Array())
  if (points === undefined && exponent === undefined) return { losses: [] }
  const curve = exponent === undefined ? srgb : gamma(exponent)
  return { profile: screenProfile(points ?? srgbPrimaries, curve), losses: [] }
}
