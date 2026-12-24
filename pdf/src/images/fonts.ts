/** The fonts of a worker, which TypeScript only knows of a document. */
const { fonts } = globalThis as unknown as FontFaceSource

/**
 * Where pdf.js puts the fonts of a PDF. It takes them out again when it closes the file, but here they
 * stay for as long as the worker does: once one was taken out, WebKit's garbage collector may crash
 * the whole tab when the worker ends, and it ends whenever somebody leaves the page.
 */
export const lasting: Pick<FontFaceSet, "add" | "delete"> = {
  add: (font) => fonts.add(font),
  delete: () => false,
}
