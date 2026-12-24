import { Button } from "@trustytoolkit/design-system/button"
import { Field, Textarea } from "@trustytoolkit/design-system/field"
import { LocaleProvider } from "@trustytoolkit/design-system/locale"
import { Actions, Notices, Status, Workspace } from "@trustytoolkit/design-system/workspace"
import { directionOf } from "@trustytoolkit/utils/direction"
import { format } from "@trustytoolkit/utils/i18n"
import { useEffect, useRef, useState } from "react"

import { Figures } from "./Figures.tsx"
import { canSegment } from "./segment.ts"
import { duration, pace } from "./time.ts"
import type { Messages } from "./tool.ts"
import { useCounts } from "./useCounts.ts"

type Props = { locale: string; messages: Messages }

/** What it takes until a person has stopped typing and a screen reader may speak. */
const pause = 1500

/** The last value that has stayed for a while. */
const useSettled = (value: string): string => {
  const [settled, setSettled] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), pause)
    return () => clearTimeout(timer)
  }, [value])
  return settled
}

/** Counting mostly takes a few milliseconds. Saying so each time would only flicker. */
const patience = 400

const useLasting = (active: boolean): boolean => {
  const [lasting, setLasting] = useState(false)
  useEffect(() => {
    if (!active) return
    const timer = setTimeout(() => setLasting(true), patience)
    return () => {
      clearTimeout(timer)
      setLasting(false)
    }
  }, [active])
  return lasting
}

export const WordCounter = ({ locale, messages }: Props) => {
  const area = useRef<HTMLTextAreaElement>(null)
  const [text, setText] = useState("")
  const { counts, counting, failed, retry } = useCounts(text, locale)

  // What was typed before React took over.
  useEffect(() => setText(area.current?.value ?? ""), [])

  const slow = useLasting(counting)
  const number = (value: number) => new Intl.NumberFormat(locale).format(value)
  const words = number(counts.words)
  const characters = number(counts.characters)
  const summary = useSettled(text === "" ? "" : format(messages.summary, { words, characters }))

  const clear = () => {
    if (area.current === null) return
    area.current.value = ""
    area.current.focus()
    setText("")
  }

  const notices = [
    counts.guessed && (canSegment() ? messages.guessed : messages.unsupported),
    counts.wrapped && messages.wrapped,
  ].filter((notice) => notice !== false)

  return (
    <LocaleProvider locale={locale}>
      {/* There is nothing to choose first, so the text has the illustration's place from the start. */}
      <Workspace active>
        <Field label={messages.text}>
          {/* React doesn't hold the text, as it would write a whole book back with every letter. */}
          <Textarea
            ref={area}
            dir={directionOf(text)}
            autoComplete="off"
            spellCheck={false}
            placeholder={messages.placeholder}
            className="h-[clamp(9rem,34svh,22rem)]"
            onChange={({ target }) => setText(target.value)}
          />
        </Field>
        <Figures
          busy={slow}
          main={[
            { label: messages.words, value: words },
            {
              label: messages.characters,
              value: characters,
              detail: format(messages.solid, { count: number(counts.solid) }),
            },
          ]}
          more={[
            { label: messages.sentences, value: number(counts.sentences) },
            { label: messages.paragraphs, value: number(counts.paragraphs) },
            { label: messages.reading, value: duration(counts.words, pace.reading, locale) },
            { label: messages.speaking, value: duration(counts.words, pace.speaking, locale) },
          ]}
        />
        <p className="text-center text-sm text-muted">
          {format(messages.pace, {
            reading: number(pace.reading),
            speaking: number(pace.speaking),
          })}
        </p>
        <Notices messages={notices} />
        <Status>{failed ? messages.failed : slow && messages.counting}</Status>
        <output className="sr-only">{summary}</output>
        <Actions>
          {failed && <Button onClick={retry}>{messages.retry}</Button>}
          <Button variant="outline" disabled={text === ""} onClick={clear}>
            {messages.clear}
          </Button>
        </Actions>
      </Workspace>
    </LocaleProvider>
  )
}
