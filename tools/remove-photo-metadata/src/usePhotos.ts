import { connect, Unloaded, type Client } from "@trustytoolkit/utils/worker"
import { useEffect, useReducer, useRef } from "react"

import { initial, reduce, unseen, waiting } from "./state.ts"
import type { Jobs } from "./worker.ts"

const start = () => new Worker(new URL("./worker.ts", import.meta.url), { type: "module" })

/** The photos on the list, what is found in them, and what they become. */
export const usePhotos = () => {
  const [state, dispatch] = useReducer(reduce, initial)
  const client = useRef<Client<Jobs>>(null)
  /** The latest call of `clean`. One that a change of the list has ended finds another here. */
  const current = useRef<symbol>(null)

  /** Counts how often the worker was ended. What it was asked before that has no answer. */
  const ended = useRef(0)

  const work = (): Client<Jobs> => {
    client.current ??= connect<Jobs>(start)
    return client.current
  }

  useEffect(() => () => client.current?.stop(), [])

  const look = async (file: File) => {
    const before = ended.current
    try {
      dispatch({ type: "looked", file, report: await work().run("look", file) })
    } catch (error) {
      if (ended.current !== before) return
      if (error instanceof Unloaded) dispatch({ type: "stalled" })
      else dispatch({ type: "looked", file, report: { problem: "device" } })
    }
  }

  const list = (files: File[]) => {
    current.current = null
    const added = files.filter((file) => !state.files.includes(file))
    const open = unseen(state).filter((file) => files.includes(file))
    // The worker does one thing after another, so a photo that takes long would hold up the others
    // even after it is gone from the list.
    const isStuck = state.working || unseen(state).length > open.length
    if (isStuck) {
      ended.current += 1
      client.current?.stop()
    }
    dispatch({ type: "listed", files })
    ;[...(isStuck || state.stalled ? open : []), ...added].forEach(look)
  }

  const retry = () => {
    dispatch({ type: "retried" })
    unseen(state).forEach(look)
  }

  const clean = async () => {
    const run = Symbol("run")
    current.current = run
    dispatch({ type: "started" })
    for (const file of waiting(state)) {
      // One at a time, so that only one photo takes up memory.
      // oxlint-disable-next-line no-await-in-loop
      const result = await work()
        .run("clean", file)
        .catch((error: unknown) => ({
          problem: error instanceof Unloaded ? ("lost" as const) : ("device" as const),
        }))
      if (current.current !== run) return
      dispatch({ type: "cleaned", file, result })
    }
    dispatch({ type: "finished" })
  }

  return { state, list, retry, clean }
}
