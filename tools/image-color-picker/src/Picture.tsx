import { Button } from "@trustytoolkit/design-system/button"
import { Field, Input } from "@trustytoolkit/design-system/field"
import { cn } from "@trustytoolkit/utils/cn"
import { format } from "@trustytoolkit/utils/i18n"
import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type MouseEvent,
  type PointerEvent,
  type RefObject,
} from "react"

import { checkered } from "./checkered.ts"
import type { Opened } from "./jobs.ts"
import { pixelAt, step, type Point } from "./point.ts"
import { shapeOf, short } from "./shape.ts"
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

/** Whether the picture's pixels are larger than those of the screen, so that their edges should show. */
const useEnlarged = (canvas: RefObject<HTMLCanvasElement | null>, width: number): boolean => {
  const [enlarged, setEnlarged] = useState(false)
  useEffect(() => {
    if (canvas.current === null) return
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setEnlarged(entry.contentRect.width * devicePixelRatio > width)
    })
    observer.observe(canvas.current)
    return () => observer.disconnect()
  }, [canvas, width])
  return enlarged
}

const directions = [
  { name: "left", key: "ArrowLeft", turn: "rotate-180" },
  { name: "up", key: "ArrowUp", turn: "-rotate-90" },
  { name: "down", key: "ArrowDown", turn: "rotate-90" },
  { name: "right", key: "ArrowRight", turn: "" },
] as const

type StepsProps = Pick<Props, "picture" | "point" | "onMove"> & {
  messages: Pick<Messages["picture"], "move" | "steps">
}

/** For one exact pixel on a phone, where there are no arrow keys and a finger covers many pixels. */
const Steps = ({ messages, picture, point, onMove }: StepsProps) => (
  <fieldset
    aria-label={messages.move}
    dir="ltr"
    className="hidden min-w-0 flex-wrap justify-center gap-3 [@media(hover:none)]:flex"
  >
    {directions.map(({ name, key, turn }) => (
      <Button
        key={name}
        variant="outline"
        className="size-11 touch-manipulation px-0"
        aria-label={messages.steps[name]}
        onClick={() => onMove(step(point, { key }, picture) ?? point, true)}
      >
        <svg
          aria-hidden="true"
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          className={turn}
        >
          <path d="M4 12h16m-7-7 7 7-7 7" stroke="currentColor" strokeWidth="2" />
        </svg>
      </Button>
    ))}
  </fieldset>
)

const stages = {
  whole: "",
  tall: "w-fit max-h-[50svh] overflow-x-hidden overflow-y-scroll",
  wide: "w-fit max-w-full overflow-x-scroll overflow-y-hidden",
}

/** The picture, with a mark on the pixel whose color is picked. */
export const Picture = ({ messages, name, picture, point, onMove }: Props) => {
  const { width, height, preview } = picture
  const stage = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const hint = useId()
  const enlarged = useEnlarged(canvas, width)
  const shape = shapeOf(picture)
  const isWhole = shape === "whole"
  /** A finger is on a long picture, and may be about to scroll it. */
  const waits = useRef(false)

  useLayoutEffect(() => {
    canvas.current?.getContext("2d")?.drawImage(preview, 0, 0)
  }, [preview])

  // Keys, numbers and main colors can lead to a part of a long picture that isn't in view.
  useLayoutEffect(() => {
    const box = stage.current
    if (box === null || isWhole) return
    const left = ((point.left + 0.5) / width) * box.scrollWidth
    const top = ((point.top + 0.5) / height) * box.scrollHeight
    if (left < box.scrollLeft || left > box.scrollLeft + box.clientWidth)
      box.scrollLeft = left - box.clientWidth / 2
    if (top < box.scrollTop || top > box.scrollTop + box.clientHeight)
      box.scrollTop = top - box.clientHeight / 2
  }, [point, width, height, isWhole])

  const follow = ({ clientX, clientY, currentTarget }: PointerEvent | MouseEvent) => {
    const box = currentTarget.getBoundingClientRect()
    // What a long picture has beyond the part in view can't be meant.
    const view = stage.current?.getBoundingClientRect() ?? box
    const x = Math.min(Math.max(clientX, view.left), view.right)
    const y = Math.min(Math.max(clientY, view.top), view.bottom)
    const left = ((x - box.left) / box.width) * width
    const top = ((y - box.top) / box.height) * height
    onMove(pixelAt({ left, top }, picture), false)
  }

  const inner = {
    whole: { aspectRatio: `${width} / ${height}` },
    tall: { width: short, height: (short * height) / width },
    wide: { width: (short * width) / height, height: short },
  }

  return (
    <div className="flex flex-col gap-3">
      <div
        ref={stage}
        dir="ltr"
        className={cn("mx-auto border", stages[shape])}
        // As wide as there is room for, but low enough to see the color above it as well.
        style={isWhole ? { width: `min(100%, ${(50 * width) / height}svh)` } : undefined}
      >
        <div className="relative select-none" style={inner[shape]}>
          <canvas
            ref={canvas}
            width={preview.width}
            height={preview.height}
            // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role
            role="img"
            aria-label={format(messages.label, { file: name })}
            className={cn(checkered, "block size-full", enlarged && "[image-rendering:pixelated]")}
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
              waits.current = !isWhole && event.pointerType === "touch"
              if (waits.current) return
              event.currentTarget.setPointerCapture(event.pointerId)
              follow(event)
            }}
            onPointerMove={(event) => {
              // The browser captures a finger by itself, also one that is about to scroll.
              const held = (event.buttons & 1) === 1 && !waits.current
              if (held && event.currentTarget.hasPointerCapture(event.pointerId)) follow(event)
            }}
            onClick={(event) => {
              // There is no click after a finger has scrolled.
              if (waits.current) follow(event)
              waits.current = false
            }}
            className={cn(
              "group absolute inset-0 cursor-crosshair focus-visible:outline-4 focus-visible:outline-accent",
              isWhole
                ? "touch-none focus-visible:outline-offset-2"
                : "touch-manipulation focus-visible:-outline-offset-4",
            )}
          >
            <span
              data-mark
              className="absolute size-5 -translate-1/2 rounded-full border-2 border-surface outline-2 outline-ink"
              style={{ left: middle(point.left, width), top: middle(point.top, height) }}
            />
          </button>
        </div>
      </div>
      <Steps {...{ messages, picture, point, onMove }} />
      <p id={hint} className="text-center text-sm text-muted">
        {!isWhole && <span className="block">{messages.scroll}</span>}
        <span className="[@media(hover:none)]:hidden">{messages.hint}</span>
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
