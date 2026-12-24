import { Button } from "@trustytoolkit/design-system/button"
import { cn } from "@trustytoolkit/utils/cn"
import { Unloaded } from "@trustytoolkit/utils/worker"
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
  name: string
  messages: Messages["page"]
  onLeave: () => void
  /** Opens the file anew, once something for its page didn't load. */
  onRetry: () => void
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
  name,
  messages,
  onLeave,
  onRetry,
  children,
}: Props) => {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [failure, setFailure] = useState<{ viewer: Viewer; problem: "failed" | "unloaded" }>()
  // A file that was opened anew gets another try.
  const problem = failure?.viewer === viewer ? failure.problem : undefined

  useEffect(() => {
    if (canvas.current === null) return undefined
    const controller = new AbortController()
    const { signal } = controller
    viewer.draw(page, canvas.current, signal).catch((error: unknown) => {
      if (signal.aborted) return
      setFailure({ viewer, problem: error instanceof Unloaded ? "unloaded" : "failed" })
    })
    return () => controller.abort()
  }, [viewer, page])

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
        className={cn("absolute inset-0 size-full", problem && "invisible")}
      />
      {/* At the top, as the end of a page is often further down than the screen shows. */}
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center gap-4 px-5 py-8 text-center text-muted">
        <output className="empty:hidden">{problem && messages[problem]}</output>
        {problem === "unloaded" && (
          <Button variant="outline" className="pointer-events-auto" onClick={onRetry}>
            {messages.retry}
          </Button>
        )}
      </div>
      {children}
    </div>
  )
}
