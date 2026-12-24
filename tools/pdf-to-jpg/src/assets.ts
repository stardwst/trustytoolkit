import { createAssets } from "@trustytoolkit/pdf/reader/assets"
import { Unknown } from "@trustytoolkit/pdf/reader/library"
import colorEngine from "pdfjs-dist/wasm/qcms_bg.wasm?url&inline"

/** Where pdf.js is told to ask for what it needs. Nothing is there: `serve` answers instead. */
export const folder = "/pdfjs/"

const nameIn = (url: unknown): string | undefined =>
  typeof url === "string" && url.startsWith(folder) ? url.slice(folder.length) : undefined

type Scope = Pick<typeof globalThis, "fetch" | "XMLHttpRequest">

/**
 * Answers what pdf.js loads in the scope of its worker, which it does by name. pdf.js leaves out what
 * it can't draw without a word, so `lose` hears of everything that didn't come, and `failed` of a
 * download that broke off, which goes for later PDFs too.
 */
export const serve = (scope: Scope, { lose, failed }: { lose: () => void; failed: () => void }) => {
  const library = createAssets(failed)
  const load = scope.fetch.bind(scope)
  // Everything it needs is the same for every PDF, and pdf.js is there by now.
  library.start()

  scope.fetch = async (input, init) => {
    const name = nameIn(input)
    if (name === undefined) return load(input, init)
    try {
      return new Response(await library.read(name))
    } catch (error) {
      // A file can ask for something that doesn't exist. pdf.js makes do without it.
      if (error instanceof Unknown) return new Response(null, { status: 404 })
      lose()
      throw error
    }
  }

  // The engine for color profiles is asked for this way, as pdf.js waits for it on the spot. So it is
  // part of this script.
  scope.XMLHttpRequest = class extends scope.XMLHttpRequest {
    override open(method: string, url: string | URL, async = true): void {
      super.open(method, nameIn(url) === "qcms_bg.wasm" ? colorEngine : url, async)
    }
  }
}
