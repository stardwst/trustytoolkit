import { breathe } from "@trustytoolkit/utils/worker"

/** Long work that can be left for a moment wherever it yields. */
export type Work<Result> = Generator<undefined, Result, undefined>

/** Does it all at once. */
export const finish = <Result>(work: Work<Result>): Result => {
  let step = work.next()
  while (step.done !== true) step = work.next()
  return step.value
}

/** How long the worker goes on before it looks at its messages, in milliseconds. */
const turn = 50

/** Does it in turns, and ends when nobody needs it any more. */
export const pace = async <Result>(work: Work<Result>, signal?: AbortSignal): Promise<Result> => {
  let last = performance.now()
  let step = work.next()
  while (step.done !== true) {
    if (performance.now() - last > turn) {
      // oxlint-disable-next-line no-await-in-loop -- The parts follow each other.
      await breathe()
      signal?.throwIfAborted()
      last = performance.now()
    }
    step = work.next()
  }
  return step.value
}
