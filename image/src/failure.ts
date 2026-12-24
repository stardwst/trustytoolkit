import { isLacking } from "@trustytoolkit/utils/browser"

/**
 * Why an image couldn't be made:
 *
 * - `unread`: the file can't be read, such as one deleted since it was added.
 * - `changed`: it is no longer the image that was checked.
 * - `blocked`: the browser doesn't let the page read pictures.
 * - `metadata`: the file is damaged, so what is noted in it can't be taken out, and saving the picture
 *   anew is of no use.
 * - `load`: a part of the page didn't arrive, such as a codec while there is no connection.
 * - `unsupported`: the browser lacks something that the page needs.
 * - `device`: anything else, which in practice is a lack of memory.
 */
export type Failure =
  | "unread"
  | "changed"
  | "blocked"
  | "metadata"
  | "load"
  | "unsupported"
  | "device"

export class MakeError extends Error {
  readonly reason: Failure

  constructor(reason: Failure) {
    super(`The image couldn't be made: ${reason}.`)
    this.reason = reason
  }
}

export const reasonOf = (error: unknown): Failure => {
  const reason = error instanceof MakeError ? error.reason : "device"
  return (reason === "load" || reason === "device") && isLacking("WebAssembly")
    ? "unsupported"
    : reason
}
