import { capitalize, lower, type Language } from "./letters.ts"

const listOf = (text: string): string[] => text.trim().split(/\s+/)

/** Short forms with a period behind them, in English. */
const english = listOf(`
  mr mrs ms dr prof st vs cf etc approx inc ltd corp co fig figs vol vols al ave blvd dept est jr sr esq lbs oz
  ca pp ed eds gen sgt capt rev hon gov incl excl resp tel ext hrs mins`)

/** Those of other languages: German, Polish, French, Spanish, Italian, Dutch, Turkish, Russian, Greek. */
const foreign = listOf(`
  dr prof st vs cf etc al ca fig vol nr tel
  bzw evtl ggf inkl exkl usw vgl sog bspw zzgl abs mwst
  np tzw itd itp ul tj wg zob
  chap suiv env av bd mme mlle
  sra srta ud uds pág
  sig dott ecc pag
  bijv enz blz dhr mevr
  vb örn bkz
  см стр ул др гл рис напр пр им
  κα βλ`)

const forms = { english: new Set(english), foreign: new Set(foreign) }

/** Whether a period behind a word can belong to it, and not end a sentence. */
export const isShortened = (text: string, language?: Language): boolean => {
  const small = text.toLowerCase()
  if (language === undefined) return forms.english.has(small) || forms.foreign.has(small)
  return forms[language === "en" ? "english" : "foreign"].has(small)
}

/** English short forms that always have a capital, as they belong to a name. */
const named = new Set(listOf("mr mrs ms dr prof st jr sr ltd inc corp"))

export const isNamed = (small: string, language: Language): boolean =>
  language === "en" && named.has(small)

/** Short forms with periods inside, as they are written. */
const known = {
  english: listOf("e.g i.e a.m p.m a.k.a w.r.t Ph.D"),
  foreign: listOf(`
    z.B d.h u.a i.d.R e.V o.ä u.U m.E
    m.in m.st p.ex p.ej s.r.o d.o.o t.ex bl.a o.s.v d.v.s
    т.е т.д т.п т.к т.н и.о κ.λπ κ.ά π.χ`),
}
const spelling = new Map(
  [...known.english, ...known.foreign].map((form) => [form.toLowerCase(), form]),
)
const isEnglish = new Set(known.english.map((form) => form.toLowerCase()))

export const isForm = (text: string): boolean => text.includes(".")

/**
 * A short form with periods, which mostly stays as it is typed. In a line of capitals, and in small
 * letters where each word gets a capital, it has to be guessed.
 */
export const styleForm = (
  text: string,
  { caps, title, language }: { caps: boolean; title: boolean; language: Language },
): string => {
  const [, own = text, ending = ""] = /^(.*?)(\.?['’]\p{L}+)?$/u.exec(text) ?? []
  const small = lower(own, language)
  const usual = spelling.get(small)
  // In English, `D.H.` is rather somebody's initials.
  const form = isEnglish.has(small) === (language === "en") ? usual : undefined
  if (caps) {
    const each = own.replace(/[^.]+/g, (part) => capitalize(lower(part, language), language))
    return (form ?? each) + lower(ending, language)
  }
  if (!title || own !== small || usual === small) return text
  if (form !== undefined) return form + ending
  return language === "en" && /^\p{L}(?:\.\p{L})+$/u.test(own) ? own.toUpperCase() + ending : text
}

const roman = /^(?=.)m{0,3}(?:cm|cd|d?c{0,3})(?:xc|xl|l?x{0,3})(?:ix|iv|v?i{0,3})$/i

/** What has a number after it in English. */
const numbered = new Set(
  listOf(`
    chapter part volume vol act scene book section article phase appendix
    henry george edward louis charles william james philip pius paul john benedict gregory leo urban`),
)

/**
 * Roman numerals. `VI`, `XI` and `XX` are names, words or kisses too, and so is `MIX`: they need an
 * English word such as "chapter" before them.
 */
export const isNumeral = (text: string, before = "", language: Language = "other"): boolean => {
  if (!roman.test(text)) return false
  if (language === "en" && /^[ivxl]+$/i.test(text) && numbered.has(before.toLowerCase()))
    return true
  return /^(?=..)x{0,3}(?:ix|iv|v?i{0,3})$/i.test(text)
    ? !/^(?:vi|xi|x+)$/i.test(text)
    : text.length > 3 && text === text.toUpperCase()
}
