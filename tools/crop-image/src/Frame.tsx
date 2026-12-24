import type { Size } from "@trustytoolkit/image/pixels"
import { cn } from "@trustytoolkit/utils/cn"
import { format } from "@trustytoolkit/utils/i18n"
import {
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from "react"

import { isSame, move, pull, stepOf, type Area, type Handle, type Point } from "./frame.ts"
import type { Messages } from "./tool.ts"

type Props = {
  messages: Messages["frame"]
  /** The picture's name, for people who can't see it. */
  name: string
  /** The size of the picture itself. `preview` may be smaller. */
  picture: Size
  preview: ImageBitmap
  area: Area
  proportions: Size | undefined
  onChange: (area: Area) => void
}

const share = (value: number, whole: number) => `${(value / whole) * 100}%`

/** Follows a pointer from where it was put down. `act` gets how far it has gone, in the picture. */
const useDrag = (area: Area, scale: () => number, act: (start: Area, by: Point) => void) => {
  const drag = useRef<{ x: number; y: number; area: Area; watch: AbortController }>(null)
  const end = () => {
    drag.current?.watch.abort()
    drag.current = null
  }

  return {
    onPointerDown: (event: PointerEvent<HTMLElement>) => {
      if (event.button !== 0 || !event.isPrimary) return
      event.currentTarget.setPointerCapture(event.pointerId)
      end()
      const watch = new AbortController()
      drag.current = { x: event.clientX, y: event.clientY, area, watch }
      const undo = () => {
        end()
        act(area, { x: 0, y: 0 })
      }
      // With a second finger, a person wants to zoom and not to drag.
      addEventListener("pointerdown", (other) => other.isPrimary || undo(), {
        signal: watch.signal,
      })
    },
    onPointerMove: ({ clientX, clientY, isPrimary, buttons }: PointerEvent) => {
      if (drag.current === null || !isPrimary) return
      // It was let go where the page couldn't see it.
      if (buttons === 0) {
        end()
        return
      }
      const { x, y, area: start } = drag.current
      if (clientX === x && clientY === y) return
      act(start, { x: (clientX - x) * scale(), y: (clientY - y) * scale() })
    },
    onLostPointerCapture: end,
  }
}

type GripProps = {
  area: Area
  scale: () => number
  onPull: (start: Area, handle: Handle, by: Point) => void
}

const edges = [
  { name: "left", handle: { x: -1, y: 0 }, place: "inset-y-0 -left-3 w-6 cursor-ew-resize" },
  { name: "right", handle: { x: 1, y: 0 }, place: "inset-y-0 -right-3 w-6 cursor-ew-resize" },
  { name: "top", handle: { x: 0, y: -1 }, place: "inset-x-0 -top-3 h-6 cursor-ns-resize" },
  { name: "bottom", handle: { x: 0, y: 1 }, place: "inset-x-0 -bottom-3 h-6 cursor-ns-resize" },
] as const

type Edge = (typeof edges)[number]

const corners = [
  { handle: { x: -1, y: -1 }, place: "-top-5 -left-5 cursor-nwse-resize" },
  { handle: { x: 1, y: -1 }, place: "-top-5 -right-5 cursor-nesw-resize" },
  { handle: { x: -1, y: 1 }, place: "-bottom-5 -left-5 cursor-nesw-resize" },
  { handle: { x: 1, y: 1 }, place: "-right-5 -bottom-5 cursor-nwse-resize" },
] as const

/** Where an edge is, counted from the left or the top as the numbers beside the picture are. */
const positionOf = (name: Edge["name"], { left, top, width, height }: Area): number =>
  ({ left, right: left + width, top, bottom: top + height })[name]

const EdgeGrip = ({
  edge: { name, handle, place },
  messages,
  picture,
  hint,
  area,
  scale,
  onPull,
  onNudge,
}: GripProps & {
  edge: Edge
  /** For a key, which says so when it can't move the edge. */
  onNudge: (handle: Handle, by: Point) => void
  messages: Messages["frame"]
  picture: Size
  /** The id of the text that explains the keys. */
  hint: string
}) => {
  const drag = useDrag(area, scale, (start, by) => onPull(start, handle, by))
  const value = positionOf(name, area)
  const upright = handle.x === 0
  const most = upright ? picture.height : picture.width

  return (
    <span
      data-edge={name}
      {...drag}
      className={cn("absolute flex touch-none items-center justify-center", place)}
    >
      {/* A real slider, as the screen readers of phones can only move one of those. */}
      <input
        type="range"
        min={0}
        max={most}
        value={value}
        aria-label={messages.edges[name]}
        aria-valuetext={format(messages.position, { value, most })}
        aria-describedby={hint}
        onKeyDown={(event) => {
          // An arrow moves the edge the way it points. The browser would let up add to `top`.
          const by = stepOf(event, scale(), upright ? most : undefined)
          if (by === undefined) return
          event.preventDefault()
          if (upright ? by.y !== 0 : by.x !== 0) onNudge(handle, by)
        }}
        onChange={({ target }) => {
          const by = Number(target.value) - value
          onPull(area, handle, upright ? { x: 0, y: by } : { x: by, y: 0 })
        }}
        className="peer pointer-events-none absolute inset-0 m-0 size-full appearance-none opacity-0"
      />
      <span
        className={cn(
          "border border-accent bg-surface outline-accent peer-focus-visible:bg-accent peer-focus-visible:ring-2 peer-focus-visible:ring-surface peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2",
          upright ? "h-2 w-7 max-w-1/3" : "h-7 max-h-1/3 w-2",
        )}
      />
    </span>
  )
}

/** For pointers only. The two edges that meet there do the same. */
const CornerGrip = ({
  corner: { handle, place },
  area,
  scale,
  onPull,
}: GripProps & { corner: (typeof corners)[number] }) => (
  <span
    aria-hidden="true"
    data-corner={`${handle.y === -1 ? "top" : "bottom"}-${handle.x === -1 ? "left" : "right"}`}
    {...useDrag(area, scale, (start, by) => onPull(start, handle, by))}
    className={cn("absolute flex size-10 touch-none items-center justify-center", place)}
  >
    <span className="size-3.5 border border-surface bg-accent" />
  </span>
)

/** Lines at each third, which help to place what matters in a picture. */
const Thirds = () => (
  <span aria-hidden="true" className="pointer-events-none absolute inset-0">
    <span className="absolute inset-y-0 left-1/3 border-l border-surface/50" />
    <span className="absolute inset-y-0 left-2/3 border-l border-surface/50" />
    <span className="absolute inset-x-0 top-1/3 border-t border-surface/50" />
    <span className="absolute inset-x-0 top-2/3 border-t border-surface/50" />
  </span>
)

const Picture = ({ preview, label }: { preview: ImageBitmap; label: string }) => {
  const canvas = useRef<HTMLCanvasElement>(null)
  useLayoutEffect(() => {
    canvas.current?.getContext("2d")?.drawImage(preview, 0, 0)
  }, [preview])

  return (
    <canvas
      ref={canvas}
      width={preview.width}
      height={preview.height}
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role
      role="img"
      aria-label={label}
      // The squares show through where the picture is transparent.
      className="block size-full bg-[repeating-conic-gradient(#d5e3e1_0_25%,#fff_0_50%)] bg-size-[16px_16px]"
    />
  )
}

/** A picture with a frame to move and to resize, by mouse, touch and keyboard. */
export const Frame = ({ messages, name, picture, preview, area, proportions, onChange }: Props) => {
  const stage = useRef<HTMLDivElement>(null)
  const hint = useId()
  const [said, setSaid] = useState("")
  const box = {
    left: share(area.left, picture.width),
    top: share(area.top, picture.height),
    width: share(area.width, picture.width),
    height: share(area.height, picture.height),
  }

  /** How many pixels of the picture one on the screen shows. */
  const scale = () => picture.width / (stage.current?.clientWidth || picture.width)
  const onPull = (start: Area, handle: Handle, by: Point) =>
    onChange(pull(start, handle, by, picture, proportions))
  const moving = useDrag(area, scale, (start, by) => onChange(move(start, by, picture)))

  /** The same words twice wouldn't be read out again, so every other time they end with a space. */
  const refuse = () => setSaid((last) => (last === messages.stop ? `${last}\u00a0` : messages.stop))
  const onNudge = (handle: Handle, by: Point) => {
    const next = pull(area, handle, by, picture, proportions)
    if (isSame(next, area)) {
      refuse()
      return
    }
    setSaid("")
    onChange(next)
  }

  const press = (event: KeyboardEvent) => {
    const by = stepOf(event, scale())
    if (by === undefined) return
    event.preventDefault()
    const next = move(area, by, picture)
    if (isSame(next, area)) {
      refuse()
      return
    }
    onChange(next)
    setSaid(format(messages.moved, { left: next.left, top: next.top }))
  }

  return (
    <fieldset aria-label={messages.label} className="flex min-w-0 flex-col gap-4">
      <div
        ref={stage}
        className="relative mx-auto select-none"
        style={{
          aspectRatio: `${picture.width} / ${picture.height}`,
          // As wide as there is room for, but never so high that it doesn't fit the screen.
          width: `min(100%, ${(60 * picture.width) / picture.height}svh)`,
        }}
      >
        <Picture preview={preview} label={format(messages.picture, { file: name })} />
        <span aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
          <span
            className="absolute shadow-[0_0_0_200vmax_rgb(6_47_55/0.6)] forced-color-adjust-none"
            style={box}
          />
        </span>
        <div className="absolute" style={box}>
          <button
            type="button"
            aria-label={messages.move}
            aria-describedby={hint}
            onKeyDown={press}
            {...moving}
            onPointerDown={(event) => {
              // Safari doesn't give focus to a button that is clicked.
              event.currentTarget.focus({ preventScroll: true })
              moving.onPointerDown(event)
            }}
            className="absolute inset-0 cursor-move touch-none border-2 border-surface outline-1 outline-offset-0 outline-ink focus-visible:outline-4 focus-visible:outline-accent"
          >
            <Thirds />
          </button>
          {edges.map((edge) => (
            <EdgeGrip
              key={edge.name}
              {...{ edge, messages, picture, hint, area, scale, onPull, onNudge }}
            />
          ))}
          {corners.map((corner) => (
            <CornerGrip key={corner.place} {...{ corner, area, scale, onPull }} />
          ))}
        </div>
      </div>
      <p id={hint} className="text-center text-sm text-muted">
        {messages.hint}
      </p>
      <output className="sr-only">{said}</output>
    </fieldset>
  )
}
