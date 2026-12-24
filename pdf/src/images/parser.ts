/** What the parser says when something it needs didn't come. pdf.js takes no notice of it. */
export const lost = "lost"

/** What the parser says when the download of all that it could need broke off. */
export const broken = "broken"

/** The tool's own code didn't come, so nothing can be said about any file. */
export class Unloaded extends Error {}

export type Parser = {
  port: Worker
  /** Rejects if the worker can't be loaded. pdf.js would wait for it for good. */
  unloaded: Promise<never>
  /** How often something it needed didn't come. */
  losses: () => number
  /** Whether the next PDF should get a new one, which starts the download again. */
  isBroken: () => boolean
}

/** Watches over the worker that pdf.js reads files in. */
export const watch = (port: Worker): Parser => {
  let losses = 0
  let loaded = false
  let isBroken = false
  const unloaded = new Promise<never>((_, reject) => {
    port.addEventListener("message", ({ data }: MessageEvent) => {
      loaded = true
      if (data === lost) losses += 1
      if (data === broken) isBroken = true
    })
    port.addEventListener("error", (event) => {
      if (loaded) return
      event.preventDefault()
      reject(new Unloaded("The parser couldn't be loaded."))
    })
  })
  // Nothing may be waiting for it when it fails.
  unloaded.catch(() => {})
  return { port, unloaded, losses: () => losses, isBroken: () => isBroken }
}
