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

  const work = (): Client<Jobs> => {
    client.current ??= connect<Jobs>(start)
    return client.current
  }

  useEffect(() => () => client.current?.stop(), [])

  const look = async (file: File) => {
    try {
      dispatch({ type: "looked", file, report: await work().run("look", file) })
    } catch (error) {
      if (error instanceof Unloaded) dispatch({ type: "stalled" })
      else dispatch({ type: "looked", file, report: { problem: "device" } })
    }
  }

  const list = (files: File[]) => {
    current.current = null
    const added = files.filter((file) => !state.files.includes(file))
    const stalled = state.stalled ? unseen(state).filter((file) => files.includes(file)) : []
    dispatch({ type: "listed", files })
    ;[...stalled, ...added].forEach(look)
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
