import { mkdir, readFile, rm, writeFile } from "node:fs/promises"
import { join } from "node:path"
import { fileURLToPath } from "node:url"

import subsetFont from "subset-font"

import { facesOf, fileOf } from "../../design-system/src/fonts.ts"

const source = fileURLToPath(
  new URL(
    "../../design-system/node_modules/@fontsource-variable/google-sans/files/",
    import.meta.url,
  ),
)

/**
 * Google Sans has one drawing for text and one for headings, at 17 and 18 on its axis for optical
 * size. The package's small files have the one for headings, whose spaces are too narrow for small
 * text, and its files with both are half as big again. So these are made from the latter, with the
 * axis fixed. Its license reserves no name, so they may still be called Google Sans.
 */
const text = { opsz: 17 }

/** Makes the font files that pages in these languages need, and removes any others. */
export const makeFonts = async (locales: readonly string[], folder: string): Promise<string[]> => {
  const parts = [...new Set(locales.flatMap((locale) => facesOf(locale).map(({ part }) => part)))]
  await rm(folder, { recursive: true, force: true })
  await mkdir(folder, { recursive: true })
  return Promise.all(
    parts.map(async (part) => {
      const font = await subsetFont(
        await readFile(join(source, `google-sans-${part}-opsz-normal.woff2`)),
        undefined,
        { keepAllGlyphs: true, variationAxes: text, targetFormat: "woff2" },
      )
      await writeFile(join(folder, fileOf(part)), font)
      return fileOf(part)
    }),
  )
}
