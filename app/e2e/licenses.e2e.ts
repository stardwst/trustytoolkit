import { anyScreen, context, describe, expect, it, paths } from "./test.ts"

const repository = "https://github.com/stardwst/trustytoolkit"

describe("the page about licenses", () => {
  context("when a person looks for what the site is made with", () => {
    it("names it, with the license and the source", async ({ page, expectAccessible }) => {
      await page.goto("/licenses")
      const work = page.getByRole("group").filter({ hasText: "mupdf 1." }).first()
      await expect(work.getByText("Artifex Software, Inc.").first()).toBeHidden()
      await work.locator("summary").first().click()
      await expect(work.getByText("Artifex Software, Inc.").first()).toBeVisible()
      await expect(work.locator('a[href*="ArtifexSoftware/mupdf"]').first()).toBeVisible()

      const part = work.getByRole("group").filter({ hasText: "FreeType" }).first()
      await part.locator("summary").click()
      await expect(part.getByText("The FreeType Project LICENSE")).toBeVisible()
      await expectAccessible()
    })

    it("leads to the full text of a license", async ({ page }) => {
      await page.goto("/licenses")
      const work = page.getByRole("group").filter({ hasText: "libheif-js" }).first()
      await work.locator("summary").first().click()
      await work
        .getByRole("link", { name: /Lesser General Public/ })
        .first()
        .click()
      const heading = page.getByRole("heading", { name: /Lesser General Public/ })
      await expect(heading).toBeInViewport()
      await expect(page.getByText("GNU LESSER GENERAL PUBLIC LICENSE").first()).toBeVisible()
    })

    it("stays readable with everything open", async ({ page, expectAccessible }) => {
      await page.goto("/licenses")
      await page.locator("details").evaluateAll((all) => {
        for (const one of all) one.setAttribute("open", "")
      })
      const tooWide = () => document.documentElement.scrollWidth > window.innerWidth
      expect(await page.evaluate(tooWide)).toBe(false)
      await expectAccessible()
    })

    it("asks nobody else for anything", anyScreen, async ({ page, baseURL }) => {
      const asked: string[] = []
      page.on("request", (request) => asked.push(new URL(request.url()).origin))
      await page.goto("/licenses", { waitUntil: "networkidle" })
      expect([...new Set(asked)]).toEqual([new URL(baseURL ?? "").origin])
    })
  })

  for (const path of [...paths, "/no-such-page"]) {
    context(`when a person is at the end of ${path}`, () => {
      it("leads to the site's source and the licenses", anyScreen, async ({ page }) => {
        await page.goto(path)
        const footer = page.getByRole("contentinfo")
        const source = footer.getByRole("link", { name: "Source (AGPL-3.0)" })
        const address = (await source.getAttribute("href")) ?? ""
        const [start, commit] = address.split("/tree/")
        expect(start).toBe(repository)
        // A build with changes that aren't committed has no commit to lead to.
        if (commit !== undefined) {
          expect(commit).toMatch(/^[0-9a-f]{40}$/)
          await expect(source).toHaveAccessibleName(`Source (AGPL-3.0) ${commit.slice(0, 7)}`)
        }
        await expect(footer.getByRole("link", { name: "Licenses" })).toHaveAttribute(
          "href",
          "/licenses",
        )
      })
    })
  }
})
