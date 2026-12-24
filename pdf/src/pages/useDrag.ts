import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from "react"

import { gapAt, type Box, type Point } from "./gap.ts"

/** Moving less than this is a click by an unsteady hand. */
const threshold = 6
/** How near to an edge the pages start to scroll, and how far they do in a millisecond at most. */
const edge = 56
const fastest = 1.1
/**
 * The longest that counts in one go, so that pages don't jump far after the browser was busy. A slow
 * device may draw only a few times a second, and scrolls as fast as others.
 */
const longest = 250

/** Marks what a finger can drag a page by. Anywhere else, it scrolls. */
export const handle = { "data-handle": "" }

export type Drag = {
  page: number
  /** How many pages are in front of where it would go. Outside of the list, it goes nowhere. */
  gap: number | undefined
  /** The page's picture, if it has been drawn. */
  picture: string | undefined
}

type Options = {
  list: RefObject<HTMLElement | null>
  scroller: RefObject<HTMLElement | null>
  /** Follows the pointer. */
  ghost: RefObject<HTMLElement | null>
  onDrop: (page: number, gap: number) => void
  /** The page was let go outside of the list. */
  onReturn: () => void
}

/** The part of the list that is on the screen. */
const viewOf = (scroller: HTMLElement): Box => {
  const { left, right, top, bottom } = scroller.getBoundingClientRect()
  const { clientHeight } = document.documentElement
  return { left, right, top: Math.max(0, top), bottom: Math.min(bottom, clientHeight) }
}

const isIn = ({ left, right, top, bottom }: Box, { x, y }: Point): boolean =>
  x >= left && x <= right && y >= top && y <= bottom

/** How far to scroll after some milliseconds, as the pointer is near an edge or beyond it. */
const distanceFor = ({ top, bottom }: Box, { y }: Point, time: number): number => {
  const before = Math.max(0, top + edge - y)
  const after = Math.max(0, y - bottom + edge)
  const share = (Math.min(after, edge) - Math.min(before, edge)) / edge
  return Math.round(share * fastest * Math.min(time, longest))
}

/** Scrolls the window until the list's edge is in it, and no further, and then the list. */
const scroll = (scroller: HTMLElement, distance: number): void => {
  if (distance === 0) return
  const box = scroller.getBoundingClientRect()
  const hidden = distance < 0 ? -box.top : box.bottom - document.documentElement.clientHeight
  const before = scrollY
  if (hidden > 0) {
    const top = Math.sign(distance) * Math.min(Math.abs(distance), hidden)
    window.scrollBy({ top, behavior: "instant" })
  }
  if (scrollY === before) scroller.scrollBy({ top: distance, behavior: "instant" })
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
export const useDrag = ({ list, scroller, ghost, onDrop, onReturn }: Options) => {
  const [drag, setDrag] = useState<Drag>()
  const listening = useRef<AbortController>(null)
  const latest = useRef({ onDrop, onReturn })
  useEffect(() => {
    latest.current = { onDrop, onReturn }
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
      let gap: number | undefined
      let frame = 0
      let last = performance.now()
      listening.current?.abort()
      const controller = new AbortController()
      listening.current = controller
      const { signal } = controller
      signal.addEventListener("abort", () => {
        cancelAnimationFrame(frame)
        setDrag(undefined)
      })

      const findGap = () => {
        if (list.current === null || scroller.current === null) return
        gap = undefined
        if (!isIn(viewOf(scroller.current), point)) return
        const boxes = [...list.current.children].map((child) => child.getBoundingClientRect())
        gap = gapAt(boxes, point, getComputedStyle(list.current).direction === "rtl")
      }

      const look = () => {
        if (scroller.current === null) return
        const now = performance.now()
        scroll(scroller.current, distanceFor(viewOf(scroller.current), point, now - last))
        last = now
        findGap()
        const picture = tile.querySelector("img")?.src
        setDrag((before) => (before && before.gap === gap ? before : { page, gap, picture }))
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
        last = performance.now()
        look()
      })
      on("pointerup", () => {
        if (step !== "waiting") swallowClick()
        controller.abort()
        if (step !== "dragging") return
        // The pointer may have moved since the last frame.
        findGap()
        if (gap === undefined) latest.current.onReturn()
        else latest.current.onDrop(page, gap)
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
