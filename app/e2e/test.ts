import { AxeBuilder } from "@axe-core/playwright"
import { test as base, expect, type APIRequestContext } from "@playwright/test"

type Fixtures = {
  /** Fails unless the page as it is now passes axe's WCAG 2.2 AA and best practice rules. */
  expectAccessible: () => Promise<void>
}

export const it = base.extend<Fixtures>({
  expectAccessible: async ({ page }, use) => {
    await use(async () => {
      const { violations } = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
        .analyze()
      const found = violations.map(({ id, help, nodes }) => ({
        id,
        help,
        targets: nodes.map(({ target }) => target.join(" ")),
      }))
      expect(found).toEqual([])
    })
  },
})

export const describe = it.describe
export const context = it.describe

const locations = (xml: string): string[] =>
  [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, url = ""]) => new URL(url).pathname)

/** The path of every page in the sitemap, so a new tool is checked without a test of its own. */
export const pagesIn = async (request: APIRequestContext): Promise<string[]> => {
  const read = async (path: string) => locations(await (await request.get(path)).text())
  const sitemaps = await read("/sitemap-index.xml")
  return (await Promise.all(sitemaps.map(read))).flat()
}

export { expect }
