import { cn } from "@trustytoolkit/utils/cn"
import { format } from "@trustytoolkit/utils/i18n"
import type { ReactNode } from "react"

import { codeOf, lookalikes } from "./characters.ts"
import type { Result } from "./convert.ts"
import type { Place } from "./place.ts"
import type { Messages } from "./tool.ts"

type Broken = Extract<Result, { type: "broken" }>

/** Says where a problem is. */
export const locate = (
  { line, column }: Place,
  problem: string,
  locale: string,
  messages: Messages,
): string => {
  const number = (value: number) => new Intl.NumberFormat(locale).format(value)
  return format(messages.at, { line: number(line), column: number(column), problem })
}

export const sentenceOf = ({ place, mistake }: Broken, locale: string, messages: Messages) => {
  const code = codeOf(place.mark)
  const name = messages.characters[code]
  const problem = format(messages.mistakes[mistake], {
    character: name === undefined ? code : `${code}, ${name}`,
    sign: messages.signs[lookalikes[place.mark] ?? ""] ?? "",
  })
  return locate(place, problem, locale, messages)
}

type ExcerptProps = { place: Place; className: string }

/** The text around a place, which is marked. */
const Excerpt = ({ place: { before, mark, after }, className }: ExcerptProps) => (
  <p
    dir="ltr"
    translate="no"
    className="border border-line bg-surface px-3 py-2 font-mono text-sm wrap-anywhere whitespace-pre-wrap"
  >
    {before}
    <mark className={cn("px-0.5 text-surface", className)}>{mark || " "}</mark>
    {after}
  </p>
)

type Props = { id: string; place: Place; sentence: string; children: ReactNode }

/** What is wrong, and the place in the text. Its children are for going there. */
export const Fault = ({ id, place, sentence, children }: Props) => (
  <div className="flex flex-col gap-2">
    <p id={id} className="font-medium text-danger">
      {sentence}
    </p>
    <Excerpt place={place} className="bg-danger" />
    {children}
  </div>
)

/** Something that is allowed, but that people should know of. */
export const Notice = ({ place, sentence }: { place: Place; sentence: string }) => (
  <div className="flex flex-col gap-2">
    <p>{sentence}</p>
    <Excerpt place={place} className="bg-accent" />
  </div>
)
