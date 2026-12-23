import { defaultLocale, localePath, type Locale } from "@trustytoolkit/utils/i18n"

import { site } from "../site.ts"

const absolute = (path: string): string => new URL(path, site.url).href

/** A language as Open Graph writes it, with its main region: "en" is "en_US". */
export const openGraphLocale = (locale: Locale): string => {
  const { language, region } = new Intl.Locale(locale).maximize()
  return `${language}_${region}`
}

/** The picture shown where a page is shared. */
export const shareImage = { ...site.image, url: absolute(site.image.path) }

type Page = {
  locale: Locale
  title: string
  description: string
  page?: string
  /** Whether the page is something to read, and not a tool. */
  article?: boolean
}

/** What a page is, as schema.org data for search engines: the site, one of its tools or a text. */
export const structuredDataOf = ({ locale, title, description, page, article }: Page) => {
  const shared = {
    "@context": "https://schema.org",
    url: canonicalOf(locale, page),
    description,
    inLanguage: locale,
  }
  if (page === undefined) return { ...shared, "@type": "WebSite", name: site.name }
  if (article) return { ...shared, "@type": "WebPage", name: title }
  return {
    ...shared,
    "@type": "WebApplication",
    name: title,
    applicationCategory: "UtilitiesApplication",
    operatingSystem: "Any",
    offers: { "@type": "Offer", price: 0, priceCurrency: "USD" },
  }
}

/** JSON that can't end the script element it is written into. */
export const scriptJson = (data: unknown): string => JSON.stringify(data).replaceAll("<", "\\u003c")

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
