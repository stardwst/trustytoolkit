import { MakeError } from "./failure.ts"

/** Loads something when it is first asked for, and again after that has failed. */
export const once = <Loaded>(start: () => Promise<Loaded>): (() => Promise<Loaded>) => {
  let loaded: Promise<Loaded> | undefined
  // Without WebAssembly, some fail before they have a promise to say so with.
  const begin = async () => start()
  return () =>
    (loaded ??= begin().catch((error: unknown) => {
      loaded = undefined
      // Running out of memory is no fault of the connection.
      throw error instanceof RangeError ? error : new MakeError("load")
    }))
}
