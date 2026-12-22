import { context, describe, expect, it, paths } from "./test.ts"

describe("the site", () => {
  it("lists its home page in the sitemap", () => {
    expect(paths).toContain("/")
  })

  for (const path of paths) {
    context(`when a person opens ${path}`, () => {
      it("is accessible, indexable and free of errors", async ({ page, expectAccessible }) => {
        const errors: string[] = []
        page.on("pageerror", (error) => errors.push(error.message))
        page.on("console", (message) => {
          if (message.type() === "error") errors.push(message.text())
        })

        const response = await page.goto(path)
        expect(response?.status()).toBe(200)
        // The sitemap's address is the one that is served, not one that redirects to it.
        expect(new URL(page.url()).pathname).toBe(path)
        await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1)
        await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", /\S/)
        await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
          "href",
          new URL(path, "https://trustytoolkit.com").href,
        )
        await expectAccessible()
        expect(errors).toEqual([])
      })
    })
  }

  context("when a person uses the keyboard", () => {
    it("lets them skip to the content", async ({ page }) => {
      await page.goto("/")
      await page.keyboard.press("Tab")
      await expect(page.getByRole("link", { name: "Skip to content" })).toBeInViewport()
      await page.keyboard.press("Enter")
      await expect(page.getByRole("main")).toBeFocused()
    })
  })

  context("when the address is unknown", () => {
    it("shows a page that stays out of search results", async ({ page, expectAccessible }) => {
      const response = await page.goto("/no-such-tool")
      expect(response?.status()).toBe(404)
      await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex")
      await expectAccessible()
    })

    it("leads back to the tools", async ({ page }) => {
      await page.goto("/no-such-tool")
      await page.getByRole("link", { name: "See all tools" }).click()
      await expect(page).toHaveURL("/")
    })
  })
})

describe("a missing script", () => {
  it("isn't remembered for long, as it may be on its way", async ({ request }) => {
    const response = await request.get("/_astro/no-such-script.js")
    expect(response.status()).toBe(404)
    expect(response.headers()["cache-control"]).toBe("public, max-age=3600")
  })
})

describe("the Worker", () => {
  context("when a request is for the API", () => {
    it("answers it", async ({ request }) => {
      const response = await request.get("/api/health")
      expect(await response.json()).toEqual({ status: "ok" })
    })
  })

  context("when a request is for a missing file", () => {
    it("leaves it to Cloudflare, which is free", async ({ request }) => {
      // The Worker answers with JSON, so an HTML page isn't from it.
      const response = await request.get("/no-such-file.png")
      expect(response.status()).toBe(404)
      expect(response.headers()["content-type"]).toContain("text/html")
    })
  })
})
