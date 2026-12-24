import { Unloaded } from "@trustytoolkit/utils/worker"
// The build for browsers that aren't brand new. The other one fails in last year's Safari.
import {
  getDocument,
  PDFWorker,
  type PDFDocumentLoadingTask,
  type PDFDocumentProxy,
} from "pdfjs-dist/legacy/build/pdf.mjs"
// The linter looks for this in the script itself, but `?url` makes it the script's address.
// oxlint-disable-next-line import/default
import workerSrc from "pdfjs-dist/legacy/build/pdf.worker.min.mjs?url&no-inline"
import type { DocumentInitParameters } from "pdfjs-dist/types/src/display/api.js"

import { assets } from "./assets.ts"
import { Missing, readFrom, type Reader } from "./library.ts"

export type OpenPdf = {
  pages: number
  /**
   * Does something with the document. If something for it isn't there, pdf.js goes on without a word
   * and keeps the wrong result, so `work` is then done once more with the file opened anew. Rejects
   * with `Missing` if that doesn't help. It never makes a request that the server could see.
   */
  use: <Result>(work: (doc: PDFDocumentProxy) => Promise<Result>) => Promise<Result>
  close: () => void
}

type Options = {
  /** Where the file is read from. Asked for each time that it is opened. */
  source: () => Promise<
    Pick<
      DocumentInitParameters,
      "data" | "range" | "rangeChunkSize" | "disableAutoFetch" | "disableStream"
    >
  >
  /** Hears when a page has waited a while for something, and when that is over. */
  onWaiting: (isWaiting: boolean) => void
}

type Opened = { doc: PDFDocumentProxy; task: PDFDocumentLoadingTask; reader: Reader }

/**
 * Starts the script that reads files. pdf.js would do it too, but if the script doesn't come once, it
 * never asks for it again.
 */
const startReader = () => {
  const port = new Worker(workerSrc, { type: "module" })
  const ready = new Promise<void>((resolve, reject) => {
    port.addEventListener("message", () => resolve(), { once: true })
    port.addEventListener("error", () => reject(new Unloaded("The reader didn't load.")), {
      once: true,
    })
  })
  const worker = PDFWorker.create({ port })
  const end = () => {
    worker.destroy()
    port.terminate()
  }
  return { worker, ready, end }
}

/** Opens a PDF to draw its pages. Rejects with `Unloaded` if pdf.js's own script doesn't come. */
export const openPdf = async ({ source, onWaiting }: Options): Promise<OpenPdf> => {
  const { worker, ready, end } = startReader()
  // Later than pdf.js, so that the first page doesn't have to wait.
  ready.then(assets.start).catch(() => {})
  const tasks = new Set<PDFDocumentLoadingTask>()
  let isClosed = false

  const drop = async (task: PDFDocumentLoadingTask) => {
    tasks.delete(task)
    await task.destroy()
  }

  const close = async () => {
    isClosed = true
    // Before that it can't answer a goodbye, and if it never came, it won't.
    await ready.then(() => Promise.allSettled([...tasks].map(drop))).catch(() => {})
    end()
  }

  const open = async (isFirst: boolean): Promise<Opened> => {
    const reader = readFrom(assets, (isWaiting) => {
      if (!isClosed) onWaiting(isWaiting)
    })
    const from = await source()
    if (isClosed) throw new Error("The file was closed.")
    const task = getDocument({
      ...from,
      worker,
      BinaryDataFactory: class {
        fetch({ filename }: { filename: string }): Promise<Uint8Array> {
          return reader.read(filename)
        }
      },
      useWorkerFetch: false,
      // The same standard fonts everywhere. Which ones a device has differs a lot.
      useSystemFonts: false,
      // Opening a file again would load the script for it again, and the server may see that.
      disableWorkerRendering: !isFirst,
    })
    tasks.add(task)
    return { doc: await Promise.race([task.promise, ready.then(() => task.promise)]), task, reader }
  }

  /** The document that all share as long as it misses nothing. */
  let shared: Opened | undefined
  try {
    shared = await open(true)
  } catch (error) {
    // If the script didn't come, the file isn't to blame.
    await ready
    throw error
  } finally {
    if (shared === undefined) void close()
  }
  const pages = shared.doc.numPages

  /** Tries it with a document, which is of no more use to anybody once it has missed something. */
  const attempt = async <Result>(
    opened: Opened,
    work: (doc: PDFDocumentProxy) => Promise<Result>,
  ): Promise<{ result: Result } | Missing> => {
    const { doc, reader, task } = opened
    try {
      const result = await work(doc)
      const missing = reader.missing()
      if (missing === undefined) return { result }
    } catch (error) {
      if (reader.missing() === undefined) throw error
    }
    if (shared === opened) shared = undefined
    await drop(task)
    return reader.missing() ?? new Missing()
  }

  /**
   * pdf.js forgets a decoder that didn't come only when no document is open anymore. Another one
   * would then draw without it and not even ask. So there is one at a time, and each waits its turn.
   */
  let last: Promise<unknown> = Promise.resolve()
  const inTurn = <Result>(run: () => Promise<Result>): Promise<Result> => {
    const turn = last.then(run)
    last = turn.catch(() => {})
    return turn
  }

  return {
    pages,
    use: async (work) => {
      if (shared !== undefined) {
        const outcome = await attempt(shared, work)
        if (!(outcome instanceof Missing)) return outcome.result
      }
      // It may be another page that missed something. A document of its own tells.
      return inTurn(async () => {
        if (shared !== undefined) {
          const outcome = await attempt(shared, work)
          if (!(outcome instanceof Missing)) return outcome.result
        }
        const own = await open(false)
        try {
          const outcome = await attempt(own, work)
          if (outcome instanceof Missing) throw outcome
          return outcome.result
        } finally {
          if (own.reader.missing() === undefined) shared = own
        }
      })
    },
    close: () => void close(),
  }
}
