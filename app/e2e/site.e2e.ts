import { anyScreen, context, describe, expect, it, paths } from "./test.ts"

describe("the site", () => {
  it("lists its home page in the sitemap", anyScreen, () => {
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
        const data = await page.locator('script[type="application/ld+json"]').textContent()
        expect(JSON.parse(data ?? "")).toMatchObject({ "@context": "https://schema.org" })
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

    it("leads back to the tools", anyScreen, async ({ page }) => {
      await page.goto("/no-such-tool")
      await page.getByRole("link", { name: "See all tools" }).click()
      await expect(page).toHaveURL("/")
    })
  })
})

describe("the content security policy", () => {
  context("when something on a page sends data to another site", () => {
    it("stops it", anyScreen, async ({ page }) => {
      await page.goto("/")
      const blocked = await page.evaluate(async () => {
        const violation = new Promise<string>((resolve) => {
          document.addEventListener("securitypolicyviolation", (event) =>
            resolve(event.effectiveDirective),
          )
        })
        await fetch("https://example.com", { method: "POST", body: "a file" }).catch(() => {})
        return violation
      })
      expect(blocked).toBe("connect-src")
    })
  })

  context("when something adds a script to a page", () => {
    it("doesn't run it", anyScreen, async ({ page }) => {
      await page.goto("/")
      const ran = await page.evaluate(() => {
        const script = document.createElement("script")
        script.textContent = "document.title = 'changed'"
        document.head.append(script)
        return document.title === "changed"
      })
      expect(ran).toBe(false)
    })
  })

  context("when a file is a Web Worker's", anyScreen, () => {
    it("comes with the policy, as a worker doesn't have its page's", async ({ request }) => {
      const response = await request.get("/_astro/no-such-script.js")
      const policy = response.headers()["content-security-policy"]
      expect(policy).toContain("connect-src 'self' blob: data:;")
      expect(policy).toContain("script-src 'self' blob: 'wasm-unsafe-eval'")
    })
  })
})

describe("the picture for shared links", () => {
  it("is there, at the size the page says", anyScreen, async ({ page, request }) => {
    await page.goto("/")
    const url = await page.locator('meta[property="og:image"]').getAttribute("content")
    const response = await request.get(new URL(url ?? "").pathname)
    expect(response.headers()["content-type"]).toBe("image/png")
    // A PNG has its width and height at bytes 16 and 20.
    const image = await response.body()
    expect([image.readUInt32BE(16), image.readUInt32BE(20)]).toEqual([1200, 630])
  })
})

describe("a missing script", () => {
  it("isn't remembered for long, as it may be on its way", anyScreen, async ({ request }) => {
    const response = await request.get("/_astro/no-such-script.js")
    expect(response.status()).toBe(404)
    expect(response.headers()["cache-control"]).toBe("public, max-age=3600")
  })
})

describe("the Worker", () => {
  context("when a request is for the API", () => {
    it("answers it", anyScreen, async ({ request }) => {
      const response = await request.get("/api/health")
      expect(await response.json()).toEqual({ status: "ok" })
    })
  })

  context("when a request is for a missing file", () => {
    it("leaves it to Cloudflare, which is free", anyScreen, async ({ request }) => {
      // The Worker answers with JSON, so an HTML page isn't from it.
      const response = await request.get("/no-such-file.png")
      expect(response.status()).toBe(404)
      expect(response.headers()["content-type"]).toContain("text/html")
    })
  })
})
