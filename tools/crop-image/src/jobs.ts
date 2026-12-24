import type { Failure } from "@trustytoolkit/image/failure"
import type { Problem } from "@trustytoolkit/image/open"
import type { Size } from "@trustytoolkit/image/pixels"

import type { Cropped } from "./crop.ts"
import type { Area } from "./frame.ts"

/** A picture to set the frame on. `preview` is a smaller copy of a large one. */
export type Opened = Size & {
  preview: ImageBitmap
  /** Whether it loses something each time it is saved. */
  lossy: boolean
}

export type Jobs = {
  open: (file: File) => Promise<Opened | { problem: Problem }>
  crop: (order: { file: File; area: Area }) => Promise<Cropped | { failed: Failure }>
}
