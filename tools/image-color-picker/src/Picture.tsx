import { Field, Input } from "@trustytoolkit/design-system/field"
import { cn } from "@trustytoolkit/utils/cn"
import { format } from "@trustytoolkit/utils/i18n"
import { useId, useLayoutEffect, useRef, type PointerEvent } from "react"

import { checkered } from "./checkered.ts"
import type { Opened } from "./jobs.ts"
import { pixelAt, step, type Point } from "./point.ts"
import type { Draft, Side } from "./state.ts"
import type { Messages } from "./tool.ts"

type Props = {
  messages: Messages["picture"]
  /** The file's name, for people who can't see the picture. */
  name: string
  picture: Opened
  point: Point
  /** `aloud` if a screen reader should say where the point went. */
  onMove: (point: Point, aloud: boolean) => void
}

/** The middle of a pixel, as a share of the picture. */
const middle = (value: number, length: number) => `${((value + 0.5) / length) * 100}%`

/** The picture, with a mark on the pixel whose color is picked. */
export const Picture = ({ messages, name, picture, point, onMove }: Props) => {
  const { width, height, preview } = picture
  const canvas = useRef<HTMLCanvasElement>(null)
  const hint = useId()

  useLayoutEffect(() => {
    canvas.current?.getContext("2d")?.drawImage(preview, 0, 0)
  }, [preview])

  const follow = ({ clientX, clientY, currentTarget }: PointerEvent) => {
    const box = currentTarget.getBoundingClientRect()
    const left = ((clientX - box.left) / box.width) * width
    const top = ((clientY - box.top) / box.height) * height
    onMove(pixelAt({ left, top }, picture), false)
  }

  return (
    <div className="flex flex-col gap-3">
      <div
        className="relative mx-auto select-none"
        style={{
          aspectRatio: `${width} / ${height}`,
          // As wide as there is room for, but low enough to see the color above it as well.
          width: `min(100%, ${(50 * width) / height}svh)`,
        }}
      >
        <canvas
          ref={canvas}
          width={preview.width}
          height={preview.height}
          // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role
          role="img"
          aria-label={format(messages.label, { file: name })}
          className={cn(checkered, "block size-full")}
        />
        <button
          type="button"
          aria-label={messages.point}
          aria-describedby={hint}
          onKeyDown={(event) => {
            const next = step(point, event, picture)
            if (next === undefined) return
            event.preventDefault()
            onMove(next, true)
          }}
          onPointerDown={(event) => {
            if (event.button !== 0 || !event.isPrimary) return
            // Safari doesn't give focus to a button that is clicked.
            event.currentTarget.focus({ preventScroll: true })
            event.currentTarget.setPointerCapture(event.pointerId)
            follow(event)
          }}
          onPointerMove={(event) => {
            const held = (event.buttons & 1) === 1
            if (held && event.currentTarget.hasPointerCapture(event.pointerId)) follow(event)
          }}
          className="group absolute inset-0 cursor-crosshair touch-none focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          <span
            data-mark
            className="absolute size-5 -translate-1/2 rounded-full border-2 border-surface outline-2 outline-ink"
            style={{ left: middle(point.left, width), top: middle(point.top, height) }}
          />
        </button>
      </div>
      <p id={hint} className="text-center text-sm text-muted">
        {messages.hint}
      </p>
    </div>
  )
}

type PlaceProps = {
  messages: Messages["picture"]
  picture: Opened
  point: Point
  draft: Draft | undefined
  /** Whether what is typed isn't a pixel. */
  unclear: boolean
  onType: (draft: Draft) => void
  onLeave: () => void
}

const sides: { side: Side; length: "width" | "height" }[] = [
  { side: "left", length: "width" },
  { side: "top", length: "height" },
]

/** The point as two numbers, for one exact pixel and for people who can't press on the picture. */
export const Place = ({
  messages,
  picture,
  point,
  draft,
  unclear,
  onType,
  onLeave,
}: PlaceProps) => (
  <div className="grid grid-cols-2 gap-3">
    {sides.map(({ side, length }) => {
      const typed = draft?.side === side ? draft.text : undefined
      return (
        <Field
          key={side}
          label={messages[side]}
          error={format(messages.error, { most: picture[length] - 1 })}
          invalid={typed !== undefined && unclear}
          className="min-w-0"
        >
          <Input
            inputMode="numeric"
            autoComplete="off"
            value={typed ?? String(point[side])}
            onChange={({ target }) => onType({ side, text: target.value })}
            onBlur={onLeave}
          />
        </Field>
      )
    })}
  </div>
)
