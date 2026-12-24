import { Button } from "@trustytoolkit/design-system/button"
import { LocaleProvider } from "@trustytoolkit/design-system/locale"
import { Actions, Notices, Workspace } from "@trustytoolkit/design-system/workspace"
import type { About } from "@trustytoolkit/pdf/document"
import { PagePicker } from "@trustytoolkit/pdf/pages/PagePicker"
import { PdfUpload } from "@trustytoolkit/pdf/pages/PdfUpload"
import { everyPage, pagesOf } from "@trustytoolkit/pdf/pages/ranges"
import { Result } from "@trustytoolkit/pdf/pages/Result"
import { baseOf } from "@trustytoolkit/pdf/pages/session"
import { usePdf, type Pdf } from "@trustytoolkit/pdf/pages/usePdf"
import { useRanges } from "@trustytoolkit/pdf/pages/useRanges"
import { format } from "@trustytoolkit/utils/i18n"
import { useState } from "react"

import type { Messages } from "./tool.ts"
import { turnPages, type Direction, type Turns } from "./turns.ts"
import type { Jobs } from "./worker.ts"

const start = () => new Worker(new URL("./worker.ts", import.meta.url), { type: "module" })

const Arrow = ({ direction }: { direction: Direction }) => (
  <svg
    aria-hidden="true"
    width="20"
    height="20"
    viewBox="0 0 24 24"
    fill="none"
    className={direction === "left" ? "-scale-x-100" : undefined}
  >
    <path d="M19 12a7 7 0 1 1-2-5l3 3M20 4v6h-6" stroke="currentColor" strokeWidth="1.7" />
  </svg>
)

type EditorProps = { file: File; about: About; pdf: Pdf<Jobs>; messages: Messages }

const Editor = ({ file, about, pdf, messages }: EditorProps) => {
  const [turns, setTurns] = useState<Turns>(new Map())
  const [last, setLast] = useState<{ direction: Direction; count: number }>()
  // Which pages are chosen only matters for the next turn, so it leaves a finished PDF alone.
  const ranges = useRanges(about.pages, () => {})
  const { angles, page: name } = messages.turn

  const turn = (direction: Direction) => {
    const pages = ranges.pages.size > 0 ? ranges.pages : pagesOf(everyPage(about.pages))
    setTurns(turnPages(turns, pages, direction))
    setLast({ direction, count: (last?.count ?? 0) + 1 })
    pdf.change()
  }

  const labelOf = (page: number): string => {
    const angle = angles[turns.get(page) as keyof typeof angles]
    return angle === undefined
      ? format(messages.pages.page, { page })
      : format(name, { page, angle })
  }

  const hint = () => {
    if (turns.size === 0) return messages.missing
    return turns.size === 1
      ? messages.turned.one
      : format(messages.turned.several, { count: turns.size })
  }

  const save = () =>
    pdf.make(async (run) => ({
      blob: await run("turn", { file, turns }),
      name: `${baseOf(file.name)}-rotated.pdf`,
    }))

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
        angles={turns}
      >
        <Actions>
          {(["left", "right"] as const).map((direction) => (
            <Button
              key={direction}
              variant="outline"
              onClick={() => turn(direction)}
              disabled={ranges.problem !== undefined}
            >
              <Arrow direction={direction} />
              {messages.turn[direction]}
            </Button>
          ))}
        </Actions>
      </PagePicker>
      {/* The count of turned pages may stay the same. A new element is read out all the same. */}
      <output className="sr-only">
        {last && <span key={last.count}>{messages.turn.done[last.direction]}</span>}
      </output>
      <Result
        outcome={pdf.outcome}
        messages={messages}
        hint={hint()}
        isReady={turns.size > 0}
        onMake={save}
      />
    </>
  )
}

type Props = { locale: string; messages: Messages }

export const RotatePdf = ({ locale, messages }: Props) => {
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
