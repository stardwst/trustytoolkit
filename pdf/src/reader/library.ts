import { Unloaded } from "@trustytoolkit/utils/worker"

/** pdf.js asked for something that there isn't. A PDF can name anything. */
export class Unknown extends Error {}

/** Something that a page needs isn't there, and pdf.js would draw the page wrongly. */
export class Missing extends Unloaded {
  /** The browser is too old for it, or doesn't let the page use it, so waiting doesn't help. */
  readonly isUnsupported: boolean

  constructor(isUnsupported = false, options?: ErrorOptions) {
    super("Something for the page isn't there.", options)
    this.isUnsupported = isUnsupported
  }
}

/** The server doesn't have the files, as after a new version of the site. Asking again is no use. */
export class Gone extends Error {}

type Waiting = {
  name: string
  resolve: (bytes: Uint8Array<ArrayBuffer>) => void
  reject: (reason: Error) => void
}

export type Read = (name: string) => Promise<Uint8Array<ArrayBuffer>>

export type Library = {
  /**
   * Loads all files, and tries again by itself if that fails. Call it for every PDF that is added,
   * or when a person asks for it, and never because a page needs something.
   */
  start: () => void
  /** Tries again now if the last try failed, as when the connection is back. */
  resume: () => void
  /** Waits for a file, and never asks the server for it: that would tell what a PDF needs. */
  read: Read
  /** Resolves once everything is there. */
  whole: () => Promise<void>
  /** Whether it no longer tries by itself. The same for everybody, whatever their PDF needs. */
  hasStopped: () => boolean
  /** Calls `listener` whenever `hasStopped` may have changed, until the returned function is called. */
  subscribe: (listener: () => void) => () => void
}

type Options = {
  /** Asks the server for the files, and hands out each as soon as it is there. */
  load: (found: (name: string, bytes: Uint8Array) => void) => Promise<void>
  /** Resolves when it is time for the next try, that many milliseconds later or more. */
  wait: (pause: number) => Promise<void>
  /** Whether the browser is able to use a file. */
  canUse?: (name: string) => boolean
}

/** How long after each failed try the next one comes. There is none after the last. */
export const pauses = [2_000, 5_000, 15_000, 30_000, 60_000, 120_000, 300_000]

export const createLibrary = ({ load, wait, canUse = () => true }: Options): Library => {
  const files = new Map<string, Uint8Array>()
  let state: "new" | "loading" | "failed" | "stopped" | "complete" = "new"
  let waiting: Waiting[] = []
  /** Counts the times that the tries began anew. An earlier one doesn't go on after its pause. */
  let round = 0
  const listeners = new Set<() => void>()

  const change = (next: typeof state) => {
    state = next
    listeners.forEach((listener) => listener())
  }

  const settle = (isDone: (each: Waiting) => boolean) => {
    waiting = waiting.filter((each) => !isDone(each))
  }

  const tryOnce = async (isLast: boolean) => {
    change("loading")
    try {
      await load((name, bytes) => {
        files.set(name, bytes)
        settle((each) => {
          if (each.name !== name) return false
          each.resolve(bytes.slice())
          return true
        })
      })
      change("complete")
      settle(({ name, reject }) => {
        reject(new Unknown(`There is no ${name}.`))
        return true
      })
    } catch (error) {
      change(isLast || error instanceof Gone ? "stopped" : "failed")
      settle(({ reject }) => {
        reject(new Missing(false, { cause: error }))
        return true
      })
    }
  }

  const begin = async () => {
    round += 1
    const mine = round
    for (const pause of [...pauses, undefined]) {
      // One try after the other.
      // oxlint-disable-next-line no-await-in-loop
      await tryOnce(pause === undefined)
      if (state !== "failed" || pause === undefined) return
      // oxlint-disable-next-line no-await-in-loop
      await wait(pause)
      if (mine !== round) return
    }
  }

  const resume = () => {
    if (state === "failed" || state === "stopped") void begin()
  }

  const subscribe = (listener: () => void) => {
    listeners.add(listener)
    return () => void listeners.delete(listener)
  }

  return {
    start: () => {
      if (state === "new") void begin()
      else resume()
    },
    resume,
    read: async (name) => {
      if (!canUse(name)) throw new Missing(true)
      const bytes = files.get(name)
      // pdf.js may hand the bytes on to a worker, which takes them away from here.
      if (bytes !== undefined) return bytes.slice()
      if (state === "complete") throw new Unknown(`There is no ${name}.`)
      if (state === "failed" || state === "stopped") throw new Missing()
      return new Promise((resolve, reject) => waiting.push({ name, resolve, reject }))
    },
    whole: () =>
      new Promise((resolve) => {
        const look = () => {
          if (state !== "complete") return
          stop()
          resolve()
        }
        const stop = subscribe(look)
        look()
      }),
    hasStopped: () => state === "stopped",
    subscribe,
  }
}

/** How long a page waits before it says so. Mostly, the files are there sooner. */
const patience = 700

export type Reader = {
  read: Read
  /** Why this reader didn't get something that there is, if that has happened. */
  missing: () => Missing | undefined
}

/**
 * Reads for one PDF, so that what one misses isn't held against another. `onWaiting` hears when it has
 * waited for a while, and when that is over.
 */
export const readFrom = (
  { read }: { read: Read },
  onWaiting: (isWaiting: boolean) => void = () => {},
): Reader => {
  let missing: Missing | undefined
  let count = 0
  let hasTold = false
  let timer: ReturnType<typeof setTimeout> | undefined

  const change = (by: number) => {
    count += by
    if (count === 1 && by === 1) {
      timer = setTimeout(() => {
        hasTold = true
        onWaiting(true)
      }, patience)
    }
    if (count > 0) return
    clearTimeout(timer)
    if (hasTold) onWaiting(false)
    hasTold = false
  }

  return {
    read: async (name) => {
      change(1)
      try {
        return await read(name)
      } catch (error) {
        if (error instanceof Missing) missing = error
        throw error
      } finally {
        change(-1)
      }
    },
    missing: () => missing,
  }
}
