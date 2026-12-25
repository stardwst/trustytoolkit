import { Button } from "@trustytoolkit/design-system/button"
import { useCopy } from "@trustytoolkit/design-system/copy"
import { confidential, Field, literal, Textarea } from "@trustytoolkit/design-system/field"
import { useLatest } from "@trustytoolkit/design-system/latest"
import { LocaleProvider } from "@trustytoolkit/design-system/locale"
import { useLongText } from "@trustytoolkit/design-system/long-text"
import { Select } from "@trustytoolkit/design-system/select"
import { useLasting, useSettled } from "@trustytoolkit/design-system/timing"
import { useResultArea } from "@trustytoolkit/design-system/typed"
import { Actions, Notices, Status, Workspace } from "@trustytoolkit/design-system/workspace"
import { beginningOf } from "@trustytoolkit/utils/beginning"
import { directionOf } from "@trustytoolkit/utils/direction"
import { format } from "@trustytoolkit/utils/i18n"
import { connect } from "@trustytoolkit/utils/worker"
import { useCallback, useEffect, useMemo, useState } from "react"

import { adviceOn } from "./advice.ts"
import { cases, smallWords, type Case, type Input } from "./convert.ts"
import { languageOf, languages } from "./letters.ts"
import type { Jobs } from "./protocol.ts"
import type { Messages } from "./tool.ts"

type Props = { locale: string; messages: Messages }

const start = () => new Worker(new URL("./worker.ts", import.meta.url), { type: "module" })

export const CaseConverter = ({ locale, messages }: Props) => {
  const { area, text, empty, isCut, typing } = useLongText()
  const resultArea = useResultArea()
  const [to, setTo] = useState<Case>("upper")
  const [language, setLanguage] = useState(() => languageOf(locale))

  const client = useMemo(() => connect<Jobs>(start), [])
  useEffect(() => client.stop, [client])
  const convert = useCallback((next: Input) => client.run("convert", next), [client])
  const input = useMemo(() => ({ text, to, language }), [text, to, language])
  const { output, working, failed, retry } = useLatest(convert, input)
  // Until the worker gets to an emptied text, it has the last one's.
  const result = text === "" ? "" : (output?.text ?? "")
  const shown = useMemo(() => beginningOf([result]), [result])

  // The worker also gets the empty text, as it loads with the page. Nobody waits for that.
  const slow = useLasting(working && text !== "")
  const { copy, outcome } = useCopy(result)
  const ready = text !== "" && !working && !failed

  const list = (items: readonly string[]) =>
    new Intl.ListFormat(locale, { type: "unit" }).format(items)
  // While a person types, each letter would make another name.
  const guessed = useSettled(output === undefined ? "" : list(output.guessed))
  const notices = [
    ...(output === undefined || text === "" ? [] : adviceOn(input, output)).map((name) =>
      format(messages.advice[name], { words: list(smallWords) }),
    ),
    ...(guessed === "" || text === "" ? [] : [format(messages.guessed, { names: guessed })]),
  ]
  const number = new Intl.NumberFormat(locale)
  const lines =
    to === "sentence" && text !== "" && output !== undefined
      ? format(messages.lines, {
          caps: number.format(output.lines.caps),
          headline: number.format(output.lines.headline),
          ordinary: number.format(output.lines.ordinary),
        })
      : ""

  const clear = () => {
    empty()
    area.current?.focus()
  }

  return (
    <LocaleProvider locale={locale}>
      {/* There is nothing to choose first, so the text has the illustration's place from the start. */}
      <Workspace active>
        <Field label={messages.text}>
          <Textarea
            {...confidential}
            {...literal}
            {...typing}
            ref={area}
            dir={directionOf(text)}
            placeholder={messages.placeholder}
            className="h-[clamp(8rem,24svh,16rem)]"
          />
        </Field>
        <Status>{isCut && messages.long}</Status>
        <div className="grid items-start gap-4 sm:grid-cols-2">
          <Select
            label={messages.to.label}
            items={cases.map((value) => ({ value, label: messages.to[value] }))}
            value={[to]}
            onValueChange={({ value: [next] }) =>
              setTo(cases.find((known) => known === next) ?? to)
            }
          />
          <Select
            label={messages.language.label}
            items={languages.map((value) => ({ value, label: messages.language[value] }))}
            value={[language]}
            onValueChange={({ value: [next] }) =>
              setLanguage(languages.find((known) => known === next) ?? language)
            }
          />
        </div>
        {lines && <p className="text-center text-muted">{lines}</p>}
        <Notices messages={notices} />
        <Status>{failed ? messages.failed : slow && messages.working}</Status>
        <Field label={messages.result}>
          <Textarea
            {...confidential}
            ref={resultArea}
            readOnly
            dir={directionOf(shown)}
            placeholder={messages.empty}
            value={shown}
            className="h-[clamp(8rem,24svh,16rem)]"
          />
        </Field>
        <Status>{shown.length < result.length && messages.beginning}</Status>
        <Actions>
          {failed && <Button onClick={retry}>{messages.retry}</Button>}
          <Button disabled={!ready} onClick={copy}>
            {messages.copy}
          </Button>
          <Button variant="outline" disabled={text === ""} onClick={clear}>
            {messages.clear}
          </Button>
        </Actions>
        <Status>{outcome && messages[outcome]}</Status>
      </Workspace>
    </LocaleProvider>
  )
}
