import { Button } from "@trustytoolkit/design-system/button"
import { Status } from "@trustytoolkit/design-system/workspace"
import { useId } from "react"

import { codes } from "./color.ts"
import type { Spot } from "./palette.ts"
import type { Point } from "./point.ts"
import type { Messages } from "./tool.ts"

type Props = {
  messages: Messages["palette"]
  colors: Spot[]
  /** What was copied last. */
  copied: string | undefined
  /** Says so if the browser didn't let the colors be copied. */
  failure: string | undefined
  onPick: (point: Point) => void
  onCopy: (codes: string) => void
}

const hexOf = ({ color }: Spot): string =>
  codes.hex({ red: color >> 16, green: (color >> 8) & 255, blue: color & 255, alpha: 255 })

/** The picture's main colors. Each leads to a pixel that has it. */
export const Palette = ({ messages, colors, copied, failure, onPick, onCopy }: Props) => {
  const all = colors.map(hexOf).join("\n")
  const label = useId()
  return (
    <section aria-labelledby={label} className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id={label} className="font-medium">
          {messages.label}
        </h2>
        <Button variant="outline" className="min-w-24 px-4" onClick={() => onCopy(all)}>
          {all === copied ? messages.done : messages.copy}
        </Button>
      </div>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {colors.map((spot) => (
          <li key={spot.color}>
            <button
              type="button"
              onClick={() => onPick({ left: spot.left, top: spot.top })}
              className="flex min-h-11 w-full cursor-pointer items-center gap-3 border border-line bg-surface pr-3 font-mono text-sm hover:border-accent"
            >
              <span
                aria-hidden="true"
                className="w-11 self-stretch border-r border-line forced-color-adjust-none"
                style={{ backgroundColor: hexOf(spot) }}
              />
              {hexOf(spot)}
            </button>
          </li>
        ))}
      </ul>
      <Status>{failure}</Status>
    </section>
  )
}
