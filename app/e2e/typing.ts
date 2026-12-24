import type { Locator, Page } from "@playwright/test"

import { expect, openTool } from "./test.ts"

/** Text that would be easy to find again, in scripts for which a page could load something. */
export const secrets = [
  "hunter2",
  "Їжак і ґава",
  "我的密码是秘密",
  "🔑 مرحبا",
  "https://example.com/?k=1",
]

/**
 * Pastes a text. Firefox gives no text to a paste event that a script makes, so this one brings its own.
 * With `fill`, the browser itself would take many seconds for a long one.
 */
export const paste = (area: Locator, text: string): Promise<void> =>
  area.evaluate((element, pasted) => {
    const event = new Event("paste", { bubbles: true, cancelable: true })
    const clipboardData = { getData: () => pasted }
    element.dispatchEvent(Object.assign(event, { clipboardData }))
  }, text)

/** What a page has asked for, and everything that it kept on the device. */
type Traces = { asked: string[]; sent: string; kept: string }

/** Opens a tool, does something with a text there, and says what that left behind. */
export const tracesOf = async (
  page: Page,
  path: string,
  use: (page: Page) => Promise<void>,
): Promise<Traces> => {
  const asked: string[] = []
  const sent: string[] = []
  page.on("request", (request) => {
    const url = request.url()
    if (url.startsWith("http")) asked.push(`${request.method()} ${new URL(url).pathname}`)
    sent.push(decodeURIComponent(url), request.postData() ?? "")
  })
  await openTool(page, path)
  await use(page)
  await page.waitForLoadState("networkidle")
  const kept = await page.evaluate(async () =>
    JSON.stringify([
      location.href,
      history.state,
      document.cookie,
      { ...localStorage },
      { ...sessionStorage },
      await indexedDB.databases(),
      await caches.keys(),
    ]),
  )
  expect(new URL(page.url()).pathname + new URL(page.url()).search).toBe(path)
  return { asked: asked.toSorted(), sent: sent.join("\n"), kept: decodeURIComponent(kept) }
}
