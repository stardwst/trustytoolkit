import { Unloaded } from "@trustytoolkit/utils/worker"

import { unpack } from "./unpack.ts"

/** pdf.js asked for something that there isn't. A PDF can name anything. */
export class Unknown extends Error {}

type Waiting = {
  name: string
  resolve: (bytes: Uint8Array<ArrayBuffer>) => void
  reject: (reason: Error) => void
}

export type Library = {
  /** Loads all files, unless they are there or on their way. */
  start: () => void
  /** Waits for a file, and never asks the server for it: that would tell what a PDF needs. */
  read: (name: string) => Promise<Uint8Array<ArrayBuffer>>
  /** How often somebody didn't get a file because it didn't come. */
  losses: () => number
}

export const createLibrary = (
  open: () => Promise<ReadableStream<Uint8Array>>,
  /** Hears that the files didn't come, also if nobody waits for one. */
  failed: () => void = () => {},
): Library => {
  const files = new Map<string, Uint8Array>()
  let state: "new" | "loading" | "failed" | "complete" = "new"
  let waiting: Waiting[] = []
  let losses = 0

  const settle = (isDone: (each: Waiting) => boolean) => {
    waiting = waiting.filter((each) => !isDone(each))
  }

  const lose = (cause?: unknown) => {
    losses += 1
    return new Unloaded("The fonts and other files couldn't be loaded.", { cause })
  }

  const load = async () => {
    try {
      await unpack(await open(), (name, bytes) => {
        files.set(name, bytes)
        settle((each) => {
          if (each.name !== name) return false
          each.resolve(bytes.slice())
          return true
        })
      })
      state = "complete"
      settle(({ name, reject }) => {
        reject(new Unknown(`There is no ${name}.`))
        return true
      })
    } catch (error) {
      state = "failed"
      settle(({ reject }) => {
        reject(lose(error))
        return true
      })
      failed()
    }
  }

  return {
    start: () => {
      if (state === "loading" || state === "complete") return
      state = "loading"
      void load()
    },
    read: async (name) => {
      const bytes = files.get(name)
      // pdf.js may hand the bytes on to a worker, which takes them away from here.
      if (bytes !== undefined) return bytes.slice()
      if (state === "complete") throw new Unknown(`There is no ${name}.`)
      if (state === "failed") throw lose()
      return new Promise((resolve, reject) => waiting.push({ name, resolve, reject }))
    },
    losses: () => losses,
  }
}
