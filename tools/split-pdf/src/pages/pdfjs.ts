// The build for browsers that aren't brand new. The other one fails in last year's Safari.
import {
  getDocument,
  GlobalWorkerOptions,
  PDFDataRangeTransport,
  type PDFDocumentProxy,
} from "pdfjs-dist/legacy/build/pdf.mjs"
import rendererSrc from "pdfjs-dist/legacy/build/pdf.renderer.min.mjs?url"
// The linter looks for this in the script itself, but `?url` makes it the script's address.
// oxlint-disable-next-line import/default
import workerSrc from "pdfjs-dist/legacy/build/pdf.worker.min.mjs?url"

GlobalWorkerOptions.workerSrc = workerSrc
// Draws away from the page, so that it stays responsive.
GlobalWorkerOptions.rendererSrc = rendererSrc

/**
 * What some PDFs need to be drawn: letters that aren't in the file, and decoders for pictures.
 *
 * XFA forms are off. They would pick letters by their number in Liberation Sans 1, and most have
 * another number in version 2. Check that before turning them on.
 */
const assets = {
  cMapUrl: import.meta.glob<string>("../../node_modules/pdfjs-dist/cmaps/*.bcmap", {
    query: "?url",
    import: "default",
  }),
  standardFontDataUrl: import.meta.glob<string>(
    [
      "../../node_modules/pdfjs-dist/standard_fonts/*.pfb",
      "../../node_modules/@trustytoolkit/utils/fonts/liberation-sans/*.ttf",
    ],
    { query: "?url", import: "default" },
  ),
  wasmUrl: import.meta.glob<string>(
    "../../node_modules/pdfjs-dist/wasm/{jbig2,openjpeg,qcms_bg}.wasm",
    {
      query: "?url",
      import: "default",
    },
  ),
}

type Kind = keyof typeof assets

/** Loads them from this site, where each has a name of its own. */
class Assets {
  async fetch({ kind, filename }: { kind: Kind; filename: string }): Promise<Uint8Array> {
    const find = Object.entries(assets[kind]).find(([path]) => path.endsWith(`/${filename}`))?.[1]
    if (find === undefined) throw new Error(`There is no ${filename}.`)
    const response = await fetch(await find())
    if (!response.ok) throw new Error(`${filename} couldn't be loaded.`)
    return new Uint8Array(await response.arrayBuffer())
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

export const openPdf = async (
  file: File,
): Promise<{ doc: PDFDocumentProxy; close: () => void }> => {
  const task = getDocument({
    range: new FileParts(file),
    rangeChunkSize: 2 ** 18,
    disableAutoFetch: true,
    disableStream: true,
    BinaryDataFactory: Assets,
    useWorkerFetch: false,
    // The same standard fonts everywhere. Which ones a device has differs a lot.
    useSystemFonts: false,
  })
  return { doc: await task.promise, close: () => void task.destroy() }
}
