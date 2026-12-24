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

type RowProps = Texts & { index: number; kind: Kind; drawn: Drawn; view: View }

const roles = {
  [kinds.same]: ["same", "same"],
  [kinds.alike]: ["alike", "alike"],
  [kinds.edited]: ["before", "after"],
  [kinds.replaced]: ["removed", "added"],
} as const

/** A row of the table, or two for a changed line in one column. */
const Row = ({ index, kind, drawn, view, ...texts }: RowProps) => {
  const { first, second } = drawn
  const [before, after] = roles[kind]
  const left = <Line line={first} role={before} {...texts} />
  const right = <Line line={second} role={after} {...texts} />
  // Two lines that count as equal are one line in one column.
  const isOne = kind === kinds.same || kind === kinds.alike
  return (
    <>
      {view === "split" ? (
        <tr data-row={index} tabIndex={-1}>
          {left}
          {right}
        </tr>
      ) : (
        <>
          {first && !(isOne && second) && (
            <tr data-row={index} tabIndex={-1}>
              {left}
            </tr>
          )}
          {second && (
            <tr data-row={index} tabIndex={-1}>
              {right}
            </tr>
          )}
        </>
      )}
      {drawn.hints.length > 0 && (
        <tr>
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
        if (entry?.isIntersecting) setPlace((last) => ({ ...last, isNear: true }))
        else if (entry) setPlace({ isNear: false, height: entry.boundingClientRect.height })
      },
      { root: element.current.closest("[data-scroller]"), rootMargin: "100% 0px" },
    )
    watcher.observe(element.current)
    return () => watcher.disconnect()
  }, [element, isAlways])
  return isAlways ? { isNear: true } : place
}

type Draw = (id: number, rows: Rows) => Promise<Drawn[] | undefined>

type GroupProps = Texts & {
  comparison: Comparison
  view: View
  entries: Entries
  start: number
  draw: Draw
  onOpen: (row: number) => void
  /** The worker has forgotten the texts, as after it ran out of memory. */
  onLost: () => void
}

const Group = ({
  comparison,
  view,
  entries,
  start,
  draw,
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
    let isCurrent = true
    const indexes = some.filter((entry) => entry >= 0)
    const wanted = new Int32Array(3 * indexes.length)
    indexes.forEach((index, at) => wanted.set(rows.subarray(3 * index, 3 * index + 3), 3 * at))
    void draw(comparison.id, wanted).then((all) => {
      if (!isCurrent) return
      if (all === undefined) onLost()
      else setLoaded({ from: some, rows: new Map(all.map((one, at) => [indexes[at] ?? 0, one])) })
    })
    return () => {
      isCurrent = false
    }
  }, [isNear, sheet, some, rows, comparison.id, draw, onLost])

  const drawnAt = (index: number) =>
    sheet?.[index] ?? (loaded?.from === some ? loaded.rows.get(index) : undefined)
  const isReady = isNear && (sheet !== undefined || loaded?.from === some)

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
      {Array.from(some, (entry) => {
        const fold = entries.folds.get(entry)
        if (fold) {
          const count = new Intl.NumberFormat(texts.locale).format(fold.count)
          return (
            <tr key={entry}>
              <td
                colSpan={view === "split" ? 2 : 1}
                className="border-y border-line bg-canvas p-0 text-center font-sans"
              >
                <button
                  type="button"
                  className="min-h-11 w-full cursor-pointer px-3 text-accent hover:underline focus-visible:-outline-offset-2"
                  onClick={() => onOpen(fold.start)}
                >
                  {format(texts.messages.fold, { count })}
                </button>
              </td>
            </tr>
          )
        }
        const drawn = drawnAt(entry)
        if (drawn === undefined) return null
        const { kind } = rowAt(rows, entry)
        return <Row key={entry} index={entry} kind={kind} drawn={drawn} view={view} {...texts} />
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
  const target = useRef<number>(null)

  // The button that was pressed is gone, so focus goes on to the first line that it hid.
  useLayoutEffect(() => {
    if (target.current === null) return
    const row = scroller.current?.querySelector<HTMLElement>(`[data-row="${target.current}"]`)
    ;(row ?? scroller.current)?.focus({ preventScroll: true })
    target.current = null
  })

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
        <table className="w-full table-fixed border-collapse">
          <thead className={cn("font-sans", view === "single" && "sr-only")}>
            <tr className="border-b border-line bg-canvas text-left">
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
              start={start}
              draw={draw}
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
