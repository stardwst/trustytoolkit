import decode, { init } from "@jsquash/webp/decode.js"
import { rgbOnly, type Picture } from "@trustytoolkit/heic-to-jpg/picture"
import { Refusal, type Loss } from "@trustytoolkit/heic-to-jpg/serve"

export { init }

type Chunk = { name: string; start: number; size: number }

const nameAt = (bytes: Uint8Array, at: number): string =>
  String.fromCharCode(...bytes.subarray(at, at + 4))

/** The parts of a WebP. Each has a name, a size and its content, filled up to an even length. */
const chunksOf = (bytes: Uint8Array): Chunk[] => {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const chunks: Chunk[] = []
  let at = 12
  while (at + 8 <= bytes.length) {
    const size = view.getUint32(at + 4, true)
    chunks.push({ name: nameAt(bytes, at), start: at + 8, size })
    at += 8 + size + (size % 2)
  }
  return chunks
}

export type WebpPicture = { picture: Picture; losses: Loss[] }

/** Decodes a WebP to exactly the pixels it holds. */
export const decodeWebp = async (bytes: Uint8Array<ArrayBuffer>): Promise<WebpPicture> => {
  if (nameAt(bytes, 0) !== "RIFF" || nameAt(bytes, 8) !== "WEBP") throw new Refusal("format")
  const chunks = chunksOf(bytes)
  const has = (name: string) => chunks.some((chunk) => chunk.name === name)
  // The decoder has no use for an animation, and one frame of it isn't what people expect.
  if (has("ANIM") || has("ANMF")) throw new Refusal("animated")

  const { width, height, data } = await decode(bytes.buffer).catch((error: unknown) => {
    // It says no more than that it failed, unless memory ran out.
    throw error instanceof Error && error.message === "Decoding error"
      ? new Refusal("damaged")
      : error
  })
  const color = chunks.find(({ name }) => name === "ICCP")
  return {
    picture: {
      width,
      height,
      pixels: data as Uint8ClampedArray<ArrayBuffer>,
      stride: width * 4,
      profile: color && rgbOnly(bytes.slice(color.start, color.start + color.size)),
    },
    losses: has("EXIF") || has("XMP ") ? ["details"] : [],
  }
}
