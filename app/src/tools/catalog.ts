import {
  defaultLocale,
  localePath,
  locales,
  translated,
  type Locale,
} from "@trustytoolkit/utils/i18n"
import type { Tool, ToolMessages } from "@trustytoolkit/utils/tool"

/** Addresses the shell keeps for itself. */
const reserved = new Set<string>(["404", "api", "index", "licenses", ...locales])

const folderOf = (path: string): string | undefined => /\/tools\/([^/]+)\//.exec(path)?.[1]

export type Entry<View> = { tool: Tool; View: View; Illustration?: View }

/**
 * Joins each tool's `src/tool.ts` with its `src/Tool.astro`, both keyed by path as
 * `import.meta.glob` returns them. A tool that is put together wrongly fails the build.
 */
export const createCatalog = <View>(
  tools: Record<string, Tool>,
  views: Record<string, View>,
  illustrations: Record<string, View> = {},
): Entry<View>[] => {
  const defined = new Set(Object.keys(tools).map(folderOf))
  const orphan = [...Object.keys(views), ...Object.keys(illustrations)]
    .map(folderOf)
    .find((folder) => !defined.has(folder))
  if (orphan !== undefined) throw new Error(`tools/${orphan} has no src/tool.ts.`)

  const byFolder = (items: Record<string, View>) =>
    new Map(Object.entries(items).map(([path, view]) => [folderOf(path), view]))
  const components = byFolder(views)
  const artwork = byFolder(illustrations)

  return Object.entries(tools)
    .map(([path, tool]) => {
      const folder = folderOf(path)
      if (tool.slug !== folder) {
        throw new Error(`tools/${folder} calls itself "${tool.slug}". The two have to match.`)
      }
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(tool.slug) || reserved.has(tool.slug)) {
        throw new Error(`"${tool.slug}" can't be a tool's address.`)
      }
      const View = components.get(folder)
      if (View === undefined) throw new Error(`tools/${folder} has no src/Tool.astro.`)
      return { tool, View, Illustration: artwork.get(folder) }
    })
    .toSorted((a, b) => a.tool.slug.localeCompare(b.tool.slug))
}

/** A tool's pages: one for each language it is translated into. */
export const pagesOf = <View>(catalog: Entry<View>[]) =>
  catalog.flatMap(({ tool, View, Illustration }) =>
    translated(tool.messages).map((locale) => ({
      params: { locale: locale === defaultLocale ? undefined : locale, tool: tool.slug },
      props: { locale, tool, View, Illustration },
    })),
  )

export type Card = Pick<ToolMessages, "title" | "description"> & { href: string }

/** The tools a language's home page lists. */
export const cardsOf = (catalog: Entry<unknown>[], locale: Locale): Card[] =>
  catalog.flatMap(({ tool }) => {
    const text = tool.messages[locale]
    if (text === undefined) return []
    const { title, description } = text
    return [{ title, description, href: localePath(locale, tool.slug) }]
  })
