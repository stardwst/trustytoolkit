import type { ToolMessages } from "@trustytoolkit/utils/tool"

import type { Refusal } from "../batch/state.ts"
import type { Failure } from "../failure.ts"
import type { Neighbors, Pointer } from "../neighbors.ts"
import type { Loss } from "../stated.ts"
import type { Settings } from "./settings.ts"

/** The texts of a tool that makes images smaller in file size. */
export type CompressorMessages = ToolMessages & {
  /** What the tool is good for, and which other one may suit better. Shown until there are files. */
  about?: Pointer
  files: {
    label: string
    choose: string
    prompt: string
    add: string
    single: string
    multiple: string
    remove: string
    removeFile: string
    rejected: string
    exists: string
  }
  problems: Record<Refusal["problem"], string>
  /** Said instead of the `format` problem if it is known what a file is. */
  neighbors: Neighbors
  strength: { label: string } & Record<Settings["mode"], { label: string; hint: string }>
  limit: { label: string; hint: string; error: string }
  compress: string
  checking: string
  unloaded: string
  retry: string
  compressing: string
  result: string
  same: string
  under: string
  shrunk: string
  /** For formats that some browsers show sideways, which a JPG isn't. */
  turned?: string
  /** Said below the size of a file that is smaller and still has every pixel. */
  exact?: string
  /** Said where a PNG has too many pixels to get fewer colors. */
  crowded?: string
  /** Said where a damaged file had to be written anew. That is never done for a PNG. */
  renewed?: string
  /** Said while a result is of a photo that had extra brightness for HDR screens, which only JPGs do. */
  dimmed?: string
  /**
   * Said while a WebP that stayed as it was can still have colors under its see-through parts. The link
   * in it goes to WebP to PNG.
   */
  veiled?: string
  /** What the new file has less of than the original. */
  losses?: Partial<Record<Loss, string>>
  over: string
  failures: Record<Failure, string>
  done: string
  doneSingle: string
  failed: string
  download: string
  downloadFile: string
  downloadAll: string
  /** The name of the ZIP, without its ending. */
  archive: string
}
