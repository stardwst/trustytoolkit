import { expect, pagesIn, test } from "./test.ts"

test("every page is accessible, indexable and free of errors", async ({
  page,
  request,
  expectAccessible,
}) => {
  const errors: string[] = []
  page.on("pageerror", (error) => errors.push(error.message))
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text())
  })

  const paths = await pagesIn(request)
  expect(paths).toContain("/")

  for (const path of paths) {
    await test.step(path, async () => {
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
    })
  }
  expect(errors).toEqual([])
})

test("the keyboard can skip to the content", async ({ page }) => {
  await page.goto("/")
  await page.keyboard.press("Tab")
  const skip = page.getByRole("link", { name: "Skip to content" })
  await expect(skip).toBeInViewport()
  await page.keyboard.press("Enter")
  await expect(page.getByRole("main")).toBeFocused()
})

test("an unknown address shows a page that stays out of search results", async ({
  page,
  expectAccessible,
}) => {
  const response = await page.goto("/no-such-tool")
  expect(response?.status()).toBe(404)
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex")
  await expectAccessible()
  await page.getByRole("link", { name: "See all tools" }).click()
  await expect(page).toHaveURL("/")
})

test("only the API runs the Worker", async ({ request }) => {
  const health = await request.get("/api/health")
  expect(await health.json()).toEqual({ status: "ok" })

  // The Worker answers with JSON, so an HTML 404 is one that Cloudflare served for free.
  const missing = await request.get("/no-such-file.png")
  expect(missing.status()).toBe(404)
  expect(missing.headers()["content-type"]).toContain("text/html")
})
