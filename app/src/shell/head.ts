import { defaultLocale, localePath, type Locale } from "@trustytoolkit/utils/i18n"

import { site } from "../site.ts"

const absolute = (path: string): string => new URL(path, site.url).href

/** A language as Open Graph writes it, with its main region: "en" is "en_US". */
export const openGraphLocale = (locale: Locale): string => {
  const { language, region } = new Intl.Locale(locale).maximize()
  return `${language}_${region}`
}

export type Alternate = { hreflang: string; href: string }

/** The address search engines should list a page under. */
export const canonicalOf = (locale: Locale, page?: string): string =>
  absolute(localePath(locale, page))

/** Links between a page's languages, for search engines. One language needs none. */
export const alternatesOf = (locales: readonly Locale[], page?: string): Alternate[] =>
  locales.length < 2
    ? []
    : [
        ...locales.map((locale) => ({ hreflang: locale, href: canonicalOf(locale, page) })),
        { hreflang: "x-default", href: canonicalOf(defaultLocale, page) },
      ]
