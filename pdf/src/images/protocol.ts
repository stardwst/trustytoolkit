import type { Check, Picture } from "./pdf.ts"
import type { Format, Settings } from "./settings.ts"

/** What the page asks of the worker. A `File` is only a reference, so passing it copies nothing. */
export type Job =
  | { type: "check"; file: File }
  | { type: "convert"; file: File; format: Format; settings: Settings }

export type Request = { id: number; job: Job }

/** Sent once, before any job: the port to the page's library of what pdf.js needs. */
export type Lending = { library: MessagePort }

/** `zip` holds the images of all pages, if there are several. */
export type Result = { pictures: Picture[]; zip?: Blob }

/** `ready` says that the worker's code has loaded, and is sent before anything else. */
export type Message = Response | { type: "ready" }

export type Response = { id: number } & (
  | { type: "progress"; share: number }
  | { type: "checked"; check: Check }
  | { type: "converted"; result: Result }
  /** The tool's own code didn't come. */
  | { type: "unloaded" }
  /** Something that a page needs isn't there. */
  | { type: "missing" }
  /** `page` is the one that can't be drawn, if that is why. */
  | { type: "failed"; page?: number }
)
