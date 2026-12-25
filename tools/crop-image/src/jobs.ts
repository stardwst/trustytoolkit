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
  /** Whether it has more colors than a part of it will be saved with. */
  rich: boolean
  /** Whether Firefox fitted its colors to the screen, and there was no way around that. */
  adjusted: boolean
}

/** `heic` is a photo that another tool turns into a JPG. */
export type Refused = Problem | "heic"

export type Jobs = {
  open: (file: File) => Promise<Opened | { problem: Refused }>
  /**
   * `dimmed` says that extra brightness for HDR screens is gone, and `renewed` that all of a damaged
   * file was kept, which had to be saved anew for that.
   */
  crop: (order: {
    file: File
    area: Area
  }) => Promise<
    (Cropped & { dimmed: boolean; renewed: boolean; veiled: boolean }) | { failed: Failure }
  >
}
