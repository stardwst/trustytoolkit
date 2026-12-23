/** The part that is used of a package without types. */
declare module "subset-font" {
  type Options = {
    keepAllGlyphs?: boolean
    keepFeatures?: string[]
    noHinting?: boolean
    noLayoutClosure?: boolean
    variationAxes?: Record<string, number>
    targetFormat: "woff" | "woff2"
  }

  const subsetFont: (font: Buffer, text: string | undefined, options: Options) => Promise<Buffer>
  export default subsetFont
}
