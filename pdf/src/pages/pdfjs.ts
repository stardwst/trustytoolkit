// The build for browsers that aren't brand new. The other one fails in last year's Safari.
import {
  getDocument,
  GlobalWorkerOptions,
  PDFDataRangeTransport,
  PDFWorker,
  type PDFDocumentProxy,
} from "pdfjs-dist/legacy/build/pdf.mjs"
import rendererSrc from "pdfjs-dist/legacy/build/pdf.renderer.min.mjs?url"
// The linter looks for this in the script itself, but `?url` makes it the script's address.
// oxlint-disable-next-line import/default
import workerSrc from "pdfjs-dist/legacy/build/pdf.worker.min.mjs?url"

import { createAssets } from "../reader/assets.ts"

GlobalWorkerOptions.workerSrc = workerSrc
// Draws away from the page, so that it stays responsive.
GlobalWorkerOptions.rendererSrc = rendererSrc

const library = createAssets()

class Assets {
  fetch({ filename }: { filename: string }): Promise<Uint8Array> {
    return library.read(filename)
  }
}

/** Reads the parts of a file that are needed, and never all of it at once. */
class FileParts extends PDFDataRangeTransport {
  readonly #file: File

  constructor(file: File) {
    super(file.size, null)
    this.#file = file
  }

  override requestDataRange(begin: number, end: number): void {
    this.#file
      .slice(begin, end)
      .arrayBuffer()
      .then((part) => this.onDataRange(begin, new Uint8Array(part)))
      // The file is gone. Without its data, nothing more can be drawn.
      .catch(() => this.abort())
  }
}

export type OpenPdf = {
  doc: PDFDocumentProxy
  /** Whether everything that its pages needed came. pdf.js draws them without the rest, wrongly. */
  isComplete: () => boolean
  close: () => void
}

export const openPdf = async (file: File): Promise<OpenPdf> => {
  const before = library.losses()
  const worker = PDFWorker.create({})
  // Later than pdf.js, so that the first page doesn't have to wait.
  void worker.promise.then(library.start, () => {})
  const task = getDocument({
    worker,
    range: new FileParts(file),
    rangeChunkSize: 2 ** 18,
    disableAutoFetch: true,
    disableStream: true,
    BinaryDataFactory: Assets,
    useWorkerFetch: false,
    // The same standard fonts everywhere. Which ones a device has differs a lot.
    useSystemFonts: false,
  })
  const close = () => void task.destroy().then(() => worker.destroy())
  const doc = await task.promise.catch((error: unknown) => {
    close()
    throw error
  })
  return { doc, isComplete: () => library.losses() === before, close }
}
