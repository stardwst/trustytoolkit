import type { ToolMessages } from "@trustytoolkit/utils/tool"

import type { Settings } from "./layout.ts"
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
