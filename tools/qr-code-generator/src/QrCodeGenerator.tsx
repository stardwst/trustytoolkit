import { Button } from "@trustytoolkit/design-system/button"
import { confidential, Field, literal, Textarea } from "@trustytoolkit/design-system/field"
import { LinkedText } from "@trustytoolkit/design-system/linked-text"
import { LocaleProvider } from "@trustytoolkit/design-system/locale"
import { Select } from "@trustytoolkit/design-system/select"
import { useSettled } from "@trustytoolkit/design-system/timing"
import { useTyped } from "@trustytoolkit/design-system/typed"
import { Actions, Notices, Status, Workspace } from "@trustytoolkit/design-system/workspace"
import { isLacking } from "@trustytoolkit/utils/browser"
import { directionOf } from "@trustytoolkit/utils/direction"
import { format, localePath } from "@trustytoolkit/utils/i18n"
import { save } from "@trustytoolkit/utils/save"
import { useDeferredValue, useMemo, useState } from "react"

import { hasEdges, hasHidden, isBroken, isDense, lacksScheme, printWidth } from "./advice.ts"
import { toSvg } from "./picture.ts"
import { toPng } from "./png.ts"
import { Preview } from "./Preview.tsx"
import { levels, type Level } from "./qr/capacity.ts"
import { encode, limitOf, type Code, type Room } from "./qr/encode.ts"
import type { Messages } from "./tool.ts"

type Props = { locale: string; messages: Messages }

/** What each level restores, as the standard says. */
const shares: Record<Level, number> = { L: 0.07, M: 0.15, Q: 0.25, H: 0.3 }

const sizes = { small: 512, medium: 1024, large: 2048 } as const

type Size = keyof typeof sizes

const isSize = (value: string | undefined): value is Size => value !== undefined && value in sizes

/** The same for everyone, as a name made from the text would tell what is in the code. */
const name = "qr-code"

type Result = { code?: Code; tooLong?: Room }

export const QrCodeGenerator = ({ locale, messages }: Props) => {
  const { area, text, setText } = useTyped()
  const [level, setLevel] = useState<Level>("M")
  const [size, setSize] = useState<Size>("medium")
  const [problem, setProblem] = useState<"unsupported" | "failed">()

  // A long text takes a moment, for which typing doesn't wait.
  const current = useDeferredValue(text)
  const { code, tooLong }: Result = useMemo(
    () => (current === "" ? {} : encode(current, level)),
    [current, level],
  )

  const number = (value: number) => new Intl.NumberFormat(locale).format(value)
  const percent = (value: number) =>
    new Intl.NumberFormat(locale, { style: "percent" }).format(value)
  const length = (value: number, unit: "centimeter" | "inch") =>
    new Intl.NumberFormat(locale, { style: "unit", unit, maximumFractionDigits: 1 }).format(value)

  const error = () => {
    if (tooLong === undefined) return undefined
    const hopeless = tooLong.used > limitOf("L")
    const limit = hopeless ? limitOf("L") : tooLong.limit
    return format(hopeless ? messages.longest : messages.long, {
      used: number(tooLong.used),
      limit: number(limit),
    })
  }

  const about = (made: Code) => {
    const width = printWidth(made)
    return format(messages.about, {
      size: number(made.size),
      metric: length(width, "centimeter"),
      imperial: length(Math.ceil((width / 2.54) * 10) / 10, "inch"),
    })
  }

  const notices =
    code === undefined
      ? []
      : [
          lacksScheme(current) && messages.scheme,
          hasEdges(current) && messages.edges,
          hasHidden(current) && messages.hidden,
          isBroken(current) && messages.broken,
          isDense(code) && messages.dense,
        ].filter((notice) => notice !== false)

  // While a person types, notices would come and go, and a screen reader would read out each.
  const settled = useSettled(notices.join("\n")).split("\n")
  const summary = useSettled(code === undefined ? "" : about(code))

  const savePng = async () => {
    if (code === undefined) return
    setProblem(undefined)
    try {
      save(await toPng(code, sizes[size]), `${name}.png`)
    } catch {
      setProblem(isLacking("CompressionStream") ? "unsupported" : "failed")
    }
  }

  const saveSvg = () => {
    if (code === undefined) return
    save(new Blob([toSvg(code, sizes[size])], { type: "image/svg+xml" }), `${name}.svg`)
  }

  return (
    <LocaleProvider locale={locale}>
      {/* There is nothing to choose first, so the text has the illustration's place from the start. */}
      <Workspace active>
        <Field
          label={messages.text}
          hint={format(messages.hint, { limit: number(limitOf(level)) })}
          error={error()}
          invalid={tooLong !== undefined}
        >
          <Textarea
            {...confidential}
            {...literal}
            ref={area}
            dir={directionOf(text)}
            placeholder={messages.placeholder}
            className="min-h-24"
            onChange={({ target }) => setText(target.value)}
          />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1">
            <Select
              label={messages.level.label}
              items={levels.map((value) => ({
                value,
                label: format(messages.level[value], { share: percent(shares[value]) }),
              }))}
              value={[level]}
              onValueChange={({ value: [next] }) =>
                setLevel(levels.find((value) => value === next) ?? level)
              }
            />
            <p className="text-sm text-muted">{messages.level.hint}</p>
          </div>
          <div className="flex flex-col gap-1">
            <Select
              label={messages.pixels.label}
              items={Object.entries(sizes).map(([value, pixels]) => ({
                value,
                label: format(messages.pixels[value as Size], { pixels: number(pixels) }),
              }))}
              value={[size]}
              onValueChange={({ value: [next] }) => isSize(next) && setSize(next)}
            />
            <p className="text-sm text-muted">{messages.pixels.hint}</p>
          </div>
        </div>
        <Preview
          code={code}
          label={messages.code}
          empty={tooLong ? messages.none : messages.empty}
        />
        {code && <p className="text-center text-muted">{about(code)}</p>}
        <output className="sr-only">{summary}</output>
        <Notices messages={notices.filter((notice) => settled.includes(notice))} />
        <Actions>
          <Button disabled={code === undefined} onClick={savePng}>
            {messages.png}
          </Button>
          <Button variant="outline" disabled={code === undefined} onClick={saveSvg}>
            {messages.svg}
          </Button>
        </Actions>
        <Status>{problem && messages[problem]}</Status>
        <p className="text-center text-muted">
          <LinkedText
            message={messages.barcode}
            values={{}}
            href={[localePath(locale, "barcode-generator")]}
            newTab={messages.newTab}
          />
        </p>
      </Workspace>
    </LocaleProvider>
  )
}
