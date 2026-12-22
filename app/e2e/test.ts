import { readFileSync } from "node:fs"

import { AxeBuilder } from "@axe-core/playwright"
import { test as base, expect } from "@playwright/test"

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

const locations = (sitemap: string): string[] => {
  const xml = readFileSync(new URL(`../dist${sitemap}`, import.meta.url), "utf8")
  return [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, url = ""]) => new URL(url).pathname)
}

/** The path of every page in the built sitemap, so a new tool is checked without its own test. */
export const paths: string[] = locations("/sitemap-index.xml").flatMap(locations)

export { expect }
