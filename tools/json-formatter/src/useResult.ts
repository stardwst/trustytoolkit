import { useLasting } from "@trustytoolkit/design-system/timing"
import { latest } from "@trustytoolkit/utils/latest"
import { connect } from "@trustytoolkit/utils/worker"
import { useEffect, useMemo, useState } from "react"

import type { Input, Result } from "./convert.ts"
import type { Jobs } from "./protocol.ts"

const start = () => new Worker(new URL("./worker.ts", import.meta.url), { type: "module" })

export type Task = {
  input: Input
  /** Given as a whole, as a file is, and not typed. It can be large. */
  bulk: boolean
}

type State = { task?: Task; result: Result; failed: boolean }

const nothing: Result = { type: "nothing" }

/** Whether a result says nothing about what is on the page now. While people type, it still does. */
const isForeign = (made: Task | undefined, task: Task): boolean =>
  (task.bulk || made?.bulk === true) && made?.input.source !== task.input.source

/** The worker, with a way to stop what it is at. */
const startJobs = () => {
  const client = connect<Jobs>(start)
  let running: AbortController | undefined
  return {
    /** Gives nothing if it was skipped. */
    convert: async (task: Task) => {
      const control = new AbortController()
      running = control
      try {
        return { task, result: await client.run("convert", task.input, undefined, control.signal) }
      } catch (error) {
        if (control.signal.aborted) return undefined
        throw error
      }
    },
    skip: () => running?.abort(),
    end: client.stop,
  }
}

/** Works off the main thread. While people type, the last result stays until there is a new one. */
export const useResult = (task: Task) => {
  const [state, setState] = useState<State>({ result: nothing, failed: false })

  const jobs = useMemo(() => startJobs(), [])
  const convert = useMemo(
    () =>
      latest(jobs.convert, {
        done: (made) => made && setState({ ...made, failed: false }),
        failed: () => setState({ result: nothing, failed: true }),
      }),
    [jobs],
  )

  // Also the empty text at the start. So the worker loads with the page, whatever comes and when.
  useEffect(() => {
    convert(task)
    return () => {
      // Nobody waits for a large file that was taken away. Typed text is quick, and would never get a
      // result if each letter stopped the work.
      if (task.bulk) jobs.skip()
    }
  }, [jobs, convert, task])
  useEffect(() => jobs.end, [jobs])

  const working = state.task !== task && !state.failed
  // Nobody waits for what becomes of the empty text.
  const isEmpty = task.input.source === ""
  const slow = useLasting(working && !isEmpty)
  const hidden = isEmpty || (working && (slow || isForeign(state.task, task)))

  return {
    result: hidden ? nothing : state.result,
    working,
    slow,
    failed: state.failed,
    retry: () => convert(task),
  }
}
