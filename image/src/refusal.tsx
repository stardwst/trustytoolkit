import { LinkedText } from "@trustytoolkit/design-system/linked-text"
import { format, localePath } from "@trustytoolkit/utils/i18n"
import type { ReactNode } from "react"

import { wrongEnding, type Known, type Neighbors, type Pointer } from "./neighbors.ts"

type PointedProps = {
  pointer: Pointer
  newTab: string
  locale: string
  values: Record<string, string>
}

/** A sentence with links to other tools. */
export const Pointed = ({ pointer, newTab, locale, values }: PointedProps) => (
  <LinkedText
    message={pointer.text}
    values={values}
    href={[pointer.tool ?? []].flat().map((tool) => localePath(locale, tool))}
    newTab={newTab}
  />
)

type Refused = {
  /** Its name. */
  file: string
  /** What it is instead, if that is known. */
  known: Known | undefined
}

/** Says what a file of the wrong kind is and which tool takes it, or else `otherwise`. */
export const refusal = (
  { file, known }: Refused,
  neighbors: Neighbors,
  otherwise: string,
  locale: string,
): ReactNode => {
  const pointer = known && neighbors[known]
  if (known === undefined || pointer === undefined) return format(otherwise, { file })
  const ending = wrongEnding(file, known)
  return (
    <>
      <Pointed pointer={pointer} newTab={neighbors.newTab} locale={locale} values={{ file }} />
      {ending && ` ${format(neighbors.misnamed, ending)}`}
    </>
  )
}
