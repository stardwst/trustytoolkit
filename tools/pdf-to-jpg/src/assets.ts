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

/** How pdf.js asks for one of them. */
export class Assets {
  async fetch({ filename }: { filename: string }): Promise<Uint8Array> {
    const address = addresses.get(filename)
    if (address === undefined) throw new Error(`${filename} isn't part of the site.`)
    const response = await fetch(address)
    if (!response.ok) throw new Error(`${filename} couldn't be loaded.`)
    return new Uint8Array(await response.arrayBuffer())
  }
}
