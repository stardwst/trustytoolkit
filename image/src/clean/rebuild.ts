import { join, type Bytes } from "./bytes.ts"
import { Refusal, type Kept, type Piece, type Split } from "./split.ts"

/** Takes a picture of one format apart. */
export type Splitter = (bytes: Uint8Array) => Split | Promise<Split>

/** Takes a file apart, and refuses one that can't be. */
export const takeApart = async (bytes: Uint8Array, split: Splitter): Promise<Split> => {
  try {
    return await split(bytes)
  } catch (error) {
    // Damaged files point to places that don't exist.
    throw error instanceof RangeError ? new Refusal("damaged") : error
  }
}

/** A new file with the same picture, and what isn't in it anymore. */
export type Rebuilt = { bytes: Bytes; removed: Piece[]; kept: Kept }

/** The same picture, bit for bit, in a file that says nothing else. */
export const rebuild = async (bytes: Uint8Array, split: Splitter): Promise<Rebuilt> => {
  const { parts, removed, kept } = await takeApart(bytes, split)
  const result = join(...parts)
  // Whoever gets the new file is told that it is all gone, so it is read again before that.
  const { removed: left } = await takeApart(result, split)
  if (left.length > 0) throw new Error("Something is left in the photo.")
  return { bytes: result, removed, kept }
}
