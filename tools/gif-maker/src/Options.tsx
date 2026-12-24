import { Checkbox } from "@trustytoolkit/design-system/checkbox"
import { Choice } from "@trustytoolkit/design-system/choice"
import { Field, Input } from "@trustytoolkit/design-system/field"
import type { Size } from "@trustytoolkit/image/pixels"
import { format } from "@trustytoolkit/utils/i18n"
import { useId } from "react"

import {
  isPixels,
  lock,
  longest,
  mostPlays,
  playsOf,
  shortest,
  shown,
  timeOf,
  type,
  widest,
  type Settings,
} from "./settings.ts"
import type { Effects } from "./state.ts"
import type { Messages } from "./tool.ts"

type Props = {
  locale: string
  messages: Messages
  settings: Settings
  onChange: (changed: Partial<Settings>) => void
}

/** A list of two choices, as each of the settings has them. */
const either = <First extends string, Second extends string>(
  value: string | null,
  first: First,
  second: Second,
): First | Second => (value === second ? second : first)

/** How long the pictures show, and how often. */
export const Course = ({ locale, messages, settings, onChange }: Props) => {
  const { timing, loop } = messages
  const number = (value: number) => value.toLocaleString(locale)
  const range = { least: number(shortest), most: number(longest) }
  return (
    <div className="grid gap-5 sm:grid-cols-2">
      <div className="flex min-w-0 flex-col gap-3">
        <Choice
          label={timing.label}
          items={[
            { value: "same", label: timing.same },
            { value: "own", label: timing.own },
          ]}
          value={settings.timing}
          onValueChange={({ value }) => onChange({ timing: either(value, "same", "own") })}
        />
        {settings.timing === "same" && (
          <Field
            label={timing.seconds}
            hint={format(timing.hint, range)}
            error={format(timing.error, range)}
            invalid={timeOf(settings.time) === undefined}
          >
            <Input
              inputMode="decimal"
              autoComplete="off"
              value={settings.time}
              onChange={({ target }) => onChange({ time: target.value })}
            />
          </Field>
        )}
      </div>
      <div className="flex min-w-0 flex-col gap-3">
        <Choice
          label={loop.label}
          items={[
            { value: "endless", label: loop.endless },
            { value: "counted", label: loop.counted },
          ]}
          value={settings.loop}
          onValueChange={({ value }) => onChange({ loop: either(value, "endless", "counted") })}
        />
        {settings.loop === "counted" && (
          <Field
            label={loop.plays}
            error={format(loop.error, { most: number(mostPlays) })}
            invalid={playsOf(settings) === undefined}
          >
            <Input
              inputMode="numeric"
              autoComplete="off"
              value={settings.plays}
              onChange={({ target }) => onChange({ plays: target.value })}
            />
          </Field>
        )}
      </div>
    </div>
  )
}

const sides = ["width", "height"] as const

type LookProps = Props & { first: Size; effects: Effects; price: string | undefined }

/** The size, and what goes where a picture doesn't reach. Only what matters for these pictures shows. */
export const Appearance = (props: LookProps) => {
  const { locale, messages, settings, first, effects, price, onChange } = props
  const { size, fitting, background, mixed } = messages
  const hint = useId()
  return (
    <>
      <div className="flex flex-col gap-2">
        <div className="flex items-start gap-3">
          {sides.map((side) => {
            const text = shown(settings, side, first)
            const isTyped = settings.sides[side] !== undefined
            return (
              <Field
                key={side}
                label={size[side]}
                error={format(size.error, { most: widest.toLocaleString(locale) })}
                invalid={isTyped && !isPixels(text)}
                className="min-w-0 flex-1"
              >
                <Input
                  inputMode="numeric"
                  autoComplete="off"
                  value={text}
                  onChange={({ target }) =>
                    onChange({ sides: type(settings, side, target.value, first) })
                  }
                />
              </Field>
            )
          })}
        </div>
        <Checkbox
          className="self-start"
          checked={settings.locked}
          onCheckedChange={({ checked }) => onChange(lock(settings, checked === true, first))}
        >
          {size.locked}
        </Checkbox>
      </div>
      {effects.shaped && (
        <Choice
          label={fitting.label}
          items={[
            { value: "fit", label: fitting.fit, hint: fitting.fitHint },
            { value: "fill", label: fitting.fill, hint: fitting.fillHint },
          ]}
          value={settings.fitting}
          onValueChange={({ value }) => onChange({ fitting: either(value, "fit", "fill") })}
        />
      )}
      {effects.open && (
        <div className="flex flex-col gap-3">
          <Choice
            label={background.label}
            items={[
              { value: "color", label: background.color, hint: background.colorHint },
              { value: "clear", label: background.clear, hint: background.clearHint },
            ]}
            value={settings.background}
            onValueChange={({ value }) => onChange({ background: either(value, "color", "clear") })}
          />
          {settings.background === "color" && (
            <Field label={background.pick} className="self-start">
              <Input
                type="color"
                className="h-11 w-24 cursor-pointer p-1"
                value={settings.color}
                onChange={({ target }) => onChange({ color: target.value })}
              />
            </Field>
          )}
        </div>
      )}
      <div className="flex flex-col">
        <Checkbox
          className="self-start"
          checked={settings.mixed}
          aria-describedby={hint}
          onCheckedChange={({ checked }) => onChange({ mixed: checked === true })}
        >
          {mixed.label}
        </Checkbox>
        <p id={hint} className="ps-7 text-sm text-muted">
          {mixed.hint} {price}
        </p>
      </div>
    </>
  )
}
