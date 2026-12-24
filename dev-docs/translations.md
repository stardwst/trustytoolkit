# Translations

The site's languages are `locales` in `utils/src/i18n.ts`. A page has one language, which `Shell.astro`
sets as `lang`. A tool is available in the languages that its `tool.ts` has messages for.

## Fonts

The interface font is Google Sans. It has every script that we expect to need except Chinese,
Japanese, Korean and Burmese.

**A page loads fonts for its own language only.** A browser asks for a font file when the page shows a
letter from it, and the name of a person's file is on the page too. If an English page offered the
Cyrillic file, adding `Звіт.pdf` would tell the server that the name is in Cyrillic. The site promises
that files stay on the device, so `facesOf` in `design-system/src/fonts.ts` gives a page only the parts
that its language needs, and the device's fonts draw everything else. An E2E test watches over this.
A page's own text should use every part that the page offers, so that a name adds no request.

The same goes for any other font that draws what people type or open: Sign PDF loads all parts of its
handwriting together, whatever the name is, and tools that draw PDFs load
[all that a PDF could need](./pdfs.md) as one file.

`pnpm fonts` makes the files in `design-system/fonts/` from the npm package, for the languages in
`locales`. `pnpm dev` and `pnpm build` run it first. It is needed because the package's small files
have the drawing for headings, with spaces too narrow for our small text. The script keeps the one
for text. The files aren't in git, as the same package version always gives the same ones.

### Add a language

1. Add it to `locales`, with the messages.
2. Look at `facesOf` for it. Its script has to be in `scripts`. If its alphabet needs nothing from the
   `-ext` part, add it to `basic`, so that the page doesn't offer a part that only names would use.
3. Add its alphabet to `fonts.spec.ts`, which fails if a letter has no font.

### Chinese, Japanese and Korean

These use the fonts of the device. `theme.css` names the usual ones for each language, because the
same character is written differently in each.

If that isn't good enough one day, don't take the packages of Noto Sans in about a hundred slices:
the browser picks slices by the characters on the page, so a file's name would show in the requests.
Make one file instead, with the characters that the site's own texts have in that language.
`subset-font`, which `pnpm fonts` uses, can do that from `@fontsource-variable/noto-sans-jp` and the
like. Leave the remaining characters to the device, and add the package to the notices.

PDFs in these languages often need character maps, which come last in
[the file that PDF tools load](./pdfs.md#the-file). A page in one of these languages may load a file with
the maps first, as that depends on the page and not on the PDF:

1. Add an order to `orders` in `devscripts/pdf-data/make.mts`, such as
   `"pdf-data-maps-first": ["maps", "upright", "foxit", "decoders", "italic"]`.
2. Let `createAssets` in `pdf/src/reader/assets.ts` take the address of either file, and give it the one
   for the page's language.

## Titles drawn as pictures

The wordmarks of the tools are drawings of the English titles. Another language gets its title as text
until it has a drawing of its own: see `wordmark` in [Tools](./tools.md#customize-the-shared-layout).

## Languages written from right to left

The fonts are ready for Arabic, Hebrew, Persian and Urdu. The layout isn't. It needs:

- `dir="rtl"` on `<html>`, from the page's language.
- Classes for the start and end of a line where there are now ones for left and right (`text-start` for
  `text-left`, `ps-4` for `pl-4`, `me-2` for `mr-2`, `border-s` for `border-l`, `start-1.5` for
  `left-1.5`): in `Notice.astro`, `licenses.astro` and `index.astro` of the app, in `file-upload.tsx`,
  `select.tsx` and `workspace.tsx` of the design system, in `MarkView.tsx` of Sign PDF, and in
  `PageGrid.tsx` of Split PDF.
- Arrows and other pictures with a direction turned around.
- `<bdi>` around file names, sizes and dates. Otherwise the parts of a line such as "2.4 MB · 23 pages"
  change places.

Other scripts need some of this too:

- No negative letter spacing outside of Latin, Cyrillic and Greek. It pulls joined Arabic letters into
  each other. It is on the page's title, the site's name and `.action-primary`.
- More line height in titles for Arabic, Hindi and Thai, which reach further up and down.
