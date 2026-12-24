import { format } from "@trustytoolkit/utils/i18n"
import type { ReactNode } from "react"

import type { Result } from "./convert.ts"
import type { Messages } from "./tool.ts"

type Broken = Extract<Result, { type: "broken" }>

export const sentenceOf = ({ place, mistake }: Broken, locale: string, messages: Messages) => {
  const number = (value: number) => new Intl.NumberFormat(locale).format(value)
  if (mistake === "huge") return messages.mistakes.huge
  return format(messages.at, {
    line: number(place.line),
    column: number(place.column),
    problem: messages.mistakes[mistake],
  })
}

type Props = { id: string; fault: Broken; sentence: string; children: ReactNode }

/** What is wrong, and the place in the text. Its children are for going there. */
export const Fault = ({ id, fault: { mistake, place }, sentence, children }: Props) => (
  <div className="flex flex-col gap-2">
    <p id={id} className="font-medium text-danger">
      {sentence}
    </p>
    {mistake !== "huge" && (
      <>
        <p
          dir="ltr"
          translate="no"
          className="border border-line bg-surface px-3 py-2 font-mono text-sm wrap-anywhere whitespace-pre-wrap"
        >
          {place.before}
          <mark className="bg-danger px-0.5 text-surface">{place.mark || " "}</mark>
          {place.after}
        </p>
        {children}
      </>
    )}
  </div>
)
