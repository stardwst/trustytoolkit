import { isLacking } from "@trustytoolkit/utils/browser"

import address from "../../data/pdf-data.bin?url&no-inline"
import { createLibrary, Gone, type Library } from "./library.ts"
import type { Input, Output } from "./unpacker.worker.ts"

/** How long nothing may arrive. It counts whether or not somebody waits for a file. */
const silence = 15_000

/** Unpacks away from the page, which takes a phone a while. */
const createUnpacker = (found: (name: string, bytes: Uint8Array) => void) => {
  const worker = new Worker(new URL("./unpacker.worker.ts", import.meta.url), { type: "module" })
  const done = new Promise<void>((resolve, reject) => {
    const fail = () => reject(new Error("The file is damaged, or the unpacker didn't load."))
    worker.addEventListener("message", ({ data }: MessageEvent<Output>) => {
      if (data === "done") resolve()
      else if (data === "failed") fail()
      else found(data.name, data.bytes)
    })
    worker.addEventListener("error", fail)
  })
  // Nothing may be waiting for it when it fails.
  done.catch(() => {})
  const send = (input: Input) => worker.postMessage(input)
  return { send, done, end: () => worker.terminate() }
}

/**
 * The download belongs to the page and always goes on to the end, whatever becomes of the PDF: the
 * server sees where it breaks off.
 */
const load = async (found: (name: string, bytes: Uint8Array) => void): Promise<void> => {
  const control = new AbortController()
  let timer: ReturnType<typeof setTimeout> | undefined
  const listen = () => {
    clearTimeout(timer)
    timer = setTimeout(() => control.abort(new Error("Nothing came for too long.")), silence)
  }
  const { send, done, end } = createUnpacker(found)

  const receive = async () => {
    listen()
    const response = await fetch(address, { signal: control.signal })
    if (response.status === 404 || response.status === 410) throw new Gone(`No ${address}.`)
    if (!response.ok || response.body === null) throw new Error(`${address} couldn't be loaded.`)
    const reader = response.body.getReader()
    for (;;) {
      // Each piece follows the one before.
      // oxlint-disable-next-line no-await-in-loop
      const { done: isEnd, value } = await reader.read()
      send(value)
      if (isEnd) break
      listen()
    }
    clearTimeout(timer)
    await done
  }

  try {
    // If the file turns out to be damaged, nobody needs the rest of it.
    await Promise.race([receive(), done.then(() => new Promise<never>(() => {}))])
  } catch (error) {
    control.abort()
    throw error
  } finally {
    clearTimeout(timer)
    end()
  }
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
