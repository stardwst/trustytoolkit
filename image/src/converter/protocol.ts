import type { Known } from "../neighbors.ts"

/** Why a file can't be converted. */
export type Problem =
  /** It isn't what its tool converts. */
  | "format"
  | "animated"
  | "damaged"
  /** It is of a kind that few programs read, such as a JPG for print. */
  | "kind"
  /** The device has too little memory for it, or its browser can't hold a picture this big. */
  | "size"
  /** The browser can't open it, such as a file deleted since it was picked. */
  | "unread"
  /** Anything else, such as a converter that didn't load. */
  | "failed"

/** What a result has less of than the file it is from. */
export type Loss =
  | "transparency"
  | "details"
  | "several"
  | "hdr"
  /** Its colors are stated in a way that can't be carried over. */
  | "colors"
  /** Its date, place and camera are too long for the result to hold. */
  | "unkept"

export type Output = {
  blob: Blob
  /** The same picture with the date, place and camera from the original, where it has them. */
  detailed?: Blob
}

/** A file can hold several pictures. Each becomes an output. */
export type Converted = { outputs: Output[]; losses: Loss[] }

/** `found` is what a file is instead, if it is another kind of picture. */
export type Conversion = Converted | { problem: Problem; found?: Known }

/** `modified` is the date a ZIP gives the file. Without one it is the time it is packed. */
export type Entry = { name: string; blob: Blob; modified?: number }

/** What the page asks of the worker. Blobs are only references, so passing them copies nothing. */
export type Job =
  /** Only loads what the tool needs. */
  { type: "load" } | { type: "convert"; file: File } | { type: "zip"; entries: Entry[] }

export type Response =
  /** Everything has come, or won't. */
  | { type: "loaded" }
  | { type: "converted"; conversion: Conversion }
  | { type: "zipped"; blob: Blob }
  /** The worker may be in any state now, so it isn't used again. */
  | { type: "failed" }

/** Thrown while converting, to say what is wrong with the file. */
export class Refusal extends Error {
  readonly problem: Problem

  constructor(problem: Problem) {
    super(problem)
    this.name = "Refusal"
    this.problem = problem
  }
}
