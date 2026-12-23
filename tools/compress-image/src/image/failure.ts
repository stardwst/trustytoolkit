/**
 * Why an image couldn't be made:
 *
 * - `unread`: the file can't be read, such as one deleted since it was added.
 * - `changed`: it is no longer the image that was checked.
 * - `blocked`: the browser doesn't let the page read pictures.
 * - `metadata`: it would be handed back as it is, but what is noted in it can't be taken out.
 * - `load`: a part of the page didn't arrive, such as a codec while there is no connection.
 * - `device`: anything else, which in practice is a lack of memory.
 */
export type Failure = "unread" | "changed" | "blocked" | "metadata" | "load" | "device"

export class MakeError extends Error {
  readonly reason: Failure

  constructor(reason: Failure) {
    super(`The image couldn't be made: ${reason}.`)
    this.reason = reason
  }
}

export const reasonOf = (error: unknown): Failure =>
  error instanceof MakeError ? error.reason : "device"
