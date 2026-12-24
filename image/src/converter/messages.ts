import type { ToolMessages } from "@trustytoolkit/utils/tool"

import type { Neighbors, Pointer } from "../neighbors.ts"
import type { Loss, Problem } from "./protocol.ts"

/** The texts of a tool that turns one kind of picture into another. */
export type ConverterMessages = ToolMessages & {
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
  /** A format without rare kinds has no text for them, and none of its files comes to that. */
  problems: Record<Exclude<Problem, "kind">, string> & { kind?: string }
  /** Said instead of the `format` problem if it is known what a file is. */
  neighbors: Neighbors
  /** Instead of the `failed` problem, when it is the browser that can't do it. */
  unsupported: string
  /**
   * Said while a result has the loss. One without a text is left unsaid. With `{file}` in it, it
   * is said for each file that has the loss.
   */
  losses: Partial<Record<Loss, string>>
  /** Offers to copy date, place and camera. Left out, results never have them. */
  keepDetails?: string
  converting: string
  /** Read out by screen readers: `Converting {file}`. */
  convertingFile: string
  waiting: string
  done: string
  /** With more than one result: `{count} JPGs are ready`. */
  allDone: string
  download: string
  /** One of several results: `Download {file}`. */
  downloadFile: string
  downloadAll: string
  packing: string
  /** When the ZIP can't be made. */
  unpacked: string
  /** The name of the ZIP, without its ending. */
  archive: string
}
