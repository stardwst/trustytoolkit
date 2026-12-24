import { cn } from "@trustytoolkit/utils/cn"
import { directionOf } from "@trustytoolkit/utils/direction"
import { format } from "@trustytoolkit/utils/i18n"

import type { Line as Drawing, Part } from "./draw.ts"
import type { Messages } from "./tool.ts"

/** What a line is, for its sign, its color and what a screen reader says before it. */
export type Role = keyof Messages["line"]

const looks: Record<Role, { sign: string; className?: string }> = {
  same: { sign: "" },
  alike: { sign: "\u2248" },
  removed: { sign: "\u2212", className: "bg-danger/10" },
  before: { sign: "\u2212", className: "bg-danger/10" },
  added: { sign: "+", className: "bg-accent/10" },
  after: { sign: "+", className: "bg-accent/10" },
}

const box = "mx-px border border-current px-0.5 text-xs whitespace-nowrap"

type PartProps = { part: Part; isRemoved: boolean; locale: string; messages: Messages }

const Text = ({ part, isRemoved, locale, messages }: PartProps) => {
  if (part.left !== undefined) {
    const number = (count: number) => new Intl.NumberFormat(locale).format(count)
    const { left, changes } = part
    if (changes === undefined && !part.isChanged) {
      return <span className="text-muted">{format(messages.left, { count: number(left) })}</span>
    }
    return (
      <strong>
        {changes === undefined
          ? format(messages.leftChanged, { count: number(left) })
          : format(messages.leftChanges, { count: number(left), changes: number(changes) })}
      </strong>
    )
  }
  const isCode = part.isSign && part.text.startsWith("U+")
  const text = isCode ? <span className={box}>{part.text}</span> : part.text
  if (!part.isChanged) return text
  // The lines tell the two apart from each other, and from other text, without any color.
  return isRemoved ? (
    <del className="bg-danger/20 [text-decoration-line:underline] decoration-danger [text-decoration-style:wavy] decoration-2 underline-offset-4">
      {text}
    </del>
  ) : (
    <ins className="bg-accent/20 decoration-accent decoration-2 underline-offset-4">{text}</ins>
  )
}

type Props = { line: Drawing | undefined; role: Role; locale: string; messages: Messages }

/** One line of a text, with its number and sign, in a cell. Without a line, only its place. */
export const Line = ({ line, role, locale, messages }: Props) => {
  const cell = "p-0 align-top border-line not-first:border-l"
  if (line === undefined) {
    return (
      <td className={cn(cell, "bg-line/30")}>
        <span className="sr-only">{messages.absent}</span>
      </td>
    )
  }
  const { sign, className } = looks[role]
  const number = new Intl.NumberFormat(locale, { useGrouping: false }).format(line.number)
  const text = line.parts.map(({ text: some }) => some).join("")
  return (
    // The rule doesn't see that there is text in it.
    // oxlint-disable-next-line jsx-a11y/control-has-associated-label
    <td className={cn(cell, className)}>
      <div className="flex">
        <span className="sr-only">{format(messages.line[role], { number })}</span>
        <span
          aria-hidden="true"
          className="w-[calc(var(--digits)*1ch+0.75rem)] shrink-0 pr-1 pl-2 text-right text-muted @max-2xs:hidden"
        >
          {number}
        </span>
        <span aria-hidden="true" className="w-[2ch] shrink-0 text-center font-bold">
          {sign}
        </span>
        <span
          dir={directionOf(text)}
          translate="no"
          className="min-w-0 flex-1 pr-1 wrap-anywhere whitespace-pre-wrap [tab-size:4]"
        >
          {line.parts.map((part, index) => (
            <Text
              // The parts only change with the line.
              // oxlint-disable-next-line react/no-array-index-key
              key={index}
              part={part}
              isRemoved={role === "before" || role === "removed"}
              locale={locale}
              messages={messages}
            />
          ))}
          {line.end && (
            <span className={cn(box, "ml-1 font-sans")}>{messages.breaks[line.end]}</span>
          )}
        </span>
      </div>
    </td>
  )
}
