import { isLacking } from "@trustytoolkit/utils/browser"

import type { Output } from "./download.worker.ts"
import { createLibrary, Gone, type Library } from "./library.ts"

/**
 * Loads and unpacks everything in a worker of its own. The server sees where a download breaks off, so
 * nothing that becomes of a PDF may end it or hold it up, not even one that keeps the page busy.
 */
const load = (found: (name: string, bytes: Uint8Array) => void): Promise<void> => {
  const worker = new Worker(new URL("./download.worker.ts", import.meta.url), { type: "module" })
  return new Promise<void>((resolve, reject) => {
    worker.addEventListener("message", ({ data }: MessageEvent<Output>) => {
      if (data === "done") resolve()
      else if (data === "gone") reject(new Gone("The server doesn't have the file."))
      else if (data === "failed") reject(new Error("The download failed."))
      else found(data.name, data.bytes)
    })
    worker.addEventListener("error", () => reject(new Error("The download didn't start.")))
  }).finally(() => worker.terminate())
}

/** Resolves once somebody sees the page. */
const seen = async (): Promise<void> => {
  while (document.hidden) {
    // oxlint-disable-next-line no-await-in-loop
    await new Promise((resolve) =>
      document.addEventListener("visibilitychange", resolve, { once: true }),
    )
  }
}

/** Not at the same moment on every device, or all would come back at once after the site was down. */
const wait = async (pause: number): Promise<void> => {
  await new Promise((resolve) => setTimeout(resolve, pause * (1 + Math.random() / 4)))
  await seen()
}

const create = (): Library => {
  const canUnpack = !isLacking("DecompressionStream")
  const library = createLibrary({
    load,
    wait,
    canUse: (name) => canUnpack && !(name.endsWith(".wasm") && isLacking("WebAssembly")),
  })
  // Such a browser would load it for nothing.
  if (!canUnpack) return { ...library, start: () => {}, resume: () => {} }
  globalThis.addEventListener?.("online", () => void seen().then(library.resume))
  return library
}

/**
 * What pdf.js needs to draw some PDFs: fonts for text that brings none, character maps for East Asian
 * text, and decoders for pictures. Which of them a PDF needs says something about it, so every PDF
 * loads all of them, as one file. A tool calls `start` once pdf.js itself is there, for each new PDF.
 * What happens next may not depend on what is in the PDF. There is one library for the page, and a
 * worker borrows from it, as in `lending.ts`.
 *
 * XFA forms are off. They would pick letters by their number in Liberation Sans 1, and most have
 * another number in version 2. Check that before turning them on.
 */
export const assets: Library = create()
