import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from "react"

import { gapAt, type Point } from "./gap.ts"

/** Moving less than this is a click by an unsteady hand. */
const threshold = 6
/** How near to an edge the pages start to scroll, and how far they do in a frame at most. */
const edge = 56
const fastest = 18

/** Marks what a finger can drag a page by. Anywhere else, it scrolls. */
export const handle = { "data-handle": "" }

export type Drag = {
  page: number
  /** How many pages are in front of where it would go. */
  gap: number
  /** The page's picture, if it has been drawn. */
  picture: string | undefined
}

type Options = {
  list: RefObject<HTMLElement | null>
  scroller: RefObject<HTMLElement | null>
  /** Follows the pointer. */
  ghost: RefObject<HTMLElement | null>
  onDrop: (page: number, gap: number) => void
}

/** How far to scroll now, as the pointer is near an edge or beyond it. */
const scrollBy = (scroller: HTMLElement, { y }: Point): number => {
  const { top, bottom } = scroller.getBoundingClientRect()
  const before = Math.max(0, top + edge - y)
  const after = Math.max(0, y - bottom + edge)
  return Math.round((Math.min(after, edge) - Math.min(before, edge)) * (fastest / edge))
}

const stop = (event: MouseEvent) => {
  event.preventDefault()
  event.stopPropagation()
}

/** A click follows when the pointer is let go, and would choose the page. */
const swallowClick = () => {
  addEventListener("click", stop, { capture: true, once: true })
  setTimeout(() => removeEventListener("click", stop, { capture: true }))
}

/** Lets people drag a page of a list to another place, with a mouse, a pen or a finger. */
export const useDrag = ({ list, scroller, ghost, onDrop }: Options) => {
  const [drag, setDrag] = useState<Drag>()
  const listening = useRef<AbortController>(null)
  const drop = useRef(onDrop)
  useEffect(() => {
    drop.current = onDrop
  })
  useEffect(() => () => listening.current?.abort(), [])

  const start = useCallback(
    (event: ReactPointerEvent<HTMLElement>, page: number) => {
      const { target, pointerId, pointerType, isPrimary, button, currentTarget: tile } = event
      if (!isPrimary || button !== 0) return
      const isByHandle = target instanceof Element && target.closest("[data-handle]") !== null
      if (pointerType === "touch" && !isByHandle) return

      const from: Point = { x: event.clientX, y: event.clientY }
      let point = from
      let step: "waiting" | "dragging" | "given up" = "waiting"
      let gap = 0
      let frame = 0
      listening.current?.abort()
      const controller = new AbortController()
      listening.current = controller
      const { signal } = controller
      signal.addEventListener("abort", () => {
        cancelAnimationFrame(frame)
        setDrag(undefined)
      })

      const look = () => {
        if (list.current === null || scroller.current === null) return
        scroller.current.scrollTop += scrollBy(scroller.current, point)
        const boxes = [...list.current.children].map((child) => child.getBoundingClientRect())
        gap = gapAt(boxes, point, getComputedStyle(list.current).direction === "rtl")
        const picture = tile.querySelector("img")?.src
        setDrag((last) => (last?.gap === gap ? last : { page, gap, picture }))
        if (ghost.current) ghost.current.style.translate = `${point.x}px ${point.y}px`
        frame = requestAnimationFrame(look)
      }

      const on = <Name extends "pointermove" | "pointerup" | "pointercancel">(
        name: Name,
        react: () => void,
      ) =>
        addEventListener(
          name,
          (next) => {
            if (next.pointerId !== pointerId) return
            point = { x: next.clientX, y: next.clientY }
            react()
          },
          { signal },
        )

      on("pointermove", () => {
        if (step !== "waiting") return
        if (Math.hypot(point.x - from.x, point.y - from.y) < threshold) return
        step = "dragging"
        look()
      })
      on("pointerup", () => {
        if (step !== "waiting") swallowClick()
        controller.abort()
        if (step === "dragging") drop.current(page, gap)
      })
      on("pointercancel", () => controller.abort())
      addEventListener(
        "keydown",
        (pressed) => {
          if (pressed.key !== "Escape" || step !== "dragging") return
          pressed.preventDefault()
          // The pointer is still held, and what it does when it is let go is no click either.
          step = "given up"
          cancelAnimationFrame(frame)
          setDrag(undefined)
        },
        { signal },
      )
    },
    [list, scroller, ghost],
  )

  return { drag, start }
}
