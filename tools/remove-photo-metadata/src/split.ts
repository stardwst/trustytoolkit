/** Something that a file holds besides its picture. `data` is what can be read to say more about it. */
export type Piece =
  | { kind: "exif" | "xmp" | "photoshop"; data: Uint8Array }
  /** A JPG behind the main one, which may have details of its own. */
  | { kind: "attached"; data: Uint8Array }
  /** A note with a name, as a PNG has them. */
  | { kind: "note"; name: string; value: string }
  /** What a color profile says about the screen or program that it was made for. */
  | { kind: "profile"; name: string }
  | { kind: Plain }

export type Plain =
  | "comment"
  | "credentials"
  | "date"
  | "depth"
  | "gain"
  | "leftover"
  | "other"
  | "picture"
  | "thumbnail"
  | "video"

/** A photo taken apart: the file to hand back, and everything that isn't in it anymore. */
export type Split = {
  parts: Uint8Array[]
  removed: Piece[]
  kept: Kept
}

/** What the new file still says about its picture, apart from the pixels. */
export type Kept = {
  turned: boolean
  colors: boolean
  /** How many pixels go into an inch or a centimeter. */
  resolution: boolean
  /** Only a part of the picture shows, and the rest is still among its pixels. */
  cropped: boolean
}

/**
 * A photo that can't be used. `damaged` is also said of one that is put together in a way that leaves
 * something unaccounted for, as the page never calls a photo clean without knowing all of it.
 */
export class Refusal extends Error {
  readonly problem: "format" | "damaged" | "animated"

  constructor(problem: Refusal["problem"]) {
    super(`The photo can't be used: ${problem}.`)
    this.problem = problem
  }
}

/** Far more parts than any photo has. Files can claim or hold millions, which would take minutes. */
const mostParts = 100_000

/** All parts of a file, as long as there aren't too many. */
export const gather = <Part>(parts: Iterable<Part>): Part[] => {
  const all: Part[] = []
  for (const part of parts) {
    all.push(part)
    if (all.length > mostParts) throw new Refusal("damaged")
  }
  return all
}
