import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react"

import type { Sheet } from "./placement.ts"
import type { Viewer } from "./viewer.ts"

type Props = {
  ref: RefObject<HTMLDivElement | null>
  viewer: Viewer
  /** Counted from 0. */
  page: number
  sheet: Sheet | undefined
  name: string
  failure: string
  onLeave: () => void
  children: ReactNode
}

/** A sheet of A4, until the page's own size is known. */
const usual = { width: 210, height: 297 }

/** One page, as it is in the PDF, with what is added to it on top. */
export const PageView = ({ ref, viewer, page, sheet, name, failure, onLeave, children }: Props) => {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    if (canvas.current === null) return undefined
    const controller = new AbortController()
    const { signal } = controller
    viewer.draw(page, canvas.current, signal).catch(() => signal.aborted || setFailed(true))
    return () => controller.abort()
  }, [viewer, page])

  const { width, height } = sheet ?? usual

  return (
    <div
      ref={ref}
      onPointerDown={({ target }) => {
        if (target === canvas.current) onLeave()
      }}
      className="relative w-full border border-line bg-surface"
      style={{ aspectRatio: `${width} / ${height}` }}
    >
      <canvas
        ref={canvas}
        // A canvas has no role of its own, so a screen reader would skip its name.
        // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role
        role="img"
        aria-label={name}
        className="absolute inset-0 size-full"
      />
      {failed && (
        <p className="absolute inset-0 flex items-center justify-center p-5 text-muted">
          {failure}
        </p>
      )}
      {children}
    </div>
  )
}
