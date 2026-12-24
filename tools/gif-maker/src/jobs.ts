import type { Failure } from "@trustytoolkit/image/failure"
import type { Problem } from "@trustytoolkit/image/open"
import type { Size } from "@trustytoolkit/image/pixels"

/** What the first look at a picture tells. */
export type Looked = Size & {
  /** A small copy for the list. */
  thumbnail: Blob
  /** Whether something shows through it, even a little. */
  clear: boolean
  /** Whether Firefox has fitted its colors to the screen, and they can't be had otherwise. */
  adjusted: boolean
}

/** `heic` is a photo that another tool turns into a JPG. */
export type Refused = Problem | "heic"

/** How the pictures look in the GIF, without how it runs. */
export type Look = {
  size: Size
  fitting: "fit" | "fill"
  /** As `#rrggbb`. Without one, what is see-through stays so. */
  background: string | undefined
}

export type Order = Look & {
  files: File[]
  /** For each file, in hundredths of a second. */
  times: number[]
  /** How often it runs, where 0 is without an end. */
  plays: number
  mixed: boolean
}

/** How many bytes the GIF will have, without and with mixed dots. */
export type Guess = {
  plain: number
  mixed: number
  /** Whether all pictures were tried. Otherwise it is a rough guess from some of them. */
  exact: boolean
}

/** `still` is a GIF of the first picture only, for people who don't want things to move. */
export type Made = { gif: Blob; still: Blob }

export type Jobs = {
  look: (file: File) => Promise<Looked | { problem: Refused }>
  guess: (
    order: Look & { files: File[] },
    report: (share: number) => void,
    signal: AbortSignal,
  ) => Promise<Guess | { failed: Failure }>
  make: (
    order: Order,
    report: (share: number) => void,
    signal: AbortSignal,
  ) => Promise<Made | { failed: Failure }>
}
