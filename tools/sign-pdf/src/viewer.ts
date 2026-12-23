// The build for older browsers. The other one takes features that some people's don't have yet.
import {
  getDocument,
  GlobalWorkerOptions,
  type PDFDocumentProxy,
} from "pdfjs-dist/legacy/build/pdf.mjs"
// oxlint-disable-next-line import/default -- Vite answers `?url` with the address of the file.
import workerUrl from "pdfjs-dist/legacy/build/pdf.worker.min.mjs?url&no-inline"

import { DataFiles } from "./data-files.ts"
import { linesOf, type Piece } from "./lines.ts"
import type { Matrix, Sheet } from "./placement.ts"

/** An open PDF, to look at. Pages are counted from 0. */
export type Viewer = {
  pages: number
  sheet: (page: number) => Promise<Sheet>
  /** Draws a page. Rejects if it can't, or if `signal` says that nobody needs it anymore. */
  draw: (page: number, canvas: HTMLCanvasElement, signal: AbortSignal) => Promise<void>
  close: () => void
}

/** Sharp on a phone, even when a person zooms in, and within what every browser can draw. */
const pixels = { width: 1200, height: 4000 }

GlobalWorkerOptions.workerSrc = workerUrl

const toMatrix = ([a = 1, b = 0, c = 0, d = 1, e = 0, f = 0]: readonly number[]): Matrix => [
  a,
  b,
  c,
  d,
  e,
  f,
]

const measure = async (doc: PDFDocumentProxy, index: number): Promise<Sheet> => {
  const page = await doc.getPage(index + 1)
  const { width, height, transform } = page.getViewport({ scale: 1 })
  // People can sign a page whose text can't be read. They only don't get its lines as places.
  const content = await page.getTextContent().catch(() => ({ items: [] }))
  const pieces = content.items.flatMap((item): Piece[] =>
    "str" in item
      ? [{ text: item.str, transform: toMatrix(item.transform), width: item.width }]
      : [],
  )
  const view = toMatrix(transform)
  return { width, height, transform: view, lines: linesOf(pieces, view) }
}

/** Whether pdf.js says that the file is at fault, and not a lack of memory or of a connection. */
export const isDamage = (error: unknown): boolean =>
  error instanceof Error && error.name === "InvalidPDFException"

export const open = async (file: File): Promise<Viewer> => {
  const task = getDocument({
    data: new Uint8Array(await file.arrayBuffer()),
    BinaryDataFactory: DataFiles,
    useWorkerFetch: false,
    // The same standard fonts everywhere. Which ones a device has differs a lot.
    useSystemFonts: false,
  })
  const doc = await task.promise.catch((error: unknown) => {
    void task.destroy()
    throw error
  })
  const sheets = new Map<number, Promise<Sheet>>()

  return {
    pages: doc.numPages,
    sheet: (index) => {
      const sheet = sheets.get(index) ?? measure(doc, index)
      sheets.set(index, sheet)
      return sheet
    },
    draw: async (index, canvas, signal) => {
      const page = await doc.getPage(index + 1)
      signal.throwIfAborted()
      const { width, height } = page.getViewport({ scale: 1 })
      const scale = Math.min(pixels.width / width, pixels.height / height)
      const viewport = page.getViewport({ scale })
      canvas.width = Math.floor(viewport.width)
      canvas.height = Math.floor(viewport.height)
      const rendering = page.render({ canvas, viewport })
      signal.addEventListener("abort", () => rendering.cancel(), { once: true })
      await rendering.promise
      page.cleanup()
    },
    close: () => void task.destroy(),
  }
}
