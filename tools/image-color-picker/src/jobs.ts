import type { Problem } from "@trustytoolkit/image/open"
import type { Size } from "@trustytoolkit/image/pixels"

import type { Color } from "./color.ts"
import type { Point } from "./point.ts"

/** How many pixels the magnifier shows on each side of the one in the middle. */
export const reach = 5

/** How many pixels it shows in a row. */
export const span = reach * 2 + 1

/** The pixels around a point, from the picture itself. What lies beside it is see-through. */
export type Patch = Point & { data: Uint8ClampedArray<ArrayBuffer> }

/** The color of the pixel in the middle. */
export const colorIn = ({ data }: Pick<Patch, "data">): Color => {
  const at = ((span * span - 1) / 2) * 4
  const [red = 0, green = 0, blue = 0, alpha = 0] = data.subarray(at, at + 4)
  return { red, green, blue, alpha }
}

/** A main color, and a pixel that has it. */
export type Swatch = Point & { color: Color }

export type Opened = Size & {
  /** A smaller copy of a large picture. */
  preview: ImageBitmap
  colors: Swatch[]
  /** Where to begin. */
  patch: Patch
  /** The colors may be a little off, as the browser fits them to the screen. */
  adjusted: boolean
}

/** `heic` is a photo that another tool turns into a JPG. */
export type Refused = Problem | "heic"

export type Jobs = {
  open: (file: File) => Promise<Opened | { problem: Refused }>
  /** Looks at the picture that was opened last. */
  look: (point: Point) => Promise<Patch>
}
