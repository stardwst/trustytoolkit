import { cn } from "@trustytoolkit/utils/cn"
import { Unloaded } from "@trustytoolkit/utils/worker"
import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent,
  type PointerEvent,
  type RefObject,
} from "react"

import { assets } from "../reader/assets.ts"
import { Missing } from "../reader/library.ts"
import { placesFor } from "./keys.ts"
import type { Previews } from "./previews.ts"
import { rangesOf, type Range } from "./ranges.ts"
import { handle, useDrag } from "./useDrag.ts"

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
  /** Given where pages can be dragged to another place. */
  onGrab?: (event: PointerEvent<HTMLElement>, page: number) => void
  /** It is being dragged away. */
  isHeld: boolean
  /** The side at which a page would go that is being dragged. */
  mark?: "before" | "after"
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
  const { onGrab, isHeld, mark } = props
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
      onPointerDown={onGrab && ((event) => onGrab(event, page))}
      className={cn(
        "relative flex flex-col items-center gap-1 border border-line bg-surface p-2 select-none hover:border-accent",
        // Until a tile is drawn, its height is a guess. Those that decide how tall the grid is are drawn
        // at once, so that the button below stays in place.
        "[contain-intrinsic-size:auto_180px] nth-[n+33]:[content-visibility:auto]",
        isChosen && (tone === "remove" ? "border-danger" : "border-accent"),
        isHeld && "opacity-40",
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
      {onGrab && (
        <span
          aria-hidden="true"
          {...handle}
          className="absolute top-0 right-0 z-2 hidden size-11 touch-none items-center justify-center text-accent any-pointer-coarse:flex"
        >
          <svg width="24" height="24" viewBox="0 0 24 24" className="bg-surface">
            <path d="M6 7h12M6 12h12M6 17h12" stroke="currentColor" strokeWidth="1.7" />
          </svg>
        </span>
      )}
      {mark && (
        <span
          aria-hidden="true"
          className={cn(
            "absolute inset-y-0 w-1.5 bg-accent forced-colors:bg-[Highlight]",
            mark === "before" ? "start-0" : "end-0",
          )}
        />
      )}
    </li>
  )
})
Tile.displayName = "Tile"

/** Lets people change the order of the pages. */
export type Arrange = {
  /** The pages, each by its number in the file, in the order that they have now. */
  order: readonly number[]
  /** A page was dropped with `gap` pages in front of it, itself among them if it was there. */
  onDrop: (page: number, gap: number) => void
  /**
   * A page has to go some places further, or back if that is less than 0. It may be told to go on where
   * there is no room.
   */
  onStep: (page: number, places: number) => void
  /** A page was let go outside of the others, and stays where it was. */
  onReturn: () => void
}

type Props = Pick<TileProps, "previews" | "onUnloaded"> & {
  count: number
  chosen: ReadonlySet<number>
  onChoose: (pages: readonly Range[], isChosen: boolean) => void
  /** Names a page for screen readers. */
  labelOf: (page: number) => string
  /** Names the pages together, and says how to use them. */
  label: string
  describedBy: string
  angles?: ReadonlyMap<number, number>
  tone?: Tone
  arrange?: Arrange
}

const columnsOf = (list: HTMLElement | null): number => {
  const tiles = [...(list?.children ?? [])].filter((tile) => tile instanceof HTMLElement)
  const second = tiles.findIndex((tile) => tile.offsetTop !== tiles[0]?.offsetTop)
  return second === -1 ? tiles.length : second
}

const focusOn = (list: HTMLElement | null, page: number): void =>
  list?.querySelector<HTMLElement>(`[data-page="${page}"]`)?.focus()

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
  arrange,
}: Props) => {
  const scroller = useRef<HTMLDivElement>(null)
  const list = useRef<HTMLUListElement>(null)
  const [current, setCurrent] = useState(1)
  /** Where a range starts that is ended with Shift. */
  const anchor = useRef(1)

  const given = arrange?.order
  const order = useMemo(
    () => given ?? Array.from({ length: count }, (_, index) => index + 1),
    [given, count],
  )

  // The tiles get the same functions every time, so that a click doesn't redraw a thousand of them.
  const latest = useRef({ onChoose, arrange, order, chosen })
  useEffect(() => {
    latest.current = { onChoose, arrange, order, chosen }
  })
  const choose = useCallback((page: number, isChosen: boolean, isRange: boolean) => {
    const pages = latest.current.order
    const places = [isRange ? anchor.current : page, page].map((one) => pages.indexOf(one))
    anchor.current = page
    const between = pages.slice(Math.min(...places), Math.max(...places) + 1)
    latest.current.onChoose(rangesOf(between), isChosen)
  }, [])

  /** A tile that goes to another place loses focus on the way. */
  const moved = useRef<number>(undefined)
  useLayoutEffect(() => {
    if (moved.current !== undefined) focusOn(list.current, moved.current)
    moved.current = undefined
  })

  const move = useCallback((event: KeyboardEvent<HTMLInputElement>) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return
    const { order: pages, arrange: moving, chosen: marked } = latest.current
    const page = Number(event.currentTarget.dataset.page)
    const isMove = moving !== undefined && event.shiftKey
    // Chosen pages move together, so that where the first of them is counts for all.
    const from =
      isMove && marked.has(page) ? pages.findIndex((one) => marked.has(one)) : pages.indexOf(page)
    const places = placesFor(event.key, from + 1, {
      count: pages.length,
      columns: columnsOf(list.current),
      isRightToLeft: list.current !== null && getComputedStyle(list.current).direction === "rtl",
    })
    if (places === undefined) return
    event.preventDefault()
    if (!isMove) {
      focusOn(list.current, pages[from + places] ?? page)
      return
    }
    moved.current = page
    moving.onStep(page, places)
  }, [])

  const ghost = useRef<HTMLDivElement>(null)
  const { drag, start } = useDrag({
    list,
    scroller,
    ghost,
    onDrop: (page, gap) => {
      moved.current = page
      arrange?.onDrop(page, gap)
    },
    onReturn: () => arrange?.onReturn(),
  })
  const held = drag && chosen.has(drag.page) ? chosen : new Set(drag && [drag.page])

  const markOf = (index: number): TileProps["mark"] => {
    if (drag === undefined) return undefined
    if (drag.gap === index) return "before"
    return drag.gap === order.length && index === order.length - 1 ? "after" : undefined
  }

  return (
    <div ref={scroller} className="max-h-[max(20rem,60svh)] overflow-y-auto border border-line p-2">
      <ul
        ref={list}
        aria-label={label}
        aria-describedby={describedBy}
        className="grid grid-cols-[repeat(auto-fill,minmax(7.5rem,1fr))] gap-2"
      >
        {order.map((page, index) => (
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
            onGrab={arrange && start}
            isHeld={held.has(page)}
            mark={markOf(index)}
            onUnloaded={onUnloaded}
          />
        ))}
      </ul>
      {drag && (
        <div
          ref={ghost}
          aria-hidden="true"
          className="pointer-events-none fixed top-0 left-0 z-10 flex size-24 items-center justify-center"
        >
          {drag.picture === undefined ? (
            <span className="h-full w-[71%] border border-accent bg-surface" />
          ) : (
            <img src={drag.picture} alt="" className="max-h-full max-w-full border border-accent" />
          )}
          {held.size > 1 && (
            <span className="absolute top-0 right-0 bg-accent px-2 text-sm font-semibold text-surface tabular-nums forced-colors:text-[CanvasText]">
              {held.size}
            </span>
          )}
        </div>
      )}
    </div>
  )
}
