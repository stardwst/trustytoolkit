import { setTimeout as sleep } from "node:timers/promises"

import type { Browser, Page, Request } from "@playwright/test"

import { openTool } from "./test.ts"

/**
 * What a tool's page asks the server for from the moment it is ready until `work` is done, in order.
 * Each call has a browser context of its own, so that nothing is in the cache from the one before.
 *
 * Codecs take their time here, as on a slow connection. A page that turns a file down before they
 * have come could cut them off, and the server would see that. Such a request is marked.
 */
export const requestsDuring = async (
  browser: Browser,
  path: string,
  work: (page: Page) => Promise<void>,
): Promise<string[]> => {
  const context = await browser.newContext()
  const page = await context.newPage()
  await context.route("**/*.wasm", async (route) => {
    await sleep(600)
    // The page may have given up on it.
    await route.continue().catch(() => {})
  })
  await openTool(page, path)
  await page.waitForLoadState("networkidle")
  const asked: Request[] = []
  const answered = new Set<Request>()
  // The context also sees what a worker asks for.
  context.on("request", (request) => {
    if (request.url().startsWith("http")) asked.push(request)
  })
  context.on("requestfinished", (request) => answered.add(request))
  await work(page)
  await page.waitForLoadState("networkidle")
  for (let wait = 0; wait < 30 && asked.some((request) => !answered.has(request)); wait += 1) {
    // oxlint-disable-next-line no-await-in-loop
    await sleep(100)
  }
  await context.close()
  return asked.map((request) => {
    const { pathname, search } = new URL(request.url())
    return `${pathname}${search}${answered.has(request) ? "" : " was cut off"}`
  })
}
