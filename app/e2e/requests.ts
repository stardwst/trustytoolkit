import { setTimeout as sleep } from "node:timers/promises"

import type { Browser, Page, Request } from "@playwright/test"

import { add, type Upload } from "./images.ts"
import { expect, openTool } from "./test.ts"

/**
 * What a tool's page asks the server for from the moment it is ready until `work` is done, in order.
 * Each call has a browser context of its own, so that nothing is in the cache from the one before.
 *
 * Codecs take their time here, as on a slow connection. A page that turns a file down at once could
 * cut them off, and the server would see that. Such a request is marked.
 */
export const requestsDuring = async (
  browser: Browser,
  path: string,
  work: (page: Page) => Promise<void>,
  /** How many to wait for, also if they take long. None that is missing is made up for. */
  least = 0,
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
  // At rest for half a second: a worker first loads itself, and then asks for more.
  for (let wait = 0, rest = 0; wait < 100 && rest < 5; wait += 1) {
    // oxlint-disable-next-line no-await-in-loop
    await sleep(100)
    const isDone = asked.length >= least && asked.every((request) => answered.has(request))
    rest = isDone ? rest + 1 : 0
  }
  await context.close()
  return asked.map((request) => {
    const { pathname, search } = new URL(request.url())
    return `${pathname}${search}${answered.has(request) ? "" : " was cut off"}`
  })
}

/** Adds a file that the tool turns down, and waits until the page says so. */
export const refuse =
  (file: Upload) =>
  async (page: Page): Promise<void> => {
    await add(page, file)
    await expect(page.locator("output > span.text-danger")).toHaveCount(1)
  }

/**
 * Files that a tool turns down at first sight. `name` has the tool's own ending, and `other` is a
 * picture of another kind.
 */
export const strangers = (name: string, other: Buffer): Upload[] => [
  { name, mimeType: "", buffer: Buffer.alloc(0) },
  { name, mimeType: "", buffer: other },
  { name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("notes") },
]

/**
 * What the server is asked for in each case, with two pages open at a time. The first two are files
 * that work, whose results come after all requests. The page says no to others before that, so for
 * them it waits until there are as many.
 */
export const requestsInEach = async (
  browser: Browser,
  path: string,
  cases: ((page: Page) => Promise<void>)[],
): Promise<string[][]> => {
  const found: string[][] = []
  for (let at = 0; at < cases.length; at += 2) {
    const least = found[0]?.length
    const pair = cases.slice(at, at + 2).map((work) => requestsDuring(browser, path, work, least))
    // oxlint-disable-next-line no-await-in-loop
    found.push(...(await Promise.all(pair)))
  }
  return found
}
