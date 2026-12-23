import { Select } from "@trustytoolkit/design-system/select"
import { format } from "@trustytoolkit/utils/i18n"

import type { Box, Point } from "./art.ts"
import { formats, writeDate, type DateFormat } from "./dates.ts"
import type { IconName } from "./Icon.tsx"
import { IconButton } from "./IconButton.tsx"
import { nameOf } from "./lines.ts"
import { move, placeBy, resize, type Sheet } from "./placement.ts"
import type { Mark } from "./state.ts"
import type { Messages } from "./tool.ts"

type Props = {
  mark: Mark
  sheet: Sheet
  name: string
  locale: string
  messages: Messages
  onChange: (box: Box) => void
  onFormat: (format: DateFormat) => void
}

const step = 6

const moves: { icon: IconName & ("left" | "up" | "down" | "right"); by: Point }[] = [
  { icon: "left", by: [-step, 0] },
  { icon: "up", by: [0, -step] },
  { icon: "down", by: [0, step] },
  { icon: "right", by: [step, 0] },
]

const sizes = [
  { icon: "smaller", by: 1 / 1.1 },
  { icon: "larger", by: 1.1 },
] as const

/** Longer lines are cut off, as their start is enough to know them by. */
const longest = 60

const linesFor = ({ lines }: Sheet, messages: Messages["mark"]) => {
  const blanks = lines.filter((line) => nameOf(line) === "")
  return lines.map((line, index) => {
    const text = nameOf(line) || format(messages.blank, { number: blanks.indexOf(line) + 1 })
    return {
      value: String(index),
      label: text.length > longest ? `${text.slice(0, longest)}…` : text,
    }
  })
}

/** Places a mark without dragging it: in steps, or by what the page says. */
export const MarkControls = ({
  mark: { box, kind, format: written },
  sheet,
  name,
  locale,
  messages,
  onChange,
  onFormat,
}: Props) => (
  <fieldset className="flex flex-col gap-3 border border-line bg-surface p-3">
    <legend className="sr-only">{format(messages.mark.controls, { name })}</legend>
    <div className="flex flex-wrap justify-center">
      {moves.map(({ icon, by }) => (
        <IconButton
          key={icon}
          icon={icon}
          label={messages.mark[icon]}
          onClick={() => onChange(move(box, by, sheet))}
        />
      ))}
      {sizes.map(({ icon, by }) => (
        <IconButton
          key={icon}
          icon={icon}
          label={messages.mark[icon]}
          onClick={() => onChange(resize(box, box.width * by, sheet))}
        />
      ))}
    </div>
    {kind === "date" && written && (
      <Select
        label={messages.date.format}
        items={formats.map((value) => ({ value, label: writeDate(new Date(), value, locale) }))}
        value={[written]}
        onValueChange={({ value: [value] }) => {
          const chosen = formats.find((one) => one === value)
          if (chosen) onFormat(chosen)
        }}
      />
    )}
    {sheet.lines.length > 0 && (
      <Select
        label={messages.mark.line}
        placeholder={messages.mark.choose}
        items={linesFor(sheet, messages.mark)}
        // It is something to do, not a setting: the mark may be moved elsewhere right after.
        value={[]}
        onValueChange={({ value: [value] }) => {
          const line = value === undefined ? undefined : sheet.lines[Number(value)]
          if (line) onChange(placeBy(line, box, sheet))
        }}
      />
    )}
  </fieldset>
)
