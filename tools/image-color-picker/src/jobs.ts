import type { Problem } from "@trustytoolkit/image/open"
import type { Size } from "@trustytoolkit/image/pixels"

import type { Spot } from "./palette.ts"
import type { Point } from "./point.ts"

/** How many pixels the magnifier shows on each side of the one in the middle. */
export const reach = 5

/** How many pixels it shows in a row. */
export const span = reach * 2 + 1

/** The pixels around a point, from the picture itself. What lies beside it is see-through. */
export type Patch = Point & { data: Uint8ClampedArray<ArrayBuffer> }

/** `preview` is a smaller copy of a large picture. `patch` is where to begin. */
export type Opened = Size & { preview: ImageBitmap; colors: Spot[]; patch: Patch }

export type Jobs = {
  open: (file: File) => Promise<Opened | { problem: Problem }>
  /** Looks at the picture that was opened last. */
  look: (point: Point) => Promise<Patch>
}
