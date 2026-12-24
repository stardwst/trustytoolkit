import type { Client } from "@trustytoolkit/utils/worker"
import { useEffect, useEffectEvent, useState } from "react"

import type { Guess, Jobs, Order } from "./jobs.ts"

/** How long the settings have to rest, in milliseconds, as somebody may be typing a number. */
const rest = 400

/** What the size depends on, apart from the pictures themselves. */
const keyOf = ({ files, size, fitting, background }: Order): string =>
  JSON.stringify([
    files.map(({ name, size: bytes, lastModified }) => [name, bytes, lastModified]),
    size,
    fitting,
    background,
  ])

type Known = { key: string; guess: Guess | undefined }

/**
 * Tries out how large the GIF gets, each time the pictures or their look change. While it is `paused`,
 * the worker has something better to do.
 */
export const useGuess = (
  order: Order | undefined,
  paused: boolean,
  work: () => Client<Jobs>,
): { guess: Guess | undefined; guessing: boolean } => {
  const [known, setKnown] = useState<Known>()
  const key = order && keyOf(order)

  const find = useEffectEvent(async (wanted: string, signal: AbortSignal) => {
    if (order === undefined || known?.key === wanted) return
    const { files, size, fitting, background } = order
    const answer = await work()
      .run("guess", { files, size, fitting, background }, undefined, signal)
      // It is only a guess. If something is wrong, making the GIF will say so.
      .catch(() => undefined)
    if (signal.aborted) return
    setKnown({ key: wanted, guess: answer && "plain" in answer ? answer : undefined })
  })

  useEffect(() => {
    if (key === undefined || paused) return
    const control = new AbortController()
    const timer = setTimeout(() => void find(key, control.signal), rest)
    return () => {
      control.abort()
      clearTimeout(timer)
    }
  }, [key, paused])

  const isKnown = known !== undefined && known.key === key
  return { guess: isKnown ? known.guess : undefined, guessing: key !== undefined && !isKnown }
}
