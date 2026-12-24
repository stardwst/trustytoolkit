import type { Borrowed } from "@trustytoolkit/pdf/reader/lending"
import { Unknown } from "@trustytoolkit/pdf/reader/library"
import colorEngine from "pdfjs-dist/wasm/qcms_bg.wasm?url&inline"

/**
 * Where pdf.js is told to ask for what it needs. Nothing is there: `serve` answers instead. It has no
 * slash at the start, as pdf.js imports a script from here if a decoder doesn't start. Nobody answers
 * that, and this way the browser refuses it without asking the server, which would see the name.
 */
export const folder = "pdfjs/"

const nameIn = (url: unknown): string | undefined =>
  typeof url === "string" && url.startsWith(folder) ? url.slice(folder.length) : undefined

type Scope = Pick<typeof globalThis, "fetch" | "XMLHttpRequest">

/**
 * Answers what pdf.js loads in the scope of its worker, which it does by name. pdf.js leaves out what
 * it can't draw without a word, so `lose` hears of everything that didn't come.
 */
export const serve = (scope: Scope, library: Pick<Borrowed, "read">, lose: () => void): void => {
  const load = scope.fetch.bind(scope)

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
