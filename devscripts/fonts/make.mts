import { mkdir, readFile, rm, writeFile } from "node:fs/promises"
import { join } from "node:path"
import { fileURLToPath } from "node:url"

import subsetFont from "subset-font"

import { facesOf, fileOf } from "../../design-system/src/fonts.ts"
import handwritingRanges from "../../tools/sign-pdf/node_modules/@fontsource/caveat/unicode.json" with { type: "json" }

/** Where a workspace has the font files of a package. */
const filesOf = (workspace: string, name: string): string =>
  fileURLToPath(new URL(`../../${workspace}/node_modules/${name}/files/`, import.meta.url))

type Files = [name: string, make: () => Promise<Buffer>][]

/** Makes the files of a folder, which has no others after that. */
const fill = async (folder: string, files: Files): Promise<string[]> => {
  await rm(folder, { recursive: true, force: true })
  await mkdir(folder, { recursive: true })
  return Promise.all(
    files.map(async ([name, make]) => {
      await writeFile(join(folder, name), await make())
      return name
    }),
  )
}

/**
 * Google Sans has one drawing for text and one for headings, at 17 and 18 on its axis for optical
 * size. The package's small files have the one for headings, whose spaces are too narrow for small
 * text, and its files with both are half as big again. So these are made from the latter, with the
 * axis fixed. Its license reserves no name, so they may still be called Google Sans.
 */
const text = { opsz: 17 }

/** Makes the font files that pages in these languages need. */
export const makeFonts = (locales: readonly string[], folder: string): Promise<string[]> => {
  const source = filesOf("design-system", "@fontsource-variable/google-sans")
  const parts = new Set(locales.flatMap((locale) => facesOf(locale).map(({ part }) => part)))
  return fill(
    folder,
    [...parts].map((part) => [
      fileOf(part),
      async () =>
        subsetFont(
          await readFile(join(source, `google-sans-${part}-opsz-normal.woff2`)),
          undefined,
          { keepAllGlyphs: true, variationAxes: text, targetFormat: "woff2" },
        ),
    ]),
  )
}

/** All characters of a CSS `unicode-range`. */
const charactersIn = (range: string): string =>
  range
    .split(",")
    .flatMap((part) => {
      const [first = 0, last = first] = part
        .replace("U+", "")
        .split("-")
        .map((code) => Number.parseInt(code, 16))
      return Array.from({ length: last - first + 1 }, (_, index) =>
        String.fromCodePoint(first + index),
      )
    })
    .join("")

/** Accents that a letter can have added to it. The files have some, and their ranges leave them out. */
const accents = "U+0300-036F"

/**
 * Makes the files of Sign PDF's handwriting. The font has more shapes for each letter, for programs
 * that vary them. The tool doesn't, so they are left out, which takes a third off what people load.
 */
export const makeHandwriting = (folder: string): Promise<string[]> => {
  const source = filesOf("tools/sign-pdf", "@fontsource/caveat")
  const letters = charactersIn([...Object.values(handwritingRanges), accents].join())
  return fill(
    folder,
    Object.keys(handwritingRanges).map((part) => [
      `caveat-${part}.woff`,
      async () =>
        subsetFont(await readFile(join(source, `caveat-${part}-500-normal.woff`)), letters, {
          keepFeatures: ["kern"],
          noLayoutClosure: true,
          noHinting: true,
          targetFormat: "woff",
        }),
    ]),
  )
}
