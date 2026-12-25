import { useLatest } from "@trustytoolkit/design-system/latest"
import { useLasting } from "@trustytoolkit/design-system/timing"
import { connect } from "@trustytoolkit/utils/worker"
import { useEffect, useMemo } from "react"

import type { Input, Result, Side } from "./comparison.ts"
import type { Drawn } from "./draw.ts"
import type { Jobs } from "./protocol.ts"
import type { Rows } from "./rows.ts"

const start = () => new Worker(new URL("./worker.ts", import.meta.url), { type: "module" })

/** Everything but a short typed text. It can take a while. */
const isBulk = (side: Side): boolean => "file" in side || side.text.length > 100_000

const contentOf = (side: Side): string | File => ("file" in side ? side.file : side.text)

/** Whether a result is about other files than those on the page now. While people type, it still helps. */
const isForeign = (made: Input, now: Input): boolean =>
  [made.first, made.second, now.first, now.second].some(isBulk) &&
  (contentOf(made.first) !== contentOf(now.first) ||
    contentOf(made.second) !== contentOf(now.second))

type Made = { input: Input; result: Result }

/** The worker, with a way to stop what it is at. */
const startJobs = () => {
  const client = connect<Jobs>(start)
  let running: AbortController | undefined
  return {
    /** Gives nothing if it was skipped. */
    compare: async (input: Input): Promise<Made | undefined> => {
      const control = new AbortController()
      running = control
      try {
        return { input, result: await client.run("compare", input, undefined, control.signal) }
      } catch (error) {
        if (control.signal.aborted) return undefined
        throw error
      }
    },
    skip: () => running?.abort(),
    draw: (id: number, rows: Rows, signal: AbortSignal): Promise<Drawn[] | undefined> =>
      client.run("draw", { id, rows }, undefined, signal).catch(() => undefined),
    end: client.stop,
  }
}

const nothing: Result = { type: "nothing" }

/** Compares off the main thread. While people type, the last result stays until there is a new one. */
export const useComparison = (input: Input) => {
  const jobs = useMemo(() => startJobs(), [])
  useEffect(() => jobs.end, [jobs])
  const { output, working, failed, retry } = useLatest(jobs.compare, input)

  // Nobody waits for large files that were taken away. Typed text is quick, and would never get a
  // result if each letter stopped the work.
  useEffect(
    () => () => {
      if (isBulk(input.first) || isBulk(input.second)) jobs.skip()
    },
    [jobs, input],
  )

  // Nobody waits for what becomes of two empty texts.
  const isEmpty = [input.first, input.second].every((side) => contentOf(side) === "")
  const slow = useLasting(working && !isEmpty)
  const isHidden =
    isEmpty || output === undefined || (working && (slow || isForeign(output.input, input)))
  return {
    result: isHidden ? nothing : output.result,
    working,
    slow,
    failed,
    retry,
    draw: jobs.draw,
  }
}
