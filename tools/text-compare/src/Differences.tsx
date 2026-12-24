import { cn } from "@trustytoolkit/utils/cn"
import { format } from "@trustytoolkit/utils/i18n"
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type RefObject,
} from "react"

import type { Comparison } from "./comparison.ts"
import type { Drawn } from "./draw.ts"
import { entriesOf, mostEntries, type Entries } from "./entries.ts"
import { sentenceOf } from "./hint.ts"
import { Line } from "./Line.tsx"
import { kinds, rowAt, type Kind, type Rows } from "./rows.ts"
import type { Messages } from "./tool.ts"

export type View = "split" | "single"

type Texts = { locale: string; messages: Messages }

/** Rows are drawn in groups, as they come into view. */
const group = 50

/** With so few rows, all are drawn at once, so that the browser's own search finds everything. */
const few = 500

const Hints = ({ drawn, locale, messages }: Texts & { drawn: Drawn }) => (
  <>
    {drawn.hints.map((hint) => (
      <p key={JSON.stringify(hint)}>{sentenceOf(hint, locale, messages)}</p>
    ))}
    {drawn.hasMore && <p>{messages.more}</p>}
  </>
)

/** `place` is where it is among all rows of the table, as most of them aren't on the page. */
type RowProps = Texts & { index: number; place: number; kind: Kind; drawn: Drawn; view: View }

const roles = {
  [kinds.same]: ["same", "same"],
  [kinds.alike]: ["alike", "alike"],
  [kinds.edited]: ["before", "after"],
  [kinds.replaced]: ["removed", "added"],
} as const

/** How many rows of the table an entry can take: a changed line has two in one column, and its hints. */
const rowsFor = (rows: Rows, entry: number, view: View): number => {
  if (entry < 0 || rowAt(rows, entry).kind !== kinds.edited) return 1
  return view === "split" ? 2 : 3
}

/** Where each entry starts among all rows of the table. The header is the first. */
const placesOf = (rows: Rows, { list }: Entries, view: View): Int32Array => {
  const places = new Int32Array(list.length + 1)
  let place = 2
  list.forEach((entry, index) => {
    places[index] = place
    place += rowsFor(rows, entry, view)
  })
  places[list.length] = place
  return places
}

/** A row of the table, or two for a changed line in one column. */
const Row = ({ index, place, kind, drawn, view, ...texts }: RowProps) => {
  const { first, second } = drawn
  const [before, after] = roles[kind]
  const left = <Line line={first} role={before} {...texts} />
  const right = <Line line={second} role={after} {...texts} />
  // Two lines that count as equal are one line in one column.
  const isOne = kind === kinds.same || kind === kinds.alike
  const hasFirst = view === "single" && first !== undefined && !(isOne && second)
  return (
    <>
      {view === "split" ? (
        <tr data-row={index} aria-rowindex={place} tabIndex={-1}>
          {left}
          {right}
        </tr>
      ) : (
        <>
          {hasFirst && (
            <tr data-row={index} aria-rowindex={place} tabIndex={-1}>
              {left}
            </tr>
          )}
          {second && (
            <tr data-row={index} aria-rowindex={place + (hasFirst ? 1 : 0)} tabIndex={-1}>
              {right}
            </tr>
          )}
        </>
      )}
      {drawn.hints.length > 0 && (
        <tr aria-rowindex={place + (view === "split" ? 1 : 2)}>
          <td
            colSpan={view === "split" ? 2 : 1}
            className="border-y border-line bg-canvas px-3 py-1 font-sans"
          >
            <Hints drawn={drawn} {...texts} />
          </td>
        </tr>
      )}
    </>
  )
}

type Place = { isNear: boolean; height?: number }

/** Says what is in view, or close to it, and how high the rest was when it was drawn. */
const useNear = (element: RefObject<HTMLElement | null>, isAlways: boolean): Place => {
  const [place, setPlace] = useState<Place>({ isNear: false })
  useEffect(() => {
    if (isAlways || element.current === null) return
    const watcher = new IntersectionObserver(
      ([entry]) => {
        if (entry === undefined) return
        if (entry.isIntersecting) setPlace((last) => ({ ...last, isNear: true }))
        // What has the focus stays, or the next key would start at the top of the page.
        else if (!entry.target.contains(document.activeElement))
          setPlace({ isNear: false, height: entry.boundingClientRect.height })
      },
      { root: element.current.closest("[data-scroller]"), rootMargin: "100% 0px" },
    )
    watcher.observe(element.current)
    return () => watcher.disconnect()
  }, [element, isAlways])
  return isAlways ? { isNear: true } : place
}

type Draw = (id: number, rows: Rows, signal: AbortSignal) => Promise<Drawn[] | undefined>

type GroupProps = Texts & {
  comparison: Comparison
  view: View
  entries: Entries
  places: Int32Array
  start: number
  draw: Draw
  /** Gives the focus to the row that it is meant for, if that is among these. */
  onDrawn: (place: HTMLElement) => void
  onOpen: (row: number) => void
  /** The worker has forgotten the texts, as after it ran out of memory. */
  onLost: () => void
}

const Group = ({
  comparison,
  view,
  entries,
  places,
  start,
  draw,
  onDrawn,
  onOpen,
  onLost,
  ...texts
}: GroupProps) => {
  const place = useRef<HTMLTableSectionElement>(null)
  const { isNear, height } = useNear(place, entries.list.length <= few)
  const rows = comparison[view]
  const sheet = comparison.sheets?.[view]
  const some = useMemo(() => entries.list.subarray(start, start + group), [entries, start])
  const [loaded, setLoaded] = useState<{ from: Int32Array; rows: Map<number, Drawn> }>()

  useEffect(() => {
    if (!isNear || sheet !== undefined) return
    const control = new AbortController()
    const indexes = some.filter((entry) => entry >= 0)
    const wanted = new Int32Array(3 * indexes.length)
    indexes.forEach((index, at) => wanted.set(rows.subarray(3 * index, 3 * index + 3), 3 * at))
    void draw(comparison.id, wanted, control.signal).then((all) => {
      if (control.signal.aborted) return
      if (all === undefined) onLost()
      else setLoaded({ from: some, rows: new Map(all.map((one, at) => [indexes[at] ?? 0, one])) })
    })
    return () => control.abort()
  }, [isNear, sheet, some, rows, comparison.id, draw, onLost])

  const drawnAt = (index: number) =>
    sheet?.[index] ?? (loaded?.from === some ? loaded.rows.get(index) : undefined)
  const isReady = isNear && (sheet !== undefined || loaded?.from === some)

  useLayoutEffect(() => {
    if (isReady && place.current !== null) onDrawn(place.current)
  })

  if (!isReady) {
    return (
      <tbody ref={place}>
        <tr aria-hidden="true">
          {/* oxlint-disable-next-line jsx-a11y/control-has-associated-label */}
          <td className="p-0" style={{ height: height ?? `${some.length * 1.5}rem` }} />
        </tr>
      </tbody>
    )
  }
  return (
    <tbody ref={place}>
      {Array.from(some, (entry, index) => {
        const at = places[start + index] ?? 1
        const fold = entries.folds.get(entry)
        if (fold) {
          const number = (count: number) => new Intl.NumberFormat(texts.locale).format(count)
          const text = fold.alike > 0 ? texts.messages.foldAlike : texts.messages.fold
          return (
            <tr key={entry} aria-rowindex={at}>
              <td
                colSpan={view === "split" ? 2 : 1}
                className="border-y border-line bg-canvas p-0 text-center font-sans"
              >
                <button
                  type="button"
                  className="min-h-11 w-full cursor-pointer px-3 text-accent hover:underline focus-visible:-outline-offset-2"
                  onClick={() => onOpen(fold.start)}
                >
                  {format(text, { count: number(fold.count), alike: number(fold.alike) })}
                </button>
              </td>
            </tr>
          )
        }
        const drawn = drawnAt(entry)
        if (drawn === undefined) return null
        const { kind } = rowAt(rows, entry)
        return (
          <Row
            key={entry}
            index={entry}
            place={at}
            kind={kind}
            drawn={drawn}
            view={view}
            {...texts}
          />
        )
      })}
    </tbody>
  )
}

type Props = Texts & {
  comparison: Comparison
  view: View
  draw: Draw
  onLost: () => void
}

/** The table of both texts, where long runs of equal lines are hidden behind a button. */
export const Differences = ({ comparison, view, draw, onLost, ...texts }: Props) => {
  const { messages, locale } = texts
  const scroller = useRef<HTMLElement>(null)
  const [opened, setOpened] = useState<{ view: View; id: number; rows: ReadonlySet<number> }>()
  const rows = comparison[view]
  const isCurrent = opened?.view === view && opened.id === comparison.id
  const open = isCurrent ? opened.rows : undefined
  const entries = useMemo(() => entriesOf(rows, open ?? new Set()), [rows, open])
  const places = useMemo(() => placesOf(rows, entries, view), [rows, entries, view])
  const target = useRef<number>(null)

  // Lines that aren't drawn yet can't have the focus. Until then, it is on the table.
  useLayoutEffect(() => {
    if (target.current !== null) scroller.current?.focus({ preventScroll: true })
  })

  // The button that was pressed is gone, so focus goes on to the first line that it hid.
  const focusIn = (place: HTMLElement) => {
    if (target.current === null) return
    const row = place.querySelector<HTMLElement>(`[data-row="${target.current}"]`)
    if (row === null) return
    target.current = null
    // Unless the person has gone on to something else.
    const { activeElement } = document
    if (activeElement === document.body || activeElement === scroller.current) {
      row.focus({ preventScroll: true })
    }
  }

  const starts = Array.from(
    { length: Math.ceil(entries.list.length / group) },
    (_, index) => index * group,
  )
  const { ends } = comparison
  const longest = Math.max(ends.first.crlf + ends.first.lf, ends.second.crlf + ends.second.lf) + 1

  return (
    <div className="flex flex-col gap-2">
      <section
        ref={scroller}
        data-scroller
        aria-label={messages.result}
        // Without it, the keyboard couldn't scroll here in every browser.
        // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex
        tabIndex={0}
        style={{ "--digits": String(longest).length } as CSSProperties}
        className="@container relative max-h-[75svh] overflow-y-auto border border-line bg-surface font-mono text-sm leading-6"
      >
        <table
          aria-rowcount={(places.at(-1) ?? 1) - 1}
          className="w-full table-fixed border-collapse"
        >
          <thead className={cn("font-sans", view === "single" && "sr-only")}>
            <tr aria-rowindex={1} className="border-b border-line bg-canvas text-left">
              {(view === "split" ? [messages.first, messages.second] : [messages.result]).map(
                (name) => (
                  <th key={name} scope="col" className="px-3 py-1 font-medium">
                    {name}
                  </th>
                ),
              )}
            </tr>
          </thead>
          {starts.map((start) => (
            <Group
              key={start}
              comparison={comparison}
              view={view}
              entries={entries}
              places={places}
              start={start}
              draw={draw}
              onDrawn={focusIn}
              onLost={onLost}
              onOpen={(row) => {
                target.current = row
                setOpened({ view, id: comparison.id, rows: new Set([...(open ?? []), row]) })
              }}
              {...texts}
            />
          ))}
        </table>
      </section>
      {entries.isCut && (
        <p className="text-center text-muted">
          {format(messages.cut, { count: new Intl.NumberFormat(locale).format(mostEntries) })}
        </p>
      )}
    </div>
  )
}
