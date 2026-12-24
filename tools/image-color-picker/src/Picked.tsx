import { Button } from "@trustytoolkit/design-system/button"
import { Status } from "@trustytoolkit/design-system/workspace"
import type { Size } from "@trustytoolkit/image/pixels"
import { cn } from "@trustytoolkit/utils/cn"
import { format } from "@trustytoolkit/utils/i18n"
import { useId, useLayoutEffect, useRef } from "react"

import { checkered, hatched } from "./checkered.ts"
import { codes, type Code, type Color } from "./color.ts"
import { reach, span, type Patch } from "./jobs.ts"
import type { Messages } from "./tool.ts"

/** The width or height of so many pixels in the magnifier. */
const share = (cells: number) => `${(100 * cells) / span}%`

/** The pixels around the point, large enough to tell apart, with a line around the picked one. */
const Magnifier = ({ patch, picture }: { patch: Patch; picture: Size }) => {
  const canvas = useRef<HTMLCanvasElement>(null)

  useLayoutEffect(() => {
    const pixels = new ImageData(patch.data, span, span)
    canvas.current?.getContext("2d")?.putImageData(pixels, 0, 0)
  }, [patch])

  // How much of what it shows is beside the picture.
  const beside = {
    left: share(Math.max(0, reach - patch.left)),
    top: share(Math.max(0, reach - patch.top)),
    right: share(Math.max(0, patch.left + reach + 1 - picture.width)),
    bottom: share(Math.max(0, patch.top + reach + 1 - picture.height)),
  }
  return (
    <span
      aria-hidden="true"
      className={cn(
        hatched,
        "relative block aspect-square w-35 max-w-full shrink-0 border border-ink",
      )}
    >
      <span className={cn(checkered, "absolute")} style={beside} />
      <canvas
        ref={canvas}
        width={span}
        height={span}
        className="relative block size-full [image-rendering:pixelated]"
      />
      <span
        className="absolute ring-4 ring-surface outline-2 outline-ink"
        style={{ left: share(reach), top: share(reach), width: share(1), height: share(1) }}
      />
    </span>
  )
}

type Props = {
  messages: Messages["color"]
  picture: Size
  patch: Patch
  color: Color
  /** What was copied last. */
  copied: string | undefined
  /** Whether the browser didn't let the last code be copied. */
  failed: boolean
  onCopy: (code: string) => void
}

const names = Object.keys(codes) as Code[]

/** The picked color, up close and in each way to write it. */
export const Picked = ({ messages, picture, patch, color, copied, failed, onCopy }: Props) => {
  const id = useId()
  return (
    <section aria-label={messages.label} className="@container flex flex-col gap-3">
      <div className="flex flex-col gap-3 @min-[34rem]:flex-row @min-[34rem]:items-stretch @min-[34rem]:gap-5">
        <div className="flex flex-wrap gap-3">
          <Magnifier patch={patch} picture={picture} />
          <span
            aria-hidden="true"
            className={cn(checkered, "block min-h-11 min-w-24 grow border border-ink")}
          >
            <span
              data-color
              className="block size-full min-h-11"
              style={{ backgroundColor: codes.rgb(color) }}
            />
          </span>
        </div>
        {/* With large text there isn't room for a code beside its name and button, so it goes below them. */}
        <div className="@container flex min-w-0 grow basis-0 flex-col">
          <dl className="flex grow flex-col justify-between gap-1">
            {names.map((name) => {
              const code = codes[name](color)
              const label = code === copied ? messages.copied : messages.copyCode
              return (
                // High enough for two lines of a long code, so that the image below never moves.
                <div
                  key={name}
                  className="grid h-11 grid-cols-[2.5rem_minmax(0,1fr)_auto] items-center gap-x-3 @max-[16rem]:h-auto @max-[16rem]:grid-cols-[minmax(0,1fr)_auto]"
                >
                  <dt className="text-sm text-muted">{messages.names[name]}</dt>
                  <dd
                    id={`${id}-${name}`}
                    className="font-mono text-sm wrap-anywhere select-all @max-[16rem]:order-last @max-[16rem]:col-span-full @max-[16rem]:min-h-10"
                  >
                    {code}
                  </dd>
                  <dd>
                    <Button
                      variant="outline"
                      className="min-w-24 px-4"
                      aria-label={format(label, { code: messages.names[name] })}
                      aria-describedby={`${id}-${name}`}
                      onClick={() => onCopy(code)}
                    >
                      {code === copied ? messages.done : messages.copy}
                    </Button>
                  </dd>
                </div>
              )
            })}
          </dl>
        </div>
      </div>
      {/* It stays when another color is picked, as the image would jump under the finger. */}
      <Status>{failed && messages.failed}</Status>
    </section>
  )
}
