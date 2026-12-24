import { useCallback, useEffect, useState } from "react"

import { createPreviews, type Previews } from "./previews.ts"

export type Pictures = {
  previews?: Previews
  /** Something for a page didn't load. */
  isUnloaded: boolean
  onUnloaded: () => void
  retry: () => void
}

/** The pictures of a file's pages, and what to do if something for them doesn't load. */
export const usePreviews = () => {
  const [opened, setOpened] = useState<{ file: File; previews: Previews }>()
  const [isUnloaded, setUnloaded] = useState(false)

  useEffect(() => () => opened?.previews.close(), [opened])

  const open = (file: File) => {
    setUnloaded(false)
    setOpened({ file, previews: createPreviews(file) })
  }

  /** Leaves the pictures of any other file alone. */
  const close = (file: File) => setOpened((last) => (last?.file === file ? undefined : last))

  const onUnloaded = useCallback(() => setUnloaded(true), [])

  /** pdf.js keeps what it made of a page, right or wrong, so the file is opened anew. */
  const retry = () => opened && open(opened.file)

  const pictures: Pictures = { previews: opened?.previews, isUnloaded, onUnloaded, retry }
  return { open, close, pictures }
}
