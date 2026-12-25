import { pngChunks, webpChunks, type Format } from "./inspect.ts"
import { jpegSegments } from "./jpeg.ts"

const viewOf = (bytes: Uint8Array) => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)

const textIn = (bytes: Uint8Array, start: number, length: number): string =>
  String.fromCharCode(...bytes.subarray(start, start + length))

const mark = "ICC_PROFILE\0"

/** Unpacks what a PNG holds after its name, which ends with a zero, and a byte for the method. */
const unpack = async (data: Uint8Array): Promise<Uint8Array> => {
  const packed = new Uint8Array(data.subarray(data.indexOf(0) + 2))
  const stream = new Blob([packed]).stream().pipeThrough(new DecompressionStream("deflate"))
  return new Uint8Array(await new Response(stream).arrayBuffer())
}

/** The color profile of an image. A long one goes over several parts, but starts with its colors. */
export const profileIn = async (
  bytes: Uint8Array,
  format: Format,
): Promise<Uint8Array | undefined> => {
  if (format === "jpeg") {
    const found = [...jpegSegments(bytes)].find(
      ({ marker, data }) => marker === 0xe2 && textIn(data, 0, mark.length) === mark,
    )
    return found?.data.subarray(mark.length + 2)
  }
  if (format === "webp") return [...webpChunks(bytes)].find(({ name }) => name === "ICCP")?.data
  const packed = [...pngChunks(bytes)].find(({ name }) => name === "iCCP")?.data
  return packed && unpack(packed)
}

/** Where a profile has each of its parts, by their names. */
const partsOf = (profile: Uint8Array): Map<string, number> => {
  const view = viewOf(profile)
  const count = Math.min(100, view.getUint32(128))
  return new Map(
    Array.from({ length: count }, (_, index) => 132 + index * 12).map((at) => [
      textIn(profile, at, 4),
      view.getUint32(at + 4),
    ]),
  )
}

/** Whole numbers that count in parts of 65,536. */
const fixed = (view: DataView, at: number): number => view.getInt32(at) / 65536

/** The red, green and blue of sRGB, as a profile has them. */
const usual = {
  rXYZ: [0.4361, 0.2225, 0.0139],
  gXYZ: [0.3851, 0.7169, 0.0971],
  bXYZ: [0.1431, 0.0606, 0.7141],
}

/** How far a profile's red, green and blue are from the usual ones, at most. Some have none. */
const offset = (profile: Uint8Array): number | undefined => {
  const view = viewOf(profile)
  const parts = partsOf(profile)
  const distances = Object.entries(usual).flatMap(([name, wanted]) => {
    const start = parts.get(name)
    if (start === undefined) return []
    return wanted.map((value, axis) => Math.abs(fixed(view, start + 8 + axis * 4) - value))
  })
  return distances.length === 0 ? undefined : Math.max(...distances)
}

/** Whether a profile's red, green or blue isn't the one that all screens have. */
export const isWide = (profile: Uint8Array): boolean =>
  // Profiles round differently, and Display P3, the closest one, is off by 0.08.
  (offset(profile) ?? 0) > 0.02

/** How much light a value from 0 to 1 stands for. A profile has a table for it, or a formula. */
const lightOf = (profile: Uint8Array, start: number, value: number): number | undefined => {
  const view = viewOf(profile)
  const kind = textIn(profile, start, 4)
  if (kind === "curv") {
    const count = view.getUint32(start + 8)
    if (count === 0) return value
    if (count === 1) return value ** (view.getUint16(start + 12) / 256)
    return view.getUint16(start + 12 + Math.round(value * (count - 1)) * 2) / 65535
  }
  if (kind !== "para") return undefined
  const [power = 1, scale = 1, shift = 0, slope = 0, from = 0] = [0, 1, 2, 3, 4].map((index) =>
    fixed(view, start + 12 + index * 4),
  )
  const formula = view.getUint16(start + 8)
  if (formula === 0) return value ** power
  if (formula !== 3) return undefined
  return value < from ? slope * value : (scale * value + shift) ** power
}

/** Some of sRGB's. A plain power of 2.2, which is close, misses the first by 0.004. */
const lights = [
  [0.5, 0.214],
  [0.1, 0.01],
] as const

/** Whether a profile says no more than that the colors are sRGB, as if there were none. */
const isPlain = (profile: Uint8Array): boolean => {
  const curve = partsOf(profile).get("rTRC")
  if (curve === undefined || (offset(profile) ?? 1) > 0.003) return false
  return lights.every(([value, light]) => {
    const found = lightOf(profile, curve, value)
    return found !== undefined && Math.abs(found - light) < 0.002
  })
}

/** Whether a PNG has the brightness of screens, as it says itself, or as it goes without saying. */
const isScreenGamma = (data?: Uint8Array): boolean =>
  data?.length !== 4 || Math.abs(viewOf(data).getUint32(0) - 45_455) < 500

/** Whether the numbers in a file are sRGB as they are, which they also are if it doesn't say. */
export const isUsual = async (bytes: Uint8Array, format: Format): Promise<boolean> => {
  try {
    if (format === "png") {
      const chunks = new Map([...pngChunks(bytes)].map(({ name, data }) => [name, data]))
      const code = chunks.get("cICP")
      // Its first two numbers are for the colors, and for how light they are.
      if (code) return code[0] === 1 && code[1] === 13
      if (!chunks.has("iCCP")) {
        return chunks.has("sRGB") || (!chunks.has("cHRM") && isScreenGamma(chunks.get("gAMA")))
      }
    }
    const profile = await profileIn(bytes, format)
    return profile === undefined || isPlain(profile)
  } catch {
    return false
  }
}
