import { useEffect, useReducer, useRef, type Reducer } from "react"

import { reasonOf } from "../image/failure.ts"
import { createClient, type Client } from "./client.ts"
import type { Made } from "./protocol.ts"
import { initial, reduce, waiting, type Action, type State } from "./state.ts"

/** Files that each become a new one, in a tool's own worker. */
export const useBatch = <Goal, Result extends Made>(start: () => Worker) => {
  const [state, dispatch] = useReducer<State<Result>, [Action<Result>]>(
    reduce as Reducer<State<Result>, Action<Result>>,
    initial,
  )
  const client = useRef<Client<Goal, Result>>(null)
  /** The latest call of `make`. One that a change has ended finds another here, or none. */
  const current = useRef<symbol>(null)

  const work = (): Client<Goal, Result> => {
    client.current ??= createClient<Goal, Result>(start)
    return client.current
  }

  useEffect(() => () => client.current?.stop(), [])

  const interrupt = () => {
    if (!state.working) return
    current.current = null
    work().stop()
  }

  const list = (files: File[]) => {
    interrupt()
    dispatch({ type: "listed", files })
    files
      .filter((file) => !state.files.includes(file))
      .forEach(async (file) => {
        const check = await work()
          .check(file)
          .catch(() => ({ problem: "unread" as const }))
        dispatch({ type: "checked", file, check })
      })
  }

  /** Has to be called when a setting changes. */
  const change = () => {
    interrupt()
    dispatch({ type: "changed" })
  }

  const make = async (goalOf: (file: File) => Goal) => {
    if (state.working) return
    const run = Symbol("run")
    current.current = run
    dispatch({ type: "started" })
    // One at a time, so that a picture too big for the device takes only itself down.
    for (const file of waiting(state)) {
      // oxlint-disable-next-line no-await-in-loop
      const result = await work()
        .make(file, goalOf(file))
        .catch((error: unknown) => ({ failed: reasonOf(error) }))
      if (current.current !== run) return
      dispatch({ type: "made", file, result })
    }
    dispatch({ type: "finished" })
  }

  return { state, list, change, make }
}
