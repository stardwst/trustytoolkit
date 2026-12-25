import type { Page } from "@playwright/test"

declare global {
  // Only an interface adds to the one that there is.
  // oxlint-disable-next-line typescript/consistent-type-definitions
  interface Window {
    /** What the page's workers answered while it was kept back. */
    answers: { isHeld: boolean; held: (() => void)[] }
  }
}

/** Lets a test keep back what a page's workers answer, as if they took long. Call it before `goto`. */
export const holdAnswers = async (page: Page, isHeld = true) => {
  await page.addInitScript((atFirst) => {
    window.answers = { isHeld: atFirst, held: [] }
    const listen = Worker.prototype.addEventListener
    Worker.prototype.addEventListener = function (
      type: string,
      listener: EventListenerOrEventListenerObject,
      options?: boolean | AddEventListenerOptions,
    ) {
      const later = (event: Event) => {
        const answer = () => typeof listener === "function" && listener.call(this, event)
        if (window.answers.isHeld) window.answers.held.push(answer)
        else answer()
      }
      listen.call(this, type, type === "message" ? later : listener, options)
    }
  }, isHeld)
  return {
    hold: () => page.evaluate(() => void (window.answers.isHeld = true)),
    count: () => page.evaluate(() => window.answers.held.length),
    release: () =>
      page.evaluate(() => {
        window.answers.isHeld = false
        for (const answer of window.answers.held.splice(0)) answer()
      }),
  }
}
