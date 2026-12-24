import { cn } from "@trustytoolkit/utils/cn"
import { Unloaded } from "@trustytoolkit/utils/worker"
import {
  memo,
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent,
  type RefObject,
} from "react"

import { assets } from "../reader/assets.ts"
import { Missing } from "../reader/library.ts"
import type { Previews } from "./previews.ts"
import type { Range } from "./ranges.ts"

/** Whether a mark means that a page is taken, or that it goes. */
export type Tone = "take" | "remove"

type TileProps = {
  page: number
  label: string
  isChosen: boolean
  /** Whether the Tab key leads here. The arrow keys lead to the others. */
  isCurrent: boolean
  /** How far the page is turned to the right, in degrees. */
  angle: number
  tone: Tone
  previews: Previews
  scroller: RefObject<HTMLElement | null>
  onChoose: (page: number, isChosen: boolean, isRange: boolean) => void
  onFocus: (page: number) => void
  onMove: (event: KeyboardEvent<HTMLInputElement>) => void
  /** The page's picture can't be drawn for now, as something for it didn't load. */
  onUnloaded: (error: Unloaded) => void
}

/** The page's picture, once the page has been scrolled to and drawn. */
const usePicture = (
  page: number,
  tile: RefObject<HTMLElement | null>,
  { previews, scroller, onUnloaded }: Pick<TileProps, "previews" | "scroller" | "onUnloaded">,
): string | undefined => {
  const [url, setUrl] = useState<string>()

  useEffect(() => {
    if (tile.current === null) return
    let looking: AbortController | undefined
    const observer = new IntersectionObserver(
      ([entry]) => {
        looking?.abort()
        if (!entry?.isIntersecting) return
        looking = new AbortController()
        const { signal } = looking
        const draw = async (): Promise<void> => {
          try {
            setUrl(await previews.draw(page, signal))
            observer.disconnect()
          } catch (error) {
            // Otherwise nobody looks anymore, or the page can't be drawn. Its number is there all the same.
            if (signal.aborted || !(error instanceof Unloaded)) return
            onUnloaded(error)
            if (!(error instanceof Missing) || error.isUnsupported) return
            await assets.whole()
            if (!signal.aborted) await draw()
          }
        }
        void draw()
      },
      { root: scroller.current, rootMargin: "200px" },
    )
    observer.observe(tile.current)
    return () => {
      observer.disconnect()
      looking?.abort()
    }
  }, [page, previews, scroller, tile, onUnloaded])

  return url
}

const Tile = memo((props: TileProps) => {
  const { page, label, isChosen, isCurrent, angle, tone, onChoose, onFocus, onMove } = props
  const tile = useRef<HTMLLIElement>(null)
  const url = usePicture(page, tile, props)
  const isRemoved = isChosen && tone === "remove"

  /** Firefox says that Shift is held when a mouse clicks, but not when a key does. */
  const isShiftDown = useRef(false)

  const choose = ({ target, nativeEvent }: ChangeEvent<HTMLInputElement>) => {
    if (!(nativeEvent instanceof MouseEvent)) return
    const { shiftKey, detail } = nativeEvent
    // It counts the clicks of a mouse, so there are none when a key was pressed.
    onChoose(page, target.checked, shiftKey || (detail === 0 && isShiftDown.current))
  }

  return (
    <li
      ref={tile}
      className={cn(
        "relative flex flex-col items-center gap-1 border border-line bg-surface p-2 select-none hover:border-accent",
        "[contain-intrinsic-size:auto_180px] [content-visibility:auto]",
        isChosen && (tone === "remove" ? "border-danger" : "border-accent"),
      )}
    >
      {/* It covers the whole tile, so that a click with Shift reaches it in every browser. */}
      <input
        type="checkbox"
        data-page={page}
        aria-label={label}
        checked={isChosen}
        tabIndex={isCurrent ? 0 : -1}
        onChange={choose}
        onFocus={() => onFocus(page)}
        onKeyDown={(event) => {
          isShiftDown.current = event.shiftKey
          onMove(event)
        }}
        onKeyUp={(event) => {
          isShiftDown.current = event.shiftKey
        }}
        className="absolute inset-0 z-1 cursor-pointer appearance-none focus-visible:-outline-offset-2"
      />
      <span className="relative flex aspect-square w-full items-center justify-center">
        {url === undefined ? (
          <span className="h-full w-[71%] border border-line" />
        ) : (
          <img
            src={url}
            alt=""
            draggable={false}
            style={{ rotate: `${angle}deg` }}
            className={cn(
              "absolute inset-0 m-auto max-h-full max-w-full border border-line motion-safe:transition-[rotate]",
              isRemoved && "opacity-35",
            )}
          />
        )}
      </span>
      <span aria-hidden="true" className="text-sm tabular-nums">
        {page}
      </span>
      <span
        aria-hidden="true"
        className={cn(
          "absolute top-1.5 left-1.5 flex size-6 items-center justify-center border bg-surface",
          isChosen && "text-surface forced-colors:text-[CanvasText]",
          isChosen && (tone === "remove" ? "border-danger bg-danger" : "border-accent bg-accent"),
        )}
      >
        {isChosen && (
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
            <path
              d={tone === "remove" ? "m5 5 14 14M19 5 5 19" : "m4 12 6 6L20 6"}
              stroke="currentColor"
              strokeWidth="3"
            />
          </svg>
        )}
      </span>
    </li>
  )
})
Tile.displayName = "Tile"

type Props = Pick<TileProps, "previews" | "onUnloaded"> & {
  count: number
  chosen: ReadonlySet<number>
  onChoose: (pages: Range, isChosen: boolean) => void
  /** Names a page for screen readers. */
  labelOf: (page: number) => string
  /** Names the pages together, and says how to use them. */
  label: string
  describedBy: string
  angles?: ReadonlyMap<number, number>
  tone?: Tone
}

const columnsOf = (list: HTMLElement | null): number => {
  const tiles = [...(list?.children ?? [])].filter((tile) => tile instanceof HTMLElement)
  const second = tiles.findIndex((tile) => tile.offsetTop !== tiles[0]?.offsetTop)
  return second === -1 ? tiles.length : second
}

/** The page that a key leads to, if it is one that moves. At the edges, focus stays. */
const target = (
  key: string,
  page: number,
  { count, columns }: { count: number; columns: number },
): number | undefined => {
  const targets: Record<string, number> = {
    ArrowLeft: page - 1,
    ArrowRight: page + 1,
    ArrowUp: page - columns,
    ArrowDown: page + columns,
    Home: 1,
    End: count,
  }
  const next = targets[key]
  if (next === undefined) return undefined
  return next < 1 || next > count ? page : next
}

/** Every page of a PDF as a small picture, to choose some of them. */
export const PageGrid = ({
  previews,
  onUnloaded,
  count,
  chosen,
  onChoose,
  labelOf,
  label,
  describedBy,
  angles,
  tone = "take",
}: Props) => {
  const scroller = useRef<HTMLDivElement>(null)
  const list = useRef<HTMLUListElement>(null)
  const [current, setCurrent] = useState(1)
  /** Where a range starts that is ended with Shift. */
  const anchor = useRef(1)

  // The tiles get the same function every time, so that a click doesn't redraw a thousand of them.
  const latest = useRef(onChoose)
  useEffect(() => {
    latest.current = onChoose
  })
  const choose = useCallback((page: number, isChosen: boolean, isRange: boolean) => {
    const start = isRange ? anchor.current : page
    anchor.current = page
    latest.current({ from: Math.min(start, page), to: Math.max(start, page) }, isChosen)
  }, [])

  const move = useCallback(
    (event: KeyboardEvent<HTMLInputElement>) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return
      const next = target(event.key, Number(event.currentTarget.dataset.page), {
        count,
        columns: columnsOf(list.current),
      })
      if (next === undefined) return
      event.preventDefault()
      list.current?.querySelector<HTMLElement>(`[data-page="${next}"]`)?.focus()
    },
    [count],
  )

  return (
    <div ref={scroller} className="max-h-[max(20rem,60svh)] overflow-y-auto border border-line p-2">
      <ul
        ref={list}
        aria-label={label}
        aria-describedby={describedBy}
        className="grid grid-cols-[repeat(auto-fill,minmax(7.5rem,1fr))] gap-2"
      >
        {Array.from({ length: count }, (_, index) => index + 1).map((page) => (
          <Tile
            key={page}
            page={page}
            label={labelOf(page)}
            isChosen={chosen.has(page)}
            isCurrent={page === current}
            angle={angles?.get(page) ?? 0}
            tone={tone}
            previews={previews}
            scroller={scroller}
            onChoose={choose}
            onFocus={setCurrent}
            onMove={move}
            onUnloaded={onUnloaded}
          />
        ))}
      </ul>
    </div>
  )
}
