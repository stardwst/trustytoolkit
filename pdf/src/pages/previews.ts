import { canReadPageCanvas } from "@trustytoolkit/utils/canvas"
import { Unloaded } from "@trustytoolkit/utils/worker"
import type { PDFDocumentProxy } from "pdfjs-dist"

/** The longest side of a preview, in the page's own pixels. */
const side = 176

export type Previews = {
  /**
   * Draws a page, counted from 1, when its turn comes, and returns the picture's address. Rejects
   * once `signal` says that nobody is looking anymore, or if the page can't be drawn. That is with
   * `Unloaded` if pdf.js didn't come, and with `Missing` if something for the page didn't.
   */
  draw: (page: number, signal: AbortSignal) => Promise<string>
  /** Gives back the memory. The addresses stop working. */
  close: () => void
}

type Task = {
  page: number
  signal: AbortSignal
  resolve: (url: string) => void
  reject: (reason: unknown) => void
}

const closed = () => new Error("The previews were closed.")

const drawPage = async (doc: PDFDocumentProxy, number: number): Promise<Blob> => {
  const page = await doc.getPage(number)
  try {
    const { width, height } = page.getViewport({ scale: 1 })
    const scale = (side * Math.min(devicePixelRatio, 2)) / Math.max(width, height)
    const viewport = page.getViewport({ scale })
    const canvas = document.createElement("canvas")
    canvas.width = Math.max(1, Math.round(viewport.width))
    canvas.height = Math.max(1, Math.round(viewport.height))
    await page.render({ canvas, viewport }).promise
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.85),
    )
    // Some browsers hold on to a canvas for a while.
    canvas.width = 0
    if (blob === null) throw new Error("The page couldn't be drawn.")
    return blob
  } finally {
    page.cleanup()
  }
}

/**
 * Small pictures of a file's pages. They are drawn one at a time and kept as JPEGs, each a few
 * kilobytes, so that a document with a thousand pages doesn't take a thousand canvases.
 */
export const createPreviews = (
  file: File,
  /** Hears when a page has waited a while for something, and when that is over. */
  onWaiting: (isWaiting: boolean) => void,
): Previews => {
  let tasks: Task[] = []
  const urls: string[] = []
  let isBusy = false
  let isClosed = false

  const load = async () => {
    // Such a browser gives noise instead, which is worse than no picture.
    if (!canReadPageCanvas()) throw new Error("The browser hides what is drawn.")
    // The library is large, so it comes only with the first file.
    const { openFile } = await import("./pdfjs.ts").catch(() => {
      throw new Unloaded("The previews didn't load.")
    })
    return openFile(file, onWaiting)
  }

  // At once and not with the first page, as a file that the tool turns away has none.
  const opened = load()
  opened.catch(() => {})

  /** The first page that somebody still looks at. The browser asks for pages in any order. */
  const next = (): Task | undefined => {
    const [first, ...rest] = tasks
      .filter(({ signal }) => !signal.aborted)
      .toSorted((a, b) => a.page - b.page)
    tasks = rest
    return first
  }

  const work = async (): Promise<void> => {
    if (isBusy) return
    isBusy = true
    for (let task = next(); task !== undefined; task = next()) {
      try {
        // One at a time, on purpose: see above.
        // oxlint-disable-next-line no-await-in-loop
        const { use } = await opened
        // oxlint-disable-next-line no-await-in-loop
        const picture = await use((doc) => drawPage(doc, task.page))
        if (isClosed) throw closed()
        const url = URL.createObjectURL(picture)
        urls.push(url)
        task.resolve(url)
      } catch (error) {
        task.reject(error)
      }
    }
    isBusy = false
  }

  const close = () => {
    isClosed = true
    tasks.forEach(({ reject }) => reject(closed()))
    tasks = []
    urls.splice(0).forEach((url) => URL.revokeObjectURL(url))
    opened.then((pdf) => pdf.close()).catch(() => {})
  }

  return {
    draw: (page, signal) =>
      new Promise((resolve, reject) => {
        if (isClosed) {
          reject(closed())
          return
        }
        signal.addEventListener("abort", () => reject(signal.reason), { once: true })
        tasks.push({ page, signal, resolve, reject })
        void work()
      }),
    close,
  }
}
