import { Field, Input } from "@trustytoolkit/design-system/field"
import type { Size } from "@trustytoolkit/image/pixels"
import { format } from "@trustytoolkit/utils/i18n"

import { rangeOf, type Area, type Side } from "./frame.ts"
import type { Drafts } from "./state.ts"
import type { Messages } from "./tool.ts"

type Props = {
  messages: Messages["sides"]
  picture: Size
  proportions: Size | undefined
  area: Area
  drafts: Drafts
  /** Those that can't be used. */
  unclear: Drafts
  onType: (side: Side, text: string) => void
  onLeave: () => void
}

const sides = ["width", "height", "left", "top"] as const

/** The frame as four numbers, for an exact size and for people who can't drag. */
export const Sides = ({
  messages,
  picture,
  proportions,
  area,
  drafts,
  unclear,
  onType,
  onLeave,
}: Props) => (
  <fieldset aria-label={messages.label} className="grid min-w-0 grid-cols-2 gap-3 sm:grid-cols-4">
    {sides.map((side) => {
      const { least, most } = rangeOf(side, picture, proportions)
      return (
        <Field
          key={side}
          label={messages[side]}
          error={format(messages.error, { least, most })}
          invalid={side in unclear}
          className="min-w-0"
        >
          <Input
            inputMode="numeric"
            autoComplete="off"
            value={drafts[side] ?? String(area[side])}
            onChange={({ target }) => onType(side, target.value)}
            onBlur={onLeave}
          />
        </Field>
      )
    })}
  </fieldset>
)
