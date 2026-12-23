/** The part that is used of a package without types. */
declare module "subset-font" {
  type Options = {
    keepAllGlyphs: true
    variationAxes: Record<string, number>
    targetFormat: "woff2"
  }

  const subsetFont: (font: Buffer, text: undefined, options: Options) => Promise<Buffer>
  export default subsetFont
}
