import { Button } from "@trustytoolkit/design-system/button"
import { Status } from "@trustytoolkit/design-system/workspace"
import { cn } from "@trustytoolkit/utils/cn"
import { useId } from "react"

import { checkered } from "./checkered.ts"
import { codes } from "./color.ts"
import type { Swatch } from "./jobs.ts"
import type { Point } from "./point.ts"
import type { Messages } from "./tool.ts"

type Props = {
  messages: Messages["palette"]
  colors: Swatch[]
  /** What was copied last. */
  copied: string | undefined
  /** Says so if the browser didn't let the colors be copied. */
  failure: string | undefined
  onPick: (point: Point) => void
  onCopy: (codes: string) => void
}

const hexOf = ({ color }: Swatch): string => codes.hex(color)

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
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,8rem),1fr))] gap-3">
        {colors.map((spot) => (
          <li key={`${spot.left} ${spot.top}`}>
            <button
              type="button"
              onClick={() => onPick({ left: spot.left, top: spot.top })}
              className="flex min-h-11 w-full cursor-pointer items-center gap-2 border border-line bg-surface pr-2 text-left font-mono text-sm hover:border-accent"
            >
              <span
                aria-hidden="true"
                className={cn(checkered, "w-11 shrink-0 self-stretch border-r border-line")}
              >
                <span
                  className="block size-full"
                  style={{ backgroundColor: codes.rgb(spot.color) }}
                />
              </span>
              <span className="min-w-0 wrap-anywhere">{hexOf(spot)}</span>
            </button>
          </li>
        ))}
      </ul>
      <Status>{failure}</Status>
    </section>
  )
}
