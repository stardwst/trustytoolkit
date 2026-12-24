import { Button } from "@trustytoolkit/design-system/button"
import { Checkbox } from "@trustytoolkit/design-system/checkbox"
import { useCopy } from "@trustytoolkit/design-system/copy"
import { confidential, Field, Input, Textarea } from "@trustytoolkit/design-system/field"
import { LocaleProvider } from "@trustytoolkit/design-system/locale"
import { Select } from "@trustytoolkit/design-system/select"
import { useSettled } from "@trustytoolkit/design-system/timing"
import { Actions, Status, Workspace } from "@trustytoolkit/design-system/workspace"
import { plainDigits } from "@trustytoolkit/utils/digits"
import { format } from "@trustytoolkit/utils/i18n"
import { useMemo, useState } from "react"

import { generate, limits, units, write, type Unit } from "./generate.ts"
import type { Messages } from "./tool.ts"

type Props = { locale: string; messages: Messages }

/** The number that was typed, if there can be so many. `1,000` is one too, as the page writes it so. */
const countIn = (typed: string, unit: Unit, locale: string): number | undefined => {
  const parts = new Intl.NumberFormat(locale).formatToParts(1_000_000)
  const sign = parts.find(({ type }) => type === "group")?.value ?? ","
  const plain = plainDigits(typed).trim()
  const isGrouped = plain
    .split(sign)
    .every((part, index) => (index === 0 ? /^\d{1,3}$/ : /^\d{3}$/).test(part))
  const digits = isGrouped ? plain.replaceAll(sign, "") : plain
  const count = /^\d+$/.test(digits) ? Number(digits) : 0
  return count >= 1 && count <= limits[unit] ? count : undefined
}

export const LoremIpsumGenerator = ({ locale, messages }: Props) => {
  const [typed, setTyped] = useState("3")
  const [unit, setUnit] = useState<Unit>("paragraphs")
  const [classic, setClassic] = useState(true)
  const [html, setHtml] = useState(false)

  const count = countIn(typed, unit, locale)
  const made = useMemo(
    () => (count === undefined ? [] : generate({ unit, count, classic })),
    [unit, count, classic],
  )
  const text = write(made, html)
  const { copy, outcome } = useCopy(text)

  const number = (value: number) => new Intl.NumberFormat(locale).format(value)
  const plain = write(made, false)
  const size =
    count === undefined
      ? ""
      : format(messages.size, {
          words: number(plain.split(/\s+/).length),
          characters: number(plain.length),
        })
  const summary = useSettled(size)

  return (
    <LocaleProvider locale={locale}>
      <Workspace active>
        <div className="grid items-start gap-4 sm:grid-cols-2">
          <Field
            label={messages.count.label}
            error={format(messages.count.error, { min: number(1), max: number(limits[unit]) })}
            invalid={count === undefined}
          >
            <Input
              {...confidential}
              inputMode="numeric"
              value={typed}
              onChange={({ target }) => setTyped(target.value)}
            />
          </Field>
          <Select
            label={messages.unit.label}
            items={units.map((value) => ({ value, label: messages.unit[value] }))}
            value={[unit]}
            onValueChange={({ value: [next] }) =>
              setUnit(units.find((known) => known === next) ?? unit)
            }
          />
        </div>
        <div className="flex flex-col items-start">
          <Checkbox
            checked={classic}
            onCheckedChange={({ checked }) => setClassic(checked === true)}
          >
            {messages.classic}
          </Checkbox>
          <Checkbox checked={html} onCheckedChange={({ checked }) => setHtml(checked === true)}>
            {messages.html}
          </Checkbox>
        </div>
        <Field label={messages.result}>
          <Textarea
            {...confidential}
            readOnly
            lang="la"
            value={text}
            className="h-[clamp(12rem,40svh,26rem)]"
          />
        </Field>
        <p className="text-center text-muted">
          {size} {html && count !== undefined && messages.tags} {messages.same}
        </p>
        <output className="sr-only">{summary}</output>
        <Actions>
          <Button disabled={count === undefined} onClick={copy}>
            {messages.copy}
          </Button>
        </Actions>
        <Status>{outcome && messages[outcome]}</Status>
      </Workspace>
    </LocaleProvider>
  )
}
