/**
 * Every language the site is published in. Adding one here makes TypeScript ask for the shell's
 * messages in it, and builds a page for each tool that has been translated.
 */
export const locales = ["en"] as const

export type Locale = (typeof locales)[number]

/** Served without a prefix: `/merge-pdf`, where another language would be `/pl/merge-pdf`. */
export const defaultLocale = "en" satisfies Locale

/** The default language is always there. Others may still be waiting for a translation. */
export type Translations<Messages> = Record<typeof defaultLocale, Messages> &
  Partial<Record<Locale, Messages>>

export const translated = (translations: Translations<unknown>): Locale[] =>
  locales.filter((locale) => translations[locale] !== undefined)

/** The path of a page in a language, with no trailing slash: `/`, `/merge-pdf`, `/pl/merge-pdf`. */
export const localePath = (locale: string, page = "", fallback: string = defaultLocale): string => {
  const parts = [locale === fallback ? "" : locale, page].filter(Boolean)
  return `/${parts.join("/")}`
}

/** Fills in a message's `{placeholders}`. One without a value stays, so that it gets noticed. */
export const format = (message: string, values: Record<string, string | number>): string =>
  message.replace(/\{(\w+)\}/g, (placeholder, name: string) => String(values[name] ?? placeholder))
