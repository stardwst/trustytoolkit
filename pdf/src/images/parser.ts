/** What the parser says when something it needs didn't come. pdf.js takes no notice of it. */
export const lost = "lost"

/** What comes with the port to the page's library. pdf.js takes no notice of it either. */
export const lent = "lent"

/** Said for every new file, whatever it is. */
export const added = "added"

/** The tool's own code didn't come, so nothing can be said about any file. */
export class Unloaded extends Error {}

export type Parser = {
  port: Worker
  /** Rejects if the worker can't be loaded. pdf.js would wait for it for good. */
  unloaded: Promise<never>
  /** How often something it needed didn't come. */
  losses: () => number
}

/** Watches over the worker that pdf.js reads files in, and hands it the port to the page's library. */
export const watch = (port: Worker, library: MessagePort): Parser => {
  let losses = 0
  let loaded = false
  const unloaded = new Promise<never>((_, reject) => {
    port.addEventListener("message", ({ data }: MessageEvent) => {
      loaded = true
      if (data === lost) losses += 1
    })
    port.addEventListener("error", (event) => {
      if (loaded) return
      event.preventDefault()
      reject(new Unloaded("The parser couldn't be loaded."))
    })
  })
  // Nothing may be waiting for it when it fails.
  unloaded.catch(() => {})
  port.postMessage(lent, [library])
  return { port, unloaded, losses: () => losses }
}
