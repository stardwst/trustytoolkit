import type { encode as write, Recipe } from "./encode.ts"
import type { Pixels } from "./pixels.ts"

export const written = <Bytes>(bytes: Bytes | undefined): Bytes => {
  if (bytes === undefined) throw new Error("The picture couldn't be written.")
  return bytes
}

/** Where saving starts: high enough that a picture that is saved once more looks the same. */
export const high = 90

export type LossyRecipe = Extract<Recipe, { format: "jpeg" | "webp" }>

type Written = { bytes: Uint8Array<ArrayBuffer>; recipe: LossyRecipe }

/**
 * Writes a picture with the first of these recipes that takes at most so many bytes, or else with the
 * last. Lower ones are for a picture that came with a low quality, as a high one only makes its file
 * large.
 */
export const writeLossy = async (
  pixels: Pixels,
  [recipe, ...lower]: readonly [LossyRecipe, ...LossyRecipe[]],
  most: number,
  { encode }: { encode: typeof write },
): Promise<Written> => {
  const bytes = written(await encode(pixels, recipe))
  const [next, ...rest] = lower
  return bytes.length > most && next !== undefined
    ? writeLossy(pixels, [next, ...rest], most, { encode })
    : { bytes, recipe }
}
