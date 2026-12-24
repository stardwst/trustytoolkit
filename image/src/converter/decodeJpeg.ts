import createDecoder from "@jsquash/jpeg/codec/dec/mozjpeg_dec.js"
import decoderUrl from "@jsquash/jpeg/codec/dec/mozjpeg_dec.wasm?url"

import { knownIn } from "../neighbors.ts"
import { once } from "../once.ts"
import { hasNotes, isWholeJpeg, readJpeg } from "../pdf/jpeg.ts"
import { mostPixels, type Picture } from "./picture.ts"
import { profileForPixels } from "./profile.ts"
import { Refusal, type Loss } from "./protocol.ts"
import { turnUpright } from "./turn.ts"

/** Its package's types lean on others that it doesn't bring. */
type Decoder = {
  decode: (data: Uint8Array<ArrayBuffer>, preserveOrientation: boolean) => ImageData | null
}

/** What each picture is read with. Loading it fails with a `MakeError`, and is then tried again. */
export const loadDecoder = once<Decoder>(() =>
  createDecoder({ noInitialRun: true, locateFile: () => decoderUrl }),
)

/** How the decoder ends on a file that it can't read. */
const isGivingUp = (error: unknown): boolean =>
  typeof error === "object" && error !== null && "name" in error && error.name === "ExitStatus"

const decode = ({ decode: run }: Decoder, bytes: Uint8Array<ArrayBuffer>): ImageData => {
  try {
    const image = run(bytes, false)
    if (image !== null) return image
  } catch (error) {
    if (!isGivingUp(error)) throw error
  }
  throw new Refusal("damaged")
}

export type JpegPicture = { picture: Picture; losses: Loss[] }

/** Decodes a JPG to the pixels that it holds, upright, with the colors it states. */
export const decodeJpeg = async (bytes: Uint8Array<ArrayBuffer>): Promise<JpegPicture> => {
  if (knownIn(bytes) !== "jpeg") throw new Refusal("format")
  if (!isWholeJpeg(bytes)) throw new Refusal("damaged")
  const read = readJpeg(bytes)
  // The decoder knows gray and color with 8 bits. One for print has four inks, and would come out wrong.
  if (read === undefined || read.color.space === "cmyk") throw new Refusal("kind")
  if (read.width * read.height > mostPixels) throw new Refusal("size")

  const { width, height, data } = decode(await loadDecoder(), bytes)
  const stated = "profile" in read.color ? read.color.profile?.data : undefined
  const profile = stated && profileForPixels(stated, read.color.space === "gray")
  const losses: Loss[] = []
  if (hasNotes(bytes)) losses.push("details")
  if (stated && !profile) losses.push("colors")
  const pixels = data as Uint8ClampedArray<ArrayBuffer>
  return {
    picture: turnUpright(
      { width, height, pixels, stride: width * 4, ...(profile && { profile }) },
      read.orientation,
    ),
    losses,
  }
}
