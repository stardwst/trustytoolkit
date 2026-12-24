import { readFileSync } from "node:fs"

import { AxeBuilder } from "@axe-core/playwright"
import {
  test as base,
  expect,
  type Page,
  type PlaywrightTestArgs,
  type PlaywrightTestOptions,
  type PlaywrightWorkerOptions,
} from "@playwright/test"

type Projects = Pick<
  PlaywrightTestArgs & PlaywrightTestOptions & PlaywrightWorkerOptions,
  "isMobile" | "browserName"
>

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

/** Opens a tool and waits until React runs it. What is done to its page before that is lost. */
export const openTool = async (page: Page, path: string): Promise<void> => {
  await page.goto(path)
  await page.locator("astro-island:not([ssr])").first().waitFor({ state: "attached" })
}

/**
 * For `it.skip`: tests that a phone's screen makes no difference to, such as what is in a saved file.
 * WebKit is the slowest to test, and its two projects run the same browser.
 */
export const onceInWebKit = ({ browserName, isMobile }: Projects): boolean =>
  browserName === "webkit" && isMobile

const locations = (sitemap: string): string[] => {
  const xml = readFileSync(new URL(`../dist${sitemap}`, import.meta.url), "utf8")
  return [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, url = ""]) => new URL(url).pathname)
}

/** The path of every page in the built sitemap, so a new tool is checked without its own test. */
export const paths: string[] = locations("/sitemap-index.xml").flatMap(locations)

export { expect }
