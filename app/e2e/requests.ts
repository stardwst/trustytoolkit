import type { Browser, Page } from "@playwright/test"

import { openTool } from "./test.ts"

/**
 * What a tool's page asks the server for from the moment it is ready until `work` is done, in order.
 * Each call has a browser context of its own, so that nothing is in the cache from the one before.
 */
export const requestsDuring = async (
  browser: Browser,
  path: string,
  work: (page: Page) => Promise<void>,
): Promise<string[]> => {
  const context = await browser.newContext()
  const page = await context.newPage()
  await openTool(page, path)
  await page.waitForLoadState("networkidle")
  const asked: string[] = []
  // The context also sees what a worker asks for.
  context.on("request", (request) => {
    const { protocol, pathname, search } = new URL(request.url())
    if (protocol.startsWith("http")) asked.push(pathname + search)
  })
  await work(page)
  await page.waitForLoadState("networkidle")
  await context.close()
  return asked
}
