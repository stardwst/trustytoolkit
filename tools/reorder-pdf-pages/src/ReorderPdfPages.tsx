import { LocaleProvider } from "@trustytoolkit/design-system/locale"
import { Notices, Workspace } from "@trustytoolkit/design-system/workspace"
import type { About } from "@trustytoolkit/pdf/document"
import { PagePicker } from "@trustytoolkit/pdf/pages/PagePicker"
import { PdfUpload } from "@trustytoolkit/pdf/pages/PdfUpload"
import { Result } from "@trustytoolkit/pdf/pages/Result"
import { baseOf } from "@trustytoolkit/pdf/pages/session"
import { usePdf, type Pdf } from "@trustytoolkit/pdf/pages/usePdf"
import { useRanges } from "@trustytoolkit/pdf/pages/useRanges"
import { format } from "@trustytoolkit/utils/i18n"
import { useMemo, useState } from "react"

import { startOf, step, undo, type History } from "./history.ts"
import { MoveControls } from "./MoveControls.tsx"
import {
  dropAt,
  isSame,
  moveBy,
  originalOrder,
  placeAt,
  placeOf,
  reverse,
  type Order,
} from "./order.ts"
import type { Messages } from "./tool.ts"
import type { Jobs } from "./worker.ts"

const start = () => new Worker(new URL("./worker.ts", import.meta.url), { type: "module" })

type EditorProps = { file: File; about: About; pdf: Pdf<Jobs>; messages: Messages }

const Editor = ({ file, about, pdf, messages }: EditorProps) => {
  const count = about.pages
  const [history, setHistory] = useState(() => startOf(count))
  const [said, setSaid] = useState({ text: "", count: 0, isShown: false })
  // Which pages are chosen only matters for the next move, so it leaves a finished PDF alone.
  const ranges = useRanges(count, () => {})
  const { order, past } = history
  const { move } = messages
  const isNew = !isSame(order, originalOrder(count))
  const places = useMemo(() => new Map(order.map((page, index) => [page, index + 1])), [order])

  const tell = (text: string, isShown = false) =>
    setSaid((last) => ({ text, count: last.count + 1, isShown }))

  const change = (next: History, text: string) => {
    tell(text)
    if (next === history) return
    setHistory(next)
    pdf.change()
  }

  const say = (next: Order, pages: ReadonlySet<number>): string => {
    const from = placeOf(next, pages)
    const [page = 0] = pages
    const texts = isSame(next, order) ? move.done.still : move.done
    return pages.size === 1
      ? format(texts.one, { page, place: from, count })
      : format(texts.several, { pages: pages.size, from, to: from + pages.size - 1, count })
  }

  const put = (next: Order, pages: ReadonlySet<number>) =>
    change(step(history, next), say(next, pages))

  /** One of the chosen pages takes the others along. */
  const along = (page: number) => (ranges.pages.has(page) ? ranges.pages : new Set([page]))

  const labelOf = (page: number): string => {
    const place = places.get(page) ?? page
    return place === page
      ? format(messages.pages.page, { page })
      : format(move.page, { page, place })
  }

  const save = () =>
    pdf.make(async (run) => ({
      blob: await run("reorder", { file, order }),
      name: `${baseOf(file.name)}-reordered.pdf`,
    }))

  const hint = () => {
    if (count === 1) return messages.single
    return isNew ? messages.ready : messages.missing
  }

  return (
    <>
      <Notices
        messages={[
          ...(about.signed ? [messages.signature] : []),
          ...(about.rights ? [messages.rights] : []),
        ]}
      />
      <PagePicker
        pictures={pdf.pictures}
        ranges={ranges}
        messages={messages.pages}
        labelOf={labelOf}
        arrange={{
          order,
          onDrop: (page, gap) => put(dropAt(order, along(page), gap), along(page)),
          onStep: (page, by) => put(moveBy(order, along(page), by), along(page)),
          onReturn: () => tell(move.done.returned, true),
        }}
      >
        <MoveControls
          count={count}
          isReady={count > 1 && ranges.pages.size > 0 && ranges.problem === undefined}
          steps={past.length}
          messages={move}
          onStep={(by) => put(moveBy(order, ranges.pages, by), ranges.pages)}
          onPlace={(place) => put(placeAt(order, ranges.pages, place), ranges.pages)}
          onReverse={() => change(step(history, reverse(order)), move.done.reversed)}
          onUndo={() => change(undo(history), move.done.undone)}
        />
      </PagePicker>
      {/* What is said may stay the same. A new element is read out all the same. */}
      <output className={said.isShown ? "text-center" : "sr-only"}>
        {said.text && <span key={said.count}>{said.text}</span>}
      </output>
      <Result
        outcome={pdf.outcome}
        messages={messages}
        hint={hint()}
        isReady={isNew}
        onMake={save}
      />
    </>
  )
}

type Props = { locale: string; messages: Messages }

export const ReorderPdfPages = ({ locale, messages }: Props) => {
  const pdf = usePdf<Jobs>(start)
  const { file, about } = pdf

  return (
    <LocaleProvider locale={locale}>
      <Workspace active={file !== undefined}>
        <PdfUpload session={pdf} messages={messages} onPick={pdf.pick} onRetry={pdf.retry} />
        {file && about && <Editor file={file} about={about} pdf={pdf} messages={messages} />}
      </Workspace>
    </LocaleProvider>
  )
}
