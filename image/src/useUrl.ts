import { useEffect, useMemo } from "react"

/** An address for a file made on this page, for as long as it is shown. */
export const useUrl = (blob: Blob): string => {
  const url = useMemo(() => URL.createObjectURL(blob), [blob])
  useEffect(() => () => URL.revokeObjectURL(url), [url])
  return url
}
