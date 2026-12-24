import createDecoder from "@jsquash/webp/codec/dec/webp_dec.js"
import decoderUrl from "@jsquash/webp/codec/dec/webp_dec.wasm?url"

import { once } from "../once.ts"
import { rgbOnly, type Picture } from "./picture.ts"
import { Refusal, type Loss } from "./serve.ts"

/** Its package's types lean on others that it doesn't bring. */
type Decoder = { decode: (data: Uint8Array<ArrayBuffer>) => ImageData | null }

/** What each picture is read with. Loading it fails with a `MakeError`, and is then tried again. */
export const loadDecoder = once<Decoder>(() =>
  createDecoder({ noInitialRun: true, locateFile: () => decoderUrl }),
)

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

  const decoder = await loadDecoder()
  const image = decoder.decode(bytes)
  if (image === null) throw new Refusal("damaged")
  const { width, height, data } = image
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
