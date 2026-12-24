import { Button } from "@trustytoolkit/design-system/button"
import { cn } from "@trustytoolkit/utils/cn"
import { format } from "@trustytoolkit/utils/i18n"
import { useId, useLayoutEffect, useRef } from "react"

import { checkered } from "./checkered.ts"
import { codes, type Code, type Color } from "./color.ts"
import { reach, span, type Patch } from "./jobs.ts"
import type { Messages } from "./tool.ts"

/** The pixels around the point, large enough to tell apart, with a line around the picked one. */
const Magnifier = ({ patch }: { patch: Patch }) => {
  const canvas = useRef<HTMLCanvasElement>(null)

  useLayoutEffect(() => {
    const pixels = new ImageData(patch.data, span, span)
    canvas.current?.getContext("2d")?.putImageData(pixels, 0, 0)
  }, [patch])

  const cell = `${100 / span}%`
  const start = `${(100 * reach) / span}%`
  return (
    <span aria-hidden="true" className="relative block size-33 shrink-0 border border-ink">
      <canvas
        ref={canvas}
        width={span}
        height={span}
        className={cn(checkered, "block size-full [image-rendering:pixelated]")}
      />
      <span
        className="absolute ring-4 ring-surface outline-2 outline-ink"
        style={{ left: start, top: start, width: cell, height: cell }}
      />
    </span>
  )
}

type Props = {
  messages: Messages["color"]
  patch: Patch
  color: Color
  onCopy: (code: string) => void
}

const names = Object.keys(codes) as Code[]

/** The picked color, up close and in each way to write it. */
export const Picked = ({ messages, patch, color, onCopy }: Props) => {
  const id = useId()
  return (
    <section
      aria-label={messages.label}
      className="flex flex-col gap-3 sm:flex-row sm:items-stretch sm:gap-5"
    >
      <div className="flex gap-3">
        <Magnifier patch={patch} />
        <span aria-hidden="true" className={cn(checkered, "block min-w-24 grow border border-ink")}>
          <span
            data-color
            className="block size-full forced-color-adjust-none"
            style={{ backgroundColor: codes.rgb(color) }}
          />
        </span>
      </div>
      <dl className="flex min-w-0 grow flex-col justify-between gap-1">
        {names.map((name) => {
          const code = codes[name](color)
          return (
            <div key={name} className="flex min-h-11 items-center gap-3">
              <dt className="w-10 shrink-0 text-sm text-muted">{messages.names[name]}</dt>
              <dd id={`${id}-${name}`} className="min-w-0 grow font-mono select-all">
                {code}
              </dd>
              <dd>
                <Button
                  variant="outline"
                  className="px-4"
                  aria-label={format(messages.copyCode, { code: messages.names[name] })}
                  aria-describedby={`${id}-${name}`}
                  onClick={() => onCopy(code)}
                >
                  {messages.copy}
                </Button>
              </dd>
            </div>
          )
        })}
      </dl>
    </section>
  )
}
