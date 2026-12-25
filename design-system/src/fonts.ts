import ranges from "@fontsource-variable/google-sans/unicode.json" with { type: "json" }

/** A piece of Google Sans, in a file of its own. */
export type Part = keyof typeof ranges

/** The parts that a script needs besides `latin`, which has the digits and most punctuation. */
const scripts: Partial<Record<string, Part[]>> = {
  Arab: ["arabic"],
  Armn: ["armenian"],
  Beng: ["bengali"],
  Cyrl: ["cyrillic", "cyrillic-ext"],
  Deva: ["devanagari"],
  Ethi: ["ethiopic"],
  Geor: ["georgian"],
  Grek: ["greek"],
  Gujr: ["gujarati"],
  Guru: ["gurmukhi"],
  Hebr: ["hebrew"],
  Khmr: ["khmer"],
  Knda: ["kannada"],
  Laoo: ["lao"],
  Latn: ["latin-ext"],
  Mlym: ["malayalam"],
  Orya: ["oriya"],
  Sinh: ["sinhala"],
  Taml: ["tamil"],
  Telu: ["telugu"],
  Thai: ["thai"],
}

/** Languages that can do without their script's `-ext` part. French has only a rare Ÿ there. */
const basic: Partial<Record<string, string[]>> = {
  Latn: "ca da de en es fil fr ga id is it ms nb nl no pt sq sv sw".split(" "),
  Cyrl: "be bg mk ru sr uk".split(" "),
}

const partsOf = (language: string, script: string): Part[] => {
  const parts = scripts[script] ?? []
  if (language === "vi") return [...parts, "vietnamese"]
  return basic[script]?.includes(language) ? parts.filter((part) => !part.endsWith("-ext")) : parts
}

/**
 * Dashes, quotes and dots that Chinese and Japanese write as wide as a character. Google Sans leaves
 * them to the device's font there.
 */
const general = "U+2000-206F"
const narrow = "U+2000-2013,U+2015-2017,U+201A-201B,U+201E-2025,U+2027-206F"
const wide = new Set(["Hans", "Hant", "Jpan"])

export type Face = { part: Part; range: string }

/**
 * The parts of Google Sans that a page in a language may load. The browser asks for a part when the
 * page shows a letter from it, and a file's name is text like any other. With another script's part
 * here, the name of a person's file would tell the server which script it is in. So a page has its
 * own language's parts only, and the device's fonts draw everything else.
 */
export const facesOf = (locale: string): Face[] => {
  const { language, script = "" } = new Intl.Locale(locale).maximize()
  return ["latin" as const, ...partsOf(language, script)].map((part) => ({
    part,
    range: wide.has(script) ? ranges[part].replace(general, narrow) : ranges[part],
  }))
}

export const fileOf = (part: Part): string => `google-sans-${part}.woff2`

const urlOf = (part: Part, urls: Record<string, string>): string => {
  const url = urls[fileOf(part)]
  if (url === undefined) throw new Error(`${fileOf(part)} is missing. Run \`pnpm fonts\`.`)
  return url
}

/** The addresses of the font files that a page in a language may load. `urls` has them by name. */
export const fontUrls = (locale: string, urls: Record<string, string>): string[] =>
  facesOf(locale).map(({ part }) => urlOf(part, urls))

/** The styles that let a page in a language load its fonts. */
export const fontStyles = (locale: string, urls: Record<string, string>): string =>
  facesOf(locale)
    .map(({ part, range }) => {
      const url = urlOf(part, urls)
      return `@font-face{font-family:"Google Sans";font-weight:400 700;font-display:swap;src:url(${url})format("woff2");unicode-range:${range}}`
    })
    .join("")
