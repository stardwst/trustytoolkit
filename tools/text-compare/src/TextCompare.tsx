import { Button } from "@trustytoolkit/design-system/button"
import { Checkbox } from "@trustytoolkit/design-system/checkbox"
import { Choice } from "@trustytoolkit/design-system/choice"
import { useDrop } from "@trustytoolkit/design-system/drop"
import { LocaleProvider } from "@trustytoolkit/design-system/locale"
import { useSettled } from "@trustytoolkit/design-system/timing"
import { useReturn } from "@trustytoolkit/design-system/typed"
import { Actions, Notices, Status, Workspace } from "@trustytoolkit/design-system/workspace"
import { format } from "@trustytoolkit/utils/i18n"
import { save } from "@trustytoolkit/utils/save"
import { fileSize } from "@trustytoolkit/utils/size"
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react"

import { mostLines, type Comparison, type Which } from "./comparison.ts"
import type { Encoding } from "./decode.ts"
import { Differences, type View } from "./Differences.tsx"
import { nothingIgnored, type Ignore } from "./ignore.ts"
import type { Ends } from "./lines.ts"
import { SourceField, useSource } from "./Source.tsx"
import type { Messages } from "./tool.ts"
import { useComparison } from "./useComparison.ts"

type Props = { locale: string; messages: Messages }

const largest = 50_000_000

const sides: readonly Which[] = ["first", "second"]
const options = ["case", "ends", "space", "blank"] as const
const views: readonly View[] = ["split", "single"]

const endNameOf = ({ crlf, lf }: Ends, { ends }: Messages): string | undefined => {
  if (crlf + lf === 0) return undefined
  if (crlf === 0) return ends.lf
  return lf === 0 ? ends.crlf : ends.mixed
}

/** The side that a file was dropped on. */
const sideAt = (target: EventTarget | null): Which | undefined => {
  const side = target instanceof Element ? target.closest<HTMLElement>("[data-side]") : null
  return sides.find((which) => which === side?.dataset.side)
}

const encodings: Record<Encoding, string> = {
  "utf-8": "UTF-8",
  "utf-16le": "UTF-16 LE",
  "utf-16be": "UTF-16 BE",
}

const isEqual = ({ counts }: Comparison): boolean =>
  counts.removed + counts.added + counts.edited === 0

const narrow = "(max-width: 40rem)"

const watchWidth = (listen: () => void) => {
  const query = matchMedia(narrow)
  query.addEventListener("change", listen)
  return () => query.removeEventListener("change", listen)
}

/** The server can't know, so it takes the page for a wide one. */
const useNarrow = (): boolean =>
  useSyncExternalStore(
    watchWidth,
    () => matchMedia(narrow).matches,
    () => false,
  )

/** Two columns need this many times the size of the text. */
const tight = 16

/** Whether there is no room for two columns, as with large text on a small screen. */
const useTight = () => {
  const place = useRef<HTMLDivElement>(null)
  const [isTight, setTight] = useState(false)
  useEffect(() => {
    if (place.current === null) return
    const watcher = new ResizeObserver(([entry]) => {
      const size = Number.parseFloat(getComputedStyle(document.documentElement).fontSize)
      if (entry) setTight(entry.contentRect.width < tight * size)
    })
    watcher.observe(place.current)
    return () => watcher.disconnect()
  }, [])
  return { place, isTight }
}

export const TextCompare = ({ locale, messages }: Props) => {
  const first = useSource()
  const second = useSource()
  const sources = { first, second }
  const [ignore, setIgnore] = useState<Ignore>(nothingIgnored)
  const isNarrow = useNarrow()
  const [chosen, setChosen] = useState<View>()
  // Two columns are too narrow on a phone.
  const wanted = chosen ?? (isNarrow ? "single" : "split")
  const { place: fields, isTight } = useTight()
  const view = isTight ? "single" : wanted
  const [copy, setCopy] = useState<{ from: Blob; problem?: true }>()

  const input = useMemo(
    () => ({ first: first.side, second: second.side, ignore }),
    [first.side, second.side, ignore],
  )
  const { result, working, slow, failed, retry, draw } = useComparison(input)
  useReturn(useCallback(() => setCopy(undefined), []))

  const tooLarge = format(messages.files.large, { limit: fileSize(largest, locale) })
  const { take: takeFirst, setRefusal: refuseFirst, isEmpty } = first
  const { take: takeSecond, setRefusal: refuseSecond } = second
  useDrop(
    true,
    useCallback(
      (files: File[], target: EventTarget | null) => {
        const place = sideAt(target) ?? (isEmpty ? "first" : "second")
        const give = (which: Which, file: File) => {
          const [take, refuse] =
            which === "first" ? [takeFirst, refuseFirst] : [takeSecond, refuseSecond]
          if (file.size > largest) refuse(format(tooLarge, { file: file.name }))
          else take(file)
        }
        const [one, other] = files
        if (one === undefined) return
        if (files.length > 2) (place === "first" ? refuseFirst : refuseSecond)(messages.files.many)
        else if (other === undefined) give(place, one)
        else {
          give("first", one)
          give("second", other)
        }
      },
      [isEmpty, takeFirst, takeSecond, refuseFirst, refuseSecond, tooLarge, messages],
    ),
  )

  const number = (value: number) => new Intl.NumberFormat(locale).format(value)
  const nameOf = (which: Which): string => sources[which].file?.name ?? messages[which]
  const problemOf = (which: Which): string | undefined => {
    if (result.type === "nothing" || result.type === "compared" || result.which !== which) {
      return undefined
    }
    const problem = result.type === "long" ? messages.long : messages.unreadable[result.problem]
    return format(problem, { file: nameOf(which), limit: number(mostLines) })
  }

  const compared = result.type === "compared" ? result : undefined
  const isExact = !Object.values(ignore).includes(true)

  const areFiles = [first, second].every(({ side }) => "file" in side)
  const isEncoded = (made: Comparison) =>
    made.isSame && areFiles && made.encodings.first !== made.encodings.second

  const verdictOf = (made: Comparison): string => {
    if (isEncoded(made)) {
      const [one, other] = sides.map((which) => encodings[made.encodings[which]])
      return format(messages.encoded, { first: one ?? "", second: other ?? "" })
    }
    if (made.isSame) return messages.same
    const { removed, added, edited, alike } = made.counts
    if (isEqual(made)) return format(messages.ignored, { count: number(alike) })
    const { counts } = messages
    return new Intl.ListFormat(locale, { type: "unit" }).format([
      format(counts.removed, { count: number(removed) }),
      format(counts.added, { count: number(added) }),
      format(counts.edited, { count: number(edited) }),
    ])
  }

  const noticesOf = (made: Comparison): string[] => {
    const [before, after] = sides.map((which) => endNameOf(made.ends[which], messages))
    const { ends } = messages
    return [
      ...(before && after && before !== after
        ? [
            format(ends.differ, { first: before, second: after }) +
              (ignore.ends || ignore.space ? "" : ` ${ends.advice}`),
          ]
        : []),
      ...(made.isAdapted ? [messages.adapted] : []),
      ...sides
        .filter((which) => made.hasReturns[which])
        .map((which) => format(messages.returns, { file: nameOf(which) })),
      ...(made.hasOddCapitals ? [messages.capitals] : []),
      ...sides
        .filter((which) => !made.isSame && made.encodings[which] !== "utf-8")
        .map((which) => format(messages.encoding, { file: nameOf(which) })),
      ...(!isEqual(made) && made.counts.alike > 0
        ? [format(messages.alike, { count: number(made.counts.alike) })]
        : []),
      ...(made.isSame && !areFiles && !made.isAdapted ? [messages.typed] : []),
      ...(made.isSame || isExact ? [] : [messages.whole]),
    ]
  }

  const verdict = compared && verdictOf(compared)
  const notices = compared ? noticesOf(compared) : []
  const summary = useSettled([verdict, ...notices].filter(Boolean).join(" "))
  const lacking = first.isEmpty === second.isEmpty ? undefined : first.isEmpty ? "first" : "second"

  const clear = () => {
    first.clear()
    second.clear()
    first.area.current?.focus()
  }

  const copyAll = async () => {
    if (compared === undefined) return
    const { patch } = compared
    try {
      await navigator.clipboard.writeText(await patch.text())
      setCopy({ from: patch })
    } catch {
      setCopy({ from: patch, problem: true })
    }
  }

  const download = () => {
    if (compared === undefined) return
    const name = (first.file ?? second.file)?.name.replace(/\.[^.]*$/, "")
    save(compared.patch, `${name ?? "changes"}.diff`)
  }

  const isReady = compared !== undefined && !compared.isSame && !working
  const count = (texts: string, value: number) => format(texts, { count: number(value) })

  return (
    <LocaleProvider locale={locale}>
      {/* There is nothing to choose first, so the texts have the illustration's place from the start. */}
      <Workspace active>
        <div ref={fields} className="grid items-start gap-4 sm:grid-cols-2">
          {sides.map((which) => (
            <SourceField
              key={which}
              which={which}
              source={sources[which]}
              problem={problemOf(which)}
              limit={{ size: largest, message: tooLarge }}
              messages={messages}
            />
          ))}
        </div>
        <fieldset>
          <legend className="font-medium">{messages.ignore.label}</legend>
          <div className="flex flex-wrap gap-x-5">
            {options.map((option) => (
              <Checkbox
                key={option}
                // Those at line ends are part of all white space.
                disabled={option === "ends" && ignore.space}
                checked={ignore[option] || (option === "ends" && ignore.space)}
                onCheckedChange={({ checked }) =>
                  setIgnore((last) => ({ ...last, [option]: checked === true }))
                }
              >
                {messages.ignore[option]}
              </Checkbox>
            ))}
          </div>
        </fieldset>
        <Choice
          label={messages.view.label}
          items={views.map((value) => ({ value, label: messages.view[value] }))}
          value={wanted}
          onValueChange={({ value }) => setChosen(views.find((known) => known === value))}
        />
        {chosen === "split" && isTight && <p className="text-center">{messages.narrow}</p>}
        {compared && (
          <div className="flex flex-col gap-2">
            {compared.isSame || isEqual(compared) ? (
              <p className="text-center text-lg font-medium">{verdict}</p>
            ) : (
              <ul className="flex flex-wrap justify-center gap-x-6 gap-y-1 font-medium">
                <li>{count(messages.counts.removed, compared.counts.removed)}</li>
                <li>{count(messages.counts.added, compared.counts.added)}</li>
                <li>{count(messages.counts.edited, compared.counts.edited)}</li>
              </ul>
            )}
          </div>
        )}
        <Notices messages={notices} />
        <output className="sr-only">{summary}</output>
        <Status>
          {failed
            ? messages.failed
            : slow
              ? messages.working
              : lacking && messages.waiting[lacking]}
        </Status>
        {compared && !isEqual(compared) && (
          <Differences
            comparison={compared}
            view={view}
            draw={draw}
            onLost={retry}
            locale={locale}
            messages={messages}
          />
        )}
        <Actions>
          {failed && <Button onClick={retry}>{messages.retry}</Button>}
          <Button disabled={!isReady} onClick={copyAll}>
            {messages.copy}
          </Button>
          <Button variant="outline" disabled={!isReady} onClick={download}>
            {messages.download}
          </Button>
          <Button variant="outline" disabled={first.isEmpty && second.isEmpty} onClick={clear}>
            {messages.clear}
          </Button>
        </Actions>
        <Status>
          {copy !== undefined &&
            copy.from === compared?.patch &&
            (copy.problem ? messages.blocked : messages.copied)}
        </Status>
      </Workspace>
    </LocaleProvider>
  )
}
