/**
 * What pdf.js needs for some files only: character maps, the standard fonts, and decoders for
 * JPEG 2000 and JBIG2. They are part of the site, and each is loaded when a file asks for it.
 */
const addresses = new Map(
  Object.entries(
    import.meta.glob<string>(
      [
        "../node_modules/pdfjs-dist/cmaps/*.bcmap",
        "../node_modules/pdfjs-dist/standard_fonts/*.{pfb,ttf}",
        "../node_modules/pdfjs-dist/wasm/{jbig2,openjpeg}.wasm",
      ],
      { eager: true, import: "default", query: "?url&no-inline" },
    ),
  ).map(([path, address]) => [path.slice(path.lastIndexOf("/") + 1), address]),
)

/**
 * Loads them for one document. pdf.js leaves out what it can't draw without a word, so `complete`
 * tells whether everything it asked for came.
 */
export const createAssets = () => {
  let failed = false

  const load = async (address: string): Promise<Uint8Array> => {
    try {
      const response = await fetch(address)
      if (!response.ok) throw new Error(`${address} couldn't be loaded.`)
      return new Uint8Array(await response.arrayBuffer())
    } catch (error) {
      failed = true
      throw error
    }
  }

  return {
    /** What pdf.js calls. */
    Factory: class {
      async fetch({ filename }: { filename: string }): Promise<Uint8Array> {
        const address = addresses.get(filename)
        // A file can ask for something that doesn't exist. pdf.js makes do without it.
        if (address === undefined) throw new Error(`${filename} isn't part of the site.`)
        return load(address)
      }
    },
    complete: () => !failed,
  }
}
