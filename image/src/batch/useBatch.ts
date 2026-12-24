import { useEffect, useReducer, useRef, type Reducer } from "react"

import { MakeError, reasonOf } from "../failure.ts"
import { kindsOf, type Known } from "../neighbors.ts"
import { createClient, type Client } from "./client.ts"
import type { Made } from "./protocol.ts"
import { initial, reduce, unchecked, waiting, type Action, type State } from "./state.ts"

type Tool = {
  /** The kinds of file that it takes, whatever they are called. */
  takes: readonly Known[]
  /** Starts the tool's own worker. */
  start: () => Worker
}

/** Files that each become a new one. */
export const useBatch = <Goal, Result extends Made>({ takes, start }: Tool) => {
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

  const look = async (file: File, found: Known | "unread" | undefined) => {
    if (found === "unread") {
      dispatch({ type: "checked", file, check: { problem: "unread" } })
      return
    }
    if (!takes.some((kind) => kind === found)) {
      dispatch({ type: "checked", file, check: { problem: "format", found } })
      return
    }
    try {
      dispatch({ type: "checked", file, check: await work().check(file) })
    } catch (error) {
      // Nothing can be said about the file if the tool's own code didn't come.
      if (error instanceof MakeError && error.reason === "load") dispatch({ type: "stalled", file })
      else dispatch({ type: "checked", file, check: { problem: "unread" } })
    }
  }

  const lookAt = async (files: File[]) => {
    if (files.length === 0) return
    work().open()
    const kinds = await kindsOf(files)
    files.forEach((file, index) => void look(file, kinds[index]))
  }

  const list = (files: File[]) => {
    interrupt()
    // New files get another try, and so do those that are still waiting for one.
    const added = files.filter((file) => !state.files.includes(file))
    const stalled = state.stalled && added.length > 0 ? unchecked(state) : []
    dispatch({ type: "listed", files })
    void lookAt([...stalled.filter((file) => files.includes(file)), ...added])
  }

  const retry = () => {
    dispatch({ type: "retried" })
    void lookAt(unchecked(state))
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

  return { state, list, retry, change, make }
}
