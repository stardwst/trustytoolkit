import type { ToolMessages } from "@trustytoolkit/utils/tool"

import type { Neighbors } from "../neighbors.ts"
import type { Settings } from "./layout.ts"
import type { Notice } from "./notices.ts"
import type { Refusal } from "./state.ts"

/** The texts of a tool that puts images into a PDF. */
export type ImagesToPdfMessages = ToolMessages & {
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
    order: { up: string; down: string; moved: string }
  }
  problems: Record<Refusal["problem"], string>
  /** Said instead of the `format` and `heic` problems about another kind of picture. */
  neighbors?: Neighbors
  /**
   * Said while the list has such an image. One without a text is left unsaid. With `{file}` in it,
   * it is said for each file.
   */
  notices?: Partial<Record<Notice, string>>
  paper: { label: string } & Record<Settings["paper"], string>
  direction: { label: string } & Record<Settings["direction"], string>
  margin: string
  convert: string
  checking: string
  converting: string
  done: string
  download: string
  retry: string
  unloaded: string
  unsupported: string
  failed: string
}
