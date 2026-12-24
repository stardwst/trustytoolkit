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
  /** What the new file still says about its picture, apart from the pixels. */
  kept: { turned: boolean; colors: boolean }
}

export class Refusal extends Error {
  readonly problem: "format" | "damaged" | "animated"

  constructor(problem: Refusal["problem"]) {
    super(`The photo can't be used: ${problem}.`)
    this.problem = problem
  }
}
