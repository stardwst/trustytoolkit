import { useRef, type KeyboardEvent, type PointerEvent } from "react"

import type { Box, Point } from "./art.ts"
import { Drawing } from "./Drawing.tsx"
import { Icon } from "./Icon.tsx"
import { move, resize, type Sheet } from "./placement.ts"
import type { Mark } from "./state.ts"

type Props = {
  mark: Mark
  sheet: Sheet
  name: string
  removeLabel: string
  /** The id of the text that explains the keys. */
  hint: string
  selected: boolean
  /** How many points of the page one pixel of the screen covers. */
  scale: () => number
  /** Takes over focus when the mark has just been added. */
  onMount: (button: HTMLButtonElement) => void
  onSelect: () => void
  onChange: (box: Box) => void
  /** After a change with the keyboard, which can't be followed with the eyes by everyone. */
  onSettle: (box: Box) => void
  onRemove: () => void
}

const step = 2
const leap = 20

const directions: Partial<Record<string, Point>> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
}

const factors: Partial<Record<string, number>> = { "+": 1.1, "=": 1.1, "-": 1 / 1.1 }

const share = (value: number, whole: number) => `${(value / whole) * 100}%`

/** Follows a pointer from where it was put down. `act` gets how far it has gone, on the page. */
const useDrag = (box: Box, scale: () => number, act: (start: Box, by: Point) => void) => {
  const drag = useRef<{ x: number; y: number; box: Box }>(null)

  return {
    onPointerDown: (event: PointerEvent) => {
      if (event.button !== 0) return
      event.currentTarget.setPointerCapture(event.pointerId)
      drag.current = { x: event.clientX, y: event.clientY, box }
    },
    onPointerMove: ({ clientX, clientY }: PointerEvent) => {
      if (drag.current === null) return
      const { x, y, box: start } = drag.current
      if (clientX === x && clientY === y) return
      act(start, [(clientX - x) * scale(), (clientY - y) * scale()])
    },
    onLostPointerCapture: () => {
      drag.current = null
    },
  }
}

/** A signature or a date on the page, to drag around, resize at its corner, and remove. */
export const MarkView = ({
  mark: { art, box },
  sheet,
  name,
  removeLabel,
  hint,
  selected,
  scale,
  onMount,
  onSelect,
  onChange,
  onSettle,
  onRemove,
}: Props) => {
  const moving = useDrag(box, scale, (start, by) => onChange(move(start, by, sheet)))
  const resizing = useDrag(box, scale, (start, [x]) =>
    onChange(resize(start, start.width + x, sheet)),
  )

  const press = (event: KeyboardEvent) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return
    if (event.key === "Delete" || event.key === "Backspace") {
      event.preventDefault()
      onRemove()
      return
    }
    const direction = directions[event.key]
    const factor = factors[event.key]
    if (direction === undefined && factor === undefined) return
    event.preventDefault()
    const by = event.shiftKey ? leap : step
    const next =
      direction === undefined
        ? resize(box, box.width * (factor ?? 1), sheet)
        : move(box, [direction[0] * by, direction[1] * by], sheet)
    onChange(next)
    onSettle(next)
  }

  return (
    <div
      className="absolute"
      style={{
        left: share(box.left, sheet.width),
        top: share(box.top, sheet.height),
        width: share(box.width, sheet.width),
        height: share(box.height, sheet.height),
      }}
    >
      <button
        ref={(button) => {
          if (button) onMount(button)
        }}
        type="button"
        aria-label={name}
        aria-pressed={selected}
        aria-describedby={hint}
        onKeyDown={press}
        onFocus={onSelect}
        onClick={onSelect}
        {...moving}
        onPointerDown={(event) => {
          // Safari doesn't give focus to a button that is clicked.
          event.currentTarget.focus({ preventScroll: true })
          onSelect()
          moving.onPointerDown(event)
        }}
        className={
          // Bigger than what it shows, so that a finger can pick up a small date.
          `absolute -inset-2 cursor-move touch-none scroll-my-32 p-2 ${selected ? "outline-2 outline-accent outline-dashed" : "hover:outline-1 hover:outline-accent hover:outline-dashed"}`
        }
      >
        <Drawing art={art} box={art.box} className="pointer-events-none size-full" />
      </button>
      {selected && (
        <>
          <button
            type="button"
            aria-label={removeLabel}
            onClick={onRemove}
            className="absolute bottom-full left-full mb-2 -ml-6 flex size-8 cursor-pointer items-center justify-center border border-accent bg-surface text-accent"
          >
            <Icon name="remove" />
          </button>
          {/* The buttons below the page do the same for people who can't drag. */}
          <span
            aria-hidden="true"
            data-resize
            {...resizing}
            className="absolute top-full left-full -mt-2.5 -ml-2.5 flex size-8 cursor-nwse-resize touch-none items-center justify-center"
          >
            <span className="size-3.5 border border-surface bg-accent" />
          </span>
        </>
      )}
    </div>
  )
}
