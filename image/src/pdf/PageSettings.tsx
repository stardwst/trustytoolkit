import { Checkbox } from "@trustytoolkit/design-system/checkbox"
import { Select } from "@trustytoolkit/design-system/select"

import type { Settings } from "./layout.ts"
import type { ImagesToPdfMessages } from "./messages.ts"

const papers = ["fit", "a4", "letter"] as const
const directions = ["auto", "portrait", "landscape"] as const

/** The value picked in a list, if it is one the list has. */
const picked = <Value extends string>(values: readonly Value[], [value]: string[]) =>
  values.find((other) => other === value)

type Props = {
  messages: ImagesToPdfMessages
  settings: Settings
  onChange: (changed: Partial<Settings>) => void
}

/** How the pages look. What only matters on paper shows once a paper size is picked. */
export const PageSettings = ({ messages, settings, onChange }: Props) => (
  <div className="grid gap-x-5 gap-y-3 sm:grid-cols-2">
    <Select
      label={messages.paper.label}
      items={papers.map((value) => ({ value, label: messages.paper[value] }))}
      value={[settings.paper]}
      onValueChange={({ value }) => onChange({ paper: picked(papers, value) ?? "fit" })}
    />
    {settings.paper !== "fit" && (
      <>
        <Select
          label={messages.direction.label}
          items={directions.map((value) => ({ value, label: messages.direction[value] }))}
          value={[settings.direction]}
          onValueChange={({ value }) =>
            onChange({ direction: picked(directions, value) ?? "auto" })
          }
        />
        <Checkbox
          checked={settings.margin}
          onCheckedChange={({ checked }) => onChange({ margin: checked === true })}
        >
          {messages.margin}
        </Checkbox>
      </>
    )}
  </div>
)
