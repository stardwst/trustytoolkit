import { Button } from "@trustytoolkit/design-system/button"
import { useEffect, useMemo } from "react"

import type { Entry } from "./protocol.ts"

/** Saves a file that was only just made, as a link for it would. */
export const save = (blob: Blob, name: string) => {
  const url = URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = url
  link.download = name
  link.click()
  // The browser reads the file after the click, and doesn't say when it is done.
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

type Props = {
  entry: Entry
  label: string
  /** The page's main action, instead of one in a row of the list. */
  main?: boolean
}

export const DownloadLink = ({ entry: { name, blob }, label, main = false }: Props) => {
  const url = useMemo(() => URL.createObjectURL(blob), [blob])
  useEffect(() => () => URL.revokeObjectURL(url), [url])

  const link = (
    <a href={url} download={name}>
      {label}
    </a>
  )
  if (main) return <Button asChild>{link}</Button>
  return (
    <a
      href={url}
      download={name}
      className="inline-flex min-h-6 w-fit items-center text-sm font-medium text-accent underline hover:no-underline"
    >
      {label}
    </a>
  )
}
