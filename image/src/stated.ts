import { colorsOf, type Tone } from "./converter/pngColors.ts"
import { profileForPixels } from "./converter/profile.ts"
import { pngChunks, webpChunks, type Format } from "./inspect.ts"
import { readJpeg } from "./pdf/jpeg.ts"
import { profileIn } from "./profile.ts"

/**
 * What a new file has less of than the original. With `screen`, it has colors that Firefox fitted to the
 * screen, as there was no way around that.
 */
export type Loss = "hdr" | "colors" | "screen"

/** Which colors the numbers in a file stand for. Without a `profile`, those of ordinary screens. */
export type Stated = {
  /** As the file has it. The one of a gray picture can be for gray alone. */
  profile?: Uint8Array
  /** What the numbers have to become before the profile fits them. */
  tone?: Tone
  loss?: Loss
}

type Bytes = Uint8Array<ArrayBuffer>

export const statedColors = async (bytes: Bytes, format: Format): Promise<Stated> => {
  if (format === "jpeg") {
    const color = readJpeg(bytes)?.color
    return color && "profile" in color ? { profile: color.profile?.data } : {}
  }
  if (format === "webp") {
    return { profile: [...webpChunks(bytes)].find(({ name }) => name === "ICCP")?.data }
  }
  const chunks = [...pngChunks(bytes)]
  const { profile, tone, losses } = await colorsOf(
    (name) => chunks.find((chunk) => chunk.name === name)?.data,
    bytes[25] === 0 || bytes[25] === 4,
  )
  return { profile, tone, loss: losses.find((loss) => loss === "hdr" || loss === "colors") }
}

/** The same for the pixels of a decoded picture, which has red, green and blue also if it is gray. */
export const colorsOfPixels = async (
  bytes: Bytes,
  format: Format,
): Promise<{ profile?: Bytes; tone?: Tone; loss?: Loss }> => {
  const photo = format === "jpeg" ? readJpeg(bytes) : undefined
  // Browsers show many a JPG that is cut short, and what it says about its colors counts for them.
  const isTorn = format === "jpeg" && photo === undefined
  const { profile, tone, loss } = isTorn
    ? { profile: await profileIn(bytes, format) }
    : await statedColors(bytes, format)
  const isGray = photo?.color.space === "gray"
  return { profile: profile && profileForPixels(Uint8Array.from(profile), isGray), tone, loss }
}
