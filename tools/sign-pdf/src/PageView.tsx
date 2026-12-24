import { assets } from "@trustytoolkit/pdf/reader/assets"
import { Missing } from "@trustytoolkit/pdf/reader/library"
import { cn } from "@trustytoolkit/utils/cn"
import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react"

import type { Sheet } from "./placement.ts"
import type { Messages } from "./tool.ts"
import type { Viewer } from "./viewer.ts"

type Props = {
  ref: RefObject<HTMLDivElement | null>
  viewer: Viewer
  /** Counted from 0. */
  page: number
  sheet: Sheet | undefined
  /** The page has waited a while for something, such as a font. */
  isWaiting: boolean
  name: string
  messages: Messages["page"]
  onLeave: () => void
  children: ReactNode
}

/** A sheet of A4, until the page's own size is known. */
const usual = { width: 210, height: 297 }

/** One page, as it is in the PDF, with what is added to it on top. */
export const PageView = ({
  ref,
  viewer,
  page,
  sheet,
  isWaiting,
  name,
  messages,
  onLeave,
  children,
}: Props) => {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [failure, setFailure] = useState<{ viewer: Viewer; error: unknown }>()
  const error = failure?.viewer === viewer ? failure.error : undefined

  useEffect(() => {
    if (canvas.current === null) return undefined
    const controller = new AbortController()
    const { signal } = controller
    const draw = async (target: HTMLCanvasElement): Promise<void> => {
      try {
        await viewer.draw(page, target, signal)
        if (!signal.aborted) setFailure(undefined)
      } catch (reason) {
        if (signal.aborted) return
        setFailure({ viewer, error: reason })
        if (!(reason instanceof Missing) || reason.isUnsupported) return
        await assets.whole()
        if (!signal.aborted) await draw(target)
      }
    }
    void draw(canvas.current)
    return () => controller.abort()
  }, [viewer, page])

  const problem = () => {
    if (error === undefined) return isWaiting ? messages.loading : ""
    if (!(error instanceof Missing)) return messages.failed
    // No button, as pressing it would tell the server that this page needs something.
    return error.isUnsupported ? messages.unsupported : messages.missing
  }

  const { width, height } = sheet ?? usual

  return (
    <div
      ref={ref}
      onPointerDown={({ target }) => {
        if (target === canvas.current || target === ref.current) onLeave()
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
        // Some browsers show an empty canvas as a black page.
        className={cn("absolute inset-0 size-full", error !== undefined && "invisible")}
      />
      {/* At the top, as the end of a page is often further down than the screen shows. */}
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center gap-4 px-5 py-8 text-center text-muted">
        <output className="empty:hidden">{problem()}</output>
      </div>
      {children}
    </div>
  )
}
