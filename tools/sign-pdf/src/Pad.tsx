import { useRef, useState, type PointerEvent } from "react"

import type { Art } from "./art.ts"
import { Drawing } from "./Drawing.tsx"
import { draw, pad, type Stroke } from "./ink.ts"

type Props = {
  label: string
  prompt: string
  /** What is on the pad: what was drawn, or a name that was typed. */
  art: Art | undefined
  /** Whether it was typed. It is then shown in the middle, as big as fits. */
  typed: boolean
  onStart: () => void
  onStroke: (stroke: Stroke) => void
}

const paper = { left: 0, top: 0, ...pad }

/** The typed name's box, with room around it. */
const around = ({ box }: Art) => {
  const margin = box.height * 0.35
  return {
    left: box.left - margin,
    top: box.top - margin,
    width: box.width + margin * 2,
    height: box.height + margin * 2,
  }
}

const read = (event: PointerEvent<HTMLDivElement>): Stroke["points"] => {
  const { left, top, width, height } = event.currentTarget.getBoundingClientRect()
  const { nativeEvent } = event
  // A browser reports several movements at once. All of them together make a smoother line.
  const moves = nativeEvent.getCoalescedEvents?.() ?? []
  return (moves.length > 0 ? moves : [nativeEvent]).map(({ clientX, clientY, pressure }) => [
    ((clientX - left) / width) * pad.width,
    ((clientY - top) / height) * pad.height,
    pressure,
  ])
}

/** Where people draw. A stroke is handed over once it is finished. */
export const Pad = ({ label, prompt, art, typed, onStart, onStroke }: Props) => {
  const [stroke, setStroke] = useState<Stroke>()
  /** The finger that draws. The others, or the palm of the hand, are ignored. */
  const pointer = useRef<number>(null)

  const start = (event: PointerEvent<HTMLDivElement>) => {
    if (pointer.current !== null || event.button !== 0) return
    pointer.current = event.pointerId
    event.currentTarget.setPointerCapture(event.pointerId)
    onStart()
    setStroke({ points: read(event), pressed: event.pointerType === "pen" })
  }

  const go = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerId !== pointer.current) return
    const points = read(event)
    setStroke((last) => last && { ...last, points: [...last.points, ...points] })
  }

  const end = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerId !== pointer.current) return
    pointer.current = null
    if (stroke) onStroke(stroke)
    setStroke(undefined)
  }

  const current = stroke && draw([stroke])
  const paths = [...(art?.paths ?? []), ...(current?.paths ?? [])]

  return (
    <div
      // An `img` can't hold the drawing, or be drawn on.
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role
      role="img"
      aria-label={label}
      onPointerDown={start}
      onPointerMove={go}
      onPointerUp={end}
      onPointerCancel={end}
      className="relative aspect-5/2 w-full cursor-crosshair touch-none border bg-surface select-none"
    >
      <div className="absolute inset-x-[6%] bottom-[24%] border-b border-dashed border-line" />
      {paths.length === 0 && (
        // It goes away with the first touch, which would be lost if it had been on this.
        <span className="pointer-events-none absolute inset-0 flex items-center justify-center text-muted">
          {prompt}
        </span>
      )}
      <Drawing
        art={{ paths }}
        box={typed && art ? around(art) : paper}
        className="pointer-events-none absolute inset-0 size-full"
      />
    </div>
  )
}
