import { LinkedText } from "@trustytoolkit/design-system/linked-text"
import { format, localePath } from "@trustytoolkit/utils/i18n"
import type { ReactNode } from "react"

import type { Known, Neighbors } from "./neighbors.ts"

type Refused = {
  /** Its name. */
  file: string
  /** What it is instead, if that is known. */
  known: Known | undefined
}

/** Says what a file of the wrong kind is and which tool takes it, or else `otherwise`. */
export const refusal = (
  { file, known }: Refused,
  neighbors: Neighbors | undefined,
  otherwise: string,
  locale: string,
): ReactNode => {
  const neighbor = known && neighbors?.[known]
  if (neighbors === undefined || neighbor === undefined) return format(otherwise, { file })
  return (
    <LinkedText
      message={neighbor.text}
      values={{ file }}
      href={localePath(locale, neighbor.tool)}
      newTab={neighbors.newTab}
    />
  )
}
