import type { Page } from "@playwright/test"

/**
 * Resolves once the page shows what the last move of a pointer did. React draws that in a task of its
 * own, so on a busy machine a test that reads the page at once can still find it as it was before.
 */
export const settled = (page: Page): Promise<void> =>
  page.evaluate(async () => {
    await new Promise((resolve) => requestAnimationFrame(resolve))
    const { port1, port2 } = new MessageChannel()
    await new Promise((resolve) => {
      port1.addEventListener("message", resolve)
      port1.start()
      port2.postMessage(undefined)
    })
  })
