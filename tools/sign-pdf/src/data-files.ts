/**
 * What pdf.js needs for some documents: character maps for East Asian text, fonts for documents that
 * don't bring their own, and decoders for some pictures. Each is loaded when a page needs it.
 *
 * XFA forms are off. They would pick letters by their number in Liberation Sans 1, and most have
 * another number in version 2. Check that before turning them on.
 */
const urls = import.meta.glob<string>(
  [
    "../node_modules/pdfjs-dist/cmaps/*.bcmap",
    "../node_modules/pdfjs-dist/standard_fonts/*.pfb",
    "../node_modules/@trustytoolkit/utils/fonts/liberation-sans/*.ttf",
    "../node_modules/pdfjs-dist/wasm/{jbig2,openjpeg,qcms_bg}.wasm",
  ],
  { query: "?url&no-inline", import: "default", eager: true },
)

const byName = new Map(Object.entries(urls).map(([path, url]) => [path.split("/").at(-1), url]))

/** Finds the files by the names that pdf.js knows them by. The build gives them others. */
export class DataFiles {
  async fetch({ filename }: { filename: string }): Promise<Uint8Array> {
    const url = byName.get(filename)
    if (url === undefined) throw new Error(`There is no ${filename}.`)
    const response = await fetch(url)
    if (!response.ok) throw new Error(`${filename} couldn't be loaded.`)
    return new Uint8Array(await response.arrayBuffer())
  }
}
