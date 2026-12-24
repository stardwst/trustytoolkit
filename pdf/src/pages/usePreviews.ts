import type { Unloaded } from "@trustytoolkit/utils/worker"
import { useCallback, useEffect, useState } from "react"

import { assets } from "../reader/assets.ts"
import { Missing } from "../reader/library.ts"
import { createPreviews, type Previews } from "./previews.ts"

export type Pictures = {
  previews?: Previews
  /**
   * Why pages aren't shown for now. `unloaded` if pdf.js didn't come, which goes for every PDF, so
   * people can try again. `loading` and `missing` if something for these pages isn't there. They come
   * by themselves, as a button would tell the server which PDFs need something.
   */
  problem?: "unloaded" | "loading" | "missing" | "unsupported"
  onUnloaded: (error: Unloaded) => void
  retry: () => void
}

const problemOf = (error: Unloaded) => {
  if (!(error instanceof Missing)) return "unloaded"
  return error.isUnsupported ? "unsupported" : "missing"
}

/** The pictures of a file's pages, and what to do if something for them doesn't load. */
export const usePreviews = () => {
  const [opened, setOpened] = useState<{ file: File; previews: Previews }>()
  const [isWaiting, setIsWaiting] = useState(false)
  const [error, setError] = useState<Unloaded>()

  useEffect(() => () => opened?.previews.close(), [opened])

  const open = (file: File) => {
    setError(undefined)
    setIsWaiting(false)
    // Closed previews don't say anything anymore.
    setOpened({ file, previews: createPreviews(file, setIsWaiting) })
  }

  /** Leaves the pictures of any other file alone. */
  const close = (file: File) => setOpened((last) => (last?.file === file ? undefined : last))

  const onUnloaded = useCallback((next: Unloaded) => setError((last) => last ?? next), [])

  // The pages draw themselves again.
  useEffect(() => {
    // What the browser can't do stays that way.
    let isCurrent = error instanceof Missing && !error.isUnsupported
    if (isCurrent) void assets.whole().then(() => isCurrent && setError(undefined))
    return () => {
      isCurrent = false
    }
  }, [error])

  const pictures: Pictures = {
    previews: opened?.previews,
    problem: error ? problemOf(error) : isWaiting ? "loading" : undefined,
    onUnloaded,
    retry: () => opened && open(opened.file),
  }
  return { open, close, pictures }
}
