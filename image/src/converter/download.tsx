import { Button } from "@trustytoolkit/design-system/button"

import { useUrl } from "../useUrl.ts"
import type { Entry } from "./protocol.ts"

type Props = {
  entry: Entry
  label: string
  /** The page's main action, instead of one in a row of the list. */
  main?: boolean
}

export const DownloadLink = ({ entry: { name, blob }, label, main = false }: Props) => {
  const url = useUrl(blob)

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
