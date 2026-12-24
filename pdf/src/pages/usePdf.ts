import { connect, Unloaded, type Client } from "@trustytoolkit/utils/worker"
import { useEffect, useReducer, useRef } from "react"

import type { Check } from "../document/document.ts"
import { initial, reduce, type Made, type Outcome, type Session } from "./session.ts"
import { usePreviews, type Pictures } from "./usePreviews.ts"

/** Every tool's worker can look at a file before anything is done to it. */
type Checking = { check: (file: File) => Promise<Check> }

type Make<Jobs> = (
  run: Client<Jobs>["run"],
  report: (share: number) => void,
) => Promise<Omit<Made, "url"> & { blob: Blob }>

export type Pdf<Jobs> = Session & {
  pictures: Pictures
  pick: (file: File | undefined) => void
  /** Checks the file again, once its check couldn't start. */
  retry: () => void
  /** Ends the work and takes its result away, as the person wants something else now. */
  change: () => void
  make: (make: Make<Jobs>) => Promise<void>
}

/** The one PDF that a tool works on, from picking it to downloading what became of it. */
export const usePdf = <Jobs extends Checking>(start: () => Worker): Pdf<Jobs> => {
  const [session, dispatch] = useReducer(reduce, initial)
  const { outcome } = session
  const client = useRef<Client<Jobs>>(null)
  const { open, close, pictures } = usePreviews()

  const work = (): Client<Jobs> => {
    client.current ??= connect<Jobs>(start)
    return client.current
  }

  useEffect(() => () => client.current?.stop(), [])

  const url = outcome.step === "done" ? outcome.made.url : undefined
  useEffect(() => () => void (url && URL.revokeObjectURL(url)), [url])

  const look = async (file: File) => {
    const checking = work() as unknown as Client<Checking>
    // Before the check says anything, so that the server is asked for the same whatever it says. Not
    // without a connection, as some browsers never load a script again that didn't come.
    checking.loaded().then(
      () => open(file),
      () => {},
    )
    try {
      const check = await checking.run("check", file)
      if ("problem" in check) close(file)
      dispatch({ type: "checked", file, check })
    } catch (error) {
      close(file)
      if (error instanceof Unloaded) dispatch({ type: "stalled", file })
      else dispatch({ type: "checked", file, check: { problem: "unread" } })
    }
  }

  const pick = async (file: File | undefined) => {
    client.current?.stop()
    if (session.file !== undefined) close(session.file)
    dispatch({ type: "picked", file })
    if (file !== undefined) await look(file)
  }

  const retry = async () => {
    if (session.file === undefined) return
    dispatch({ type: "retried" })
    await look(session.file)
  }

  const change = () => {
    if (outcome.step === "working") work().stop()
    dispatch({ type: "changed" })
  }

  const make = async (job: Make<Jobs>) => {
    if (outcome.step === "working") return
    dispatch({ type: "started" })
    const result = await job(work().run, (share) =>
      dispatch({ type: "went", outcome: { step: "working", share } }),
    )
      .then(({ blob, ...made }): Outcome => {
        return { step: "done", made: { ...made, url: URL.createObjectURL(blob) } }
      })
      .catch((error: unknown): Outcome => ({ step: "failed", unloaded: error instanceof Unloaded }))
    dispatch({ type: "went", outcome: result })
  }

  return { ...session, pictures, pick, retry, change, make }
}
