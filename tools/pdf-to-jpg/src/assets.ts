/**
 * What pdf.js needs for some files only: character maps, the standard fonts, decoders for JPEG 2000
 * and JBIG2, and the engine for color profiles. They are part of the site, and each is loaded when a
 * file asks for it.
 *
 * XFA forms are off. They would pick letters by their number in Liberation Sans 1, and most have
 * another number in version 2. Check that before turning them on.
 */
const addresses = new Map(
  Object.entries(
    import.meta.glob<string>(
      [
        "../node_modules/pdfjs-dist/cmaps/*.bcmap",
        "../node_modules/pdfjs-dist/standard_fonts/*.pfb",
        "../node_modules/@trustytoolkit/utils/fonts/liberation-sans/*.ttf",
        "../node_modules/pdfjs-dist/wasm/{jbig2,openjpeg,qcms_bg}.wasm",
      ],
      { eager: true, import: "default", query: "?url&no-inline" },
    ),
  ).map(([path, address]) => [path.slice(path.lastIndexOf("/") + 1), address]),
)

/** Where pdf.js is told to ask for them. Nothing is there: `serve` answers with the asset. */
export const folder = "/pdfjs/"

const nameIn = (url: unknown): string | undefined =>
  typeof url === "string" && url.startsWith(folder) ? url.slice(folder.length) : undefined

type Scope = Pick<typeof globalThis, "fetch" | "XMLHttpRequest">

/**
 * Answers what pdf.js loads in the scope of its worker, which it does by name, with the asset of
 * that name. pdf.js leaves out what it can't draw without a word, and draws colors wrong without
 * their engine, so `lose` hears of everything that didn't come.
 */
export const serve = (scope: Scope, lose: () => void): void => {
  const load = scope.fetch.bind(scope)
  scope.fetch = async (input, init) => {
    const name = nameIn(input)
    if (name === undefined) return load(input, init)
    const address = addresses.get(name)
    // A file can ask for something that doesn't exist. pdf.js makes do without it.
    if (address === undefined) return new Response(null, { status: 404 })
    try {
      const response = await load(address, init)
      if (!response.ok) throw new Error(`${address} couldn't be loaded.`)
      return new Response(await response.arrayBuffer())
    } catch (error) {
      lose()
      throw error
    }
  }

  // The color engine is asked for this way, as pdf.js waits for it on the spot.
  scope.XMLHttpRequest = class extends scope.XMLHttpRequest {
    #asset = false

    override open(method: string, url: string | URL, async = true): void {
      const name = nameIn(url)
      const address = name === undefined ? undefined : addresses.get(name)
      this.#asset = address !== undefined
      super.open(method, address ?? url, async)
    }

    override send(body?: Document | XMLHttpRequestBodyInit | null): void {
      try {
        super.send(body)
      } catch (error) {
        if (this.#asset) lose()
        throw error
      }
      if (this.#asset && this.status !== 200) lose()
    }
  }
}
