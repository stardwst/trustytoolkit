import decode, { init } from "@jsquash/jpeg/decode.js"

import { knownIn } from "../neighbors.ts"
import { hasNotes, isWholeJpeg, readJpeg } from "../pdf/jpeg.ts"
import { mostPixels, type Picture } from "./picture.ts"
import { profileForPixels } from "./profile.ts"
import { Refusal, type Loss } from "./protocol.ts"
import { turnUpright } from "./turn.ts"

export { init }

/** How the decoder ends on a file that it can't read. */
const isGivingUp = (error: unknown): boolean =>
  typeof error === "object" && error !== null && "name" in error && error.name === "ExitStatus"

export type JpegPicture = { picture: Picture; losses: Loss[] }

/** Decodes a JPG to the pixels that it holds, upright, with the colors it states. */
export const decodeJpeg = async (bytes: Uint8Array<ArrayBuffer>): Promise<JpegPicture> => {
  if (knownIn(bytes) !== "jpeg") throw new Refusal("format")
  if (!isWholeJpeg(bytes)) throw new Refusal("damaged")
  const read = readJpeg(bytes)
  // The decoder knows gray and color with 8 bits. One for print has four inks, and would come out wrong.
  if (read === undefined || read.color.space === "cmyk") throw new Refusal("kind")
  if (read.width * read.height > mostPixels) throw new Refusal("size")

  const { width, height, data } = await decode(bytes.buffer).catch((error: unknown) => {
    throw isGivingUp(error) ? new Refusal("damaged") : error
  })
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
