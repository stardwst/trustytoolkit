import { Button } from "@trustytoolkit/design-system/button"
import { Checkbox } from "@trustytoolkit/design-system/checkbox"
import { confidential, Field, Input, literal } from "@trustytoolkit/design-system/field"
import { LinkedText } from "@trustytoolkit/design-system/linked-text"
import { LocaleProvider } from "@trustytoolkit/design-system/locale"
import { Select } from "@trustytoolkit/design-system/select"
import { useSettled } from "@trustytoolkit/design-system/timing"
import { useTyped } from "@trustytoolkit/design-system/typed"
import { Actions, Notices, Status, Workspace } from "@trustytoolkit/design-system/workspace"
import { isLacking } from "@trustytoolkit/utils/browser"
import { format, localePath } from "@trustytoolkit/utils/i18n"
import { save } from "@trustytoolkit/utils/save"
import { useMemo, useState } from "react"

import {
  addedDigit,
  betterType,
  hasEdges,
  isGs1,
  isLong,
  isUnfinished,
  printWidth,
} from "./advice.ts"
import { bare, visible } from "./checks.ts"
import { encode, kinds, types, type Barcode, type Problem, type Type } from "./encode.ts"
import { layOut, type Drawing } from "./layout.ts"
import { toPng } from "./png.ts"
import { Preview } from "./Preview.tsx"
import { toSvg } from "./svg.ts"
import type { Messages } from "./tool.ts"

type Props = { locale: string; messages: Messages }

/** Pixels for the narrowest bar. A whole number keeps all of them sharp and in proportion. */
const sizes = { small: 2, medium: 4, large: 8 } as const

type Size = keyof typeof sizes

const sizeNames = Object.keys(sizes) as Size[]

/** The same for everyone, as a name made from the text would tell what is in the code. */
const name = "barcode"

/** Some copied signs can't be seen, and then only their number tells which they are. */
const shown = (letter: string): string =>
  /\p{Cc}/u.test(letter)
    ? `U+${letter.charCodeAt(0).toString(16).toUpperCase().padStart(4, "0")}`
    : letter

type Result = { code?: Barcode; drawing?: Drawing; problem?: Problem }

const make = (typed: string, type: Type, labelled: boolean): Result => {
  if (visible(typed).trim() === "") return {}
  const code = encode(typed, type)
  return "problem" in code ? { problem: code } : { code, drawing: layOut(code, labelled) }
}

export const BarcodeGenerator = ({ locale, messages }: Props) => {
  const { area, text: typed, setText: setTyped } = useTyped<HTMLInputElement>()
  const [type, setType] = useState<Type>("code128")
  const [labelled, setLabelled] = useState(true)
  const [size, setSize] = useState<Size>("medium")
  const [failure, setFailure] = useState<"unsupported" | "failed">()

  const { code, drawing, problem } = useMemo(
    () => make(typed, type, labelled),
    [typed, type, labelled],
  )
  const isNumber = "digits" in kinds[type]

  const number = (value: number) => new Intl.NumberFormat(locale).format(value)
  const length = (value: number, unit: "centimeter" | "inch") =>
    new Intl.NumberFormat(locale, { style: "unit", unit, maximumFractionDigits: 1 }).format(value)

  const error = () => {
    switch (problem?.problem) {
      case "letters":
        return format(messages.errors.letters, {
          name: messages.names[type],
          letters: problem.letters.map(shown).join(" "),
        })
      case "tab":
        return format(messages.errors.tab, { name: messages.names[type] })
      case "extra":
        return format(messages.errors.extra, { digits: number(problem.digits) })
      case "long":
        return format(messages.errors[isNumber ? "digits" : "long"], {
          used: number(problem.used),
          most: number(problem.most),
        })
      case "check":
        return format(messages.errors.check, { last: problem.last, right: problem.right })
      default:
        return undefined
    }
  }

  const empty = () => {
    if (problem === undefined) return messages.empty
    if (problem.problem !== "short") return messages.none
    return format(messages.short, { used: number(problem.used), least: number(problem.least) })
  }

  const about = (made: Drawing) => {
    const width = printWidth(made, type)
    const least = format(messages.about, {
      metric: length(width, "centimeter"),
      imperial: length(Math.ceil((width / 2.54) * 10) / 10, "inch"),
    })
    return type === "itf14" ? `${least} ${messages.board}` : least
  }

  const otherType = () => {
    const better = betterType(typed, type)
    if (better === undefined) return false
    if (type === "itf14" && better === "ean13") return messages.boxed
    const values = { name: messages.names[better], count: number(bare(typed).length) }
    if (isUnfinished(typed, type)) return format(messages.unfinished, values)
    return format(better === "itf14" ? messages.box : messages.better, values)
  }

  const findNotices = () => {
    const added = code && addedDigit(typed, code)
    return [
      added !== undefined && format(messages.added, { digit: added }),
      otherType(),
      isGs1(typed, type) && messages.gs1,
      type === "code39" && code !== undefined && /[a-z]/.test(typed) && messages.capitals,
      hasEdges(typed, type) && code !== undefined && messages.edges,
      drawing !== undefined && isLong(drawing, type) && messages.wide,
    ].filter((notice): notice is string => typeof notice === "string")
  }

  // While a person types, notices would come and go, and a screen reader would read out each.
  const notices = findNotices()
  const settled = useSettled(notices.join("\n")).split("\n")
  const summary = drawing && about(drawing)
  const spoken = useSettled(summary ?? "")

  const sizeLabel = (value: Size) =>
    drawing === undefined
      ? messages.size[value]
      : format(messages.size.pixels, {
          name: messages.size[value],
          width: number(drawing.width * sizes[value]),
          height: number(drawing.height * sizes[value]),
        })

  const { usual } = kinds[type].module

  const savePng = async () => {
    if (drawing === undefined) return
    setFailure(undefined)
    try {
      save(await toPng(drawing, sizes[size], usual), `${name}.png`)
    } catch {
      setFailure(isLacking("CompressionStream") ? "unsupported" : "failed")
    }
  }

  const saveSvg = () => {
    if (drawing === undefined) return
    save(new Blob([toSvg(drawing, usual)], { type: "image/svg+xml" }), `${name}.svg`)
  }

  const wrong = error()

  return (
    <LocaleProvider locale={locale}>
      {/* There is nothing to choose first, so the text has the illustration's place from the start. */}
      <Workspace active>
        <Select
          label={messages.type.label}
          items={types.map((value) => ({ value, label: messages.type[value] }))}
          value={[type]}
          onValueChange={({ value: [next] }) =>
            setType(types.find((value) => value === next) ?? type)
          }
        />
        <Field
          label={isNumber ? messages.number : messages.text}
          hint={messages.hints[type]}
          error={wrong}
          invalid={wrong !== undefined}
        >
          <Input
            {...confidential}
            {...literal}
            ref={area}
            dir="ltr"
            inputMode={isNumber ? "numeric" : "text"}
            onChange={({ target }) => setTyped(target.value)}
          />
        </Field>
        <Preview
          drawing={drawing}
          label={format(messages.code, { name: messages.names[type], text: code?.text ?? "" })}
          empty={empty()}
          cramped={messages.preview}
        />
        {summary && <p className="text-center text-muted">{summary}</p>}
        <output className="sr-only">{spoken}</output>
        <Notices messages={notices.filter((notice) => settled.includes(notice))} />
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1">
            <Select
              label={messages.size.label}
              items={sizeNames.map((value) => ({ value, label: sizeLabel(value) }))}
              value={[size]}
              onValueChange={({ value: [next] }) =>
                setSize(sizeNames.find((value) => value === next) ?? size)
              }
            />
            <p className="text-sm text-muted">{messages.size.hint}</p>
          </div>
          <Checkbox
            checked={labelled}
            onCheckedChange={({ checked }) => setLabelled(checked === true)}
            className="sm:mt-7 sm:self-start"
          >
            {messages.labelled}
          </Checkbox>
        </div>
        <Actions>
          <Button disabled={drawing === undefined} onClick={savePng}>
            {messages.png}
          </Button>
          <Button variant="outline" disabled={drawing === undefined} onClick={saveSvg}>
            {messages.svg}
          </Button>
        </Actions>
        <Status>{failure && messages[failure]}</Status>
        <p className="text-center text-muted">
          <LinkedText
            message={messages.qr}
            values={{}}
            href={[localePath(locale, "qr-code-generator")]}
            newTab={messages.newTab}
          />
        </p>
      </Workspace>
    </LocaleProvider>
  )
}
