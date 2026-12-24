import { Button } from "@trustytoolkit/design-system/button"
import { useCopy } from "@trustytoolkit/design-system/copy"
import { confidential, Field, literal, Textarea } from "@trustytoolkit/design-system/field"
import { useLatest } from "@trustytoolkit/design-system/latest"
import { LocaleProvider } from "@trustytoolkit/design-system/locale"
import { Select } from "@trustytoolkit/design-system/select"
import { useLasting, useSettled } from "@trustytoolkit/design-system/timing"
import { useTyped } from "@trustytoolkit/design-system/typed"
import { Actions, Notices, Status, Workspace } from "@trustytoolkit/design-system/workspace"
import { directionOf } from "@trustytoolkit/utils/direction"
import { format } from "@trustytoolkit/utils/i18n"
import { connect } from "@trustytoolkit/utils/worker"
import { useCallback, useEffect, useMemo, useState } from "react"

import { adviceOn } from "./advice.ts"
import { cases, isForCode, smallWords, type Case, type Input } from "./convert.ts"
import { languages, type Language } from "./letters.ts"
import type { Jobs } from "./protocol.ts"
import type { Messages } from "./tool.ts"

type Props = { locale: string; messages: Messages }

const start = () => new Worker(new URL("./worker.ts", import.meta.url), { type: "module" })

export const CaseConverter = ({ locale, messages }: Props) => {
  const { area, text, setText, empty } = useTyped()
  const [to, setTo] = useState<Case>("upper")
  const [language, setLanguage] = useState<Language>("other")

  const client = useMemo(() => connect<Jobs>(start), [])
  useEffect(() => client.stop, [client])
  const convert = useCallback((next: Input) => client.run("convert", next), [client])
  const input = useMemo(() => ({ text, to, language }), [text, to, language])
  const { output, working, failed, retry } = useLatest(convert, input)
  const result = output?.text ?? ""

  const slow = useLasting(working)
  const { copy, outcome } = useCopy(result)
  const ready = text !== "" && !working && !failed

  const list = (items: readonly string[]) =>
    new Intl.ListFormat(locale, { type: "unit" }).format(items)
  // While a person types, each letter would make another name.
  const guessed = useSettled(output === undefined ? "" : list(output.guessed))
  const notices = [
    ...adviceOn(input).map((name) => format(messages.advice[name], { words: list(smallWords) })),
    ...(guessed === "" || text === "" ? [] : [format(messages.guessed, { names: guessed })]),
  ]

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
            ref={area}
            dir={directionOf(text)}
            placeholder={messages.placeholder}
            className="h-[clamp(8rem,24svh,16rem)]"
            onChange={({ target }) => setText(target.value)}
          />
        </Field>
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
            disabled={isForCode(to)}
            items={languages.map((value) => ({ value, label: messages.language[value] }))}
            value={[language]}
            onValueChange={({ value: [next] }) =>
              setLanguage(languages.find((known) => known === next) ?? language)
            }
          />
        </div>
        <Notices messages={notices} />
        <Status>{failed ? messages.failed : slow && messages.working}</Status>
        <Field label={messages.result}>
          <Textarea
            {...confidential}
            readOnly
            dir={directionOf(result)}
            placeholder={messages.empty}
            value={result}
            className="h-[clamp(8rem,24svh,16rem)]"
          />
        </Field>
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
