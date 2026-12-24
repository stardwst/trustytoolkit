import { assets } from "@trustytoolkit/pdf/reader/assets"
import { Missing } from "@trustytoolkit/pdf/reader/library"
import { openPdf } from "@trustytoolkit/pdf/reader/open"

import { linesOf, type Piece } from "./lines.ts"
import type { Matrix, Sheet } from "./placement.ts"

/** An open PDF, to look at. Pages are counted from 0. */
export type Viewer = {
  pages: number
  /**
   * Tells the page's size and text. If the text takes long or something for it isn't there, it first
   * tells the size alone, which is enough to sign the page.
   */
  sheet: (page: number, tell: (sheet: Sheet) => void) => Promise<void>
  /** The sheet as `sheet` has told it so far. Doesn't wait for anything. */
  known: (page: number) => Sheet | undefined
  /**
   * Draws a page. Rejects if it can't, or if `signal` says that nobody needs it anymore. That is with
   * `Missing` if something for the page isn't there.
   */
  draw: (page: number, canvas: HTMLCanvasElement, signal: AbortSignal) => Promise<void>
  close: () => void
}

/** Sharp on a phone, even when a person zooms in, and within what every browser can draw. */
const pixels = { width: 1200, height: 4000 }

/** How long the text of a page may take before people can sign without it. */
const patience = 500

const toMatrix = ([a = 1, b = 0, c = 0, d = 1, e = 0, f = 0]: readonly number[]): Matrix => [
  a,
  b,
  c,
  d,
  e,
  f,
]

/** Whether pdf.js says that the file is at fault, and not a lack of memory or of a connection. */
export const isDamage = (error: unknown): boolean =>
  error instanceof Error && error.name === "InvalidPDFException"

export const open = async (
  file: File,
  onWaiting: (isWaiting: boolean) => void,
): Promise<Viewer> => {
  const { pages, use, close } = await openPdf({
    source: async () => ({ data: new Uint8Array(await file.arrayBuffer()) }),
    onWaiting,
  })
  const sheets = new Map<number, Sheet>()
  const sizes = new Map<number, Sheet>()

  const measure = (index: number, tellSize: (sheet: Sheet) => void): Promise<Sheet> =>
    use(async (doc) => {
      const page = await doc.getPage(index + 1)
      const { width, height, transform } = page.getViewport({ scale: 1 })
      const view = toMatrix(transform)
      const bare = { width, height, transform: view, lines: [] }
      tellSize(bare)
      // People can sign a page whose text can't be read. They only don't get its lines as places.
      const content = await page.getTextContent().catch(() => undefined)
      if (content === undefined) return bare
      const pieces = content.items.flatMap((item): Piece[] =>
        "str" in item
          ? [{ text: item.str, transform: toMatrix(item.transform), width: item.width }]
          : [],
      )
      return { ...bare, lines: linesOf(pieces, view) }
    })

  const sheet: Viewer["sheet"] = async (index, tell) => {
    const known = sheets.get(index)
    if (known !== undefined) {
      tell(known)
      return
    }
    let bare: Sheet | undefined
    const timer = setTimeout(() => bare && tell(bare), patience)
    try {
      const measured = await measure(index, (size) => {
        bare = size
        sizes.set(index, size)
      })
      sheets.set(index, measured)
      tell(measured)
    } catch (error) {
      if (!(error instanceof Missing)) throw error
      if (bare) tell(bare)
      if (error.isUnsupported) return
      await assets.whole()
      await sheet(index, tell)
    } finally {
      clearTimeout(timer)
    }
  }

  return {
    pages,
    sheet,
    known: (index) => sheets.get(index) ?? sizes.get(index),
    draw: (index, canvas, signal) =>
      use(async (doc) => {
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
      }).catch((error: unknown) => {
        // Wrong text is worse than none to somebody who signs.
        if (error instanceof Missing && !signal.aborted) canvas.width = 0
        throw error
      }),
    close,
  }
}
