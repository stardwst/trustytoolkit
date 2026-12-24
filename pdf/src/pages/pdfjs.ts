import { GlobalWorkerOptions, PDFDataRangeTransport } from "pdfjs-dist/legacy/build/pdf.mjs"
import rendererSrc from "pdfjs-dist/legacy/build/pdf.renderer.min.mjs?url"

import { openPdf, type OpenPdf } from "../reader/open.ts"

// Draws away from the page, so that it stays responsive.
GlobalWorkerOptions.rendererSrc = rendererSrc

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

export const openFile = (file: File, onWaiting: (isWaiting: boolean) => void): Promise<OpenPdf> =>
  openPdf({
    source: async () => ({
      range: new FileParts(file),
      rangeChunkSize: 2 ** 18,
      disableAutoFetch: true,
      disableStream: true,
    }),
    onWaiting,
  })
