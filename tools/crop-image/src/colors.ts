import { pngChunks, webpChunks, type Format } from "@trustytoolkit/image/inspect"
import { jpegSegments } from "@trustytoolkit/image/jpeg"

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
const profileIn = async (bytes: Uint8Array, format: Format): Promise<Uint8Array | undefined> => {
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

/** The red, green and blue of sRGB, as a profile has them. */
const usual = {
  rXYZ: [0.4361, 0.2225, 0.0139],
  gXYZ: [0.3851, 0.7169, 0.0971],
  bXYZ: [0.1431, 0.0606, 0.7141],
}

/** Profiles round differently, and Display P3, the closest one, is off by 0.08. */
const alike = 0.02

/** Whether a profile's red, green or blue isn't the one that all screens have. */
export const isWide = (profile: Uint8Array): boolean => {
  const view = viewOf(profile)
  const count = Math.min(100, view.getUint32(128))
  return Array.from({ length: count }, (_, index) => 132 + index * 12).some((at) => {
    const wanted = usual[textIn(profile, at, 4) as keyof typeof usual]
    if (wanted === undefined) return false
    const start = view.getUint32(at + 4) + 8
    // Whole numbers that count in parts of 65,536.
    return wanted.some(
      (value, axis) => Math.abs(view.getInt32(start + axis * 4) / 65536 - value) > alike,
    )
  })
}

/**
 * Whether an image has more colors than a new file will: finer steps than 256 for each of red, green
 * and blue, or colors that not all screens can show.
 */
export const isRich = async (bytes: Uint8Array, format: Format): Promise<boolean> => {
  try {
    if (format === "png") {
      // This byte of the header counts the bits.
      if (bytes[24] === 16) return true
      // Another way to say which colors a PNG has. Number 1 stands for the usual ones.
      const code = [...pngChunks(bytes)].find(({ name }) => name === "cICP")
      if (code) return code.data[0] !== 1
    }
    const profile = await profileIn(bytes, format)
    return profile !== undefined && isWide(profile)
  } catch {
    // It can be shown, so what is wrong with its profile doesn't matter here.
    return false
  }
}
