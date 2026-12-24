import { Choice } from "@trustytoolkit/design-system/choice"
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
import { useState } from "react"

import { modes, partsOf, type Mode } from "./parts.ts"
import type { Messages } from "./tool.ts"
import type { Jobs } from "./worker.ts"

const start = () => new Worker(new URL("./worker.ts", import.meta.url), { type: "module" })

type EditorProps = { file: File; about: About; pdf: Pdf<Jobs>; messages: Messages }

const Editor = ({ file, about, pdf, messages }: EditorProps) => {
  const ranges = useRanges(about.pages, pdf.change)
  const [mode, setMode] = useState<Mode>("together")
  const parts = partsOf(mode, ranges.ranges, { file: file.name, pages: about.pages })
  const isSingle = about.pages === 1

  const hint = () => {
    if (isSingle) return messages.single
    if (parts.length === 0) return messages.missing
    return parts.length === 1 ? messages.one : format(messages.several, { count: parts.length })
  }

  const split = () =>
    pdf.make(async (run, report) => {
      const [first] = parts
      const name = parts.length === 1 && first ? first.name : `${baseOf(file.name)}-split.zip`
      return { ...(await run("split", { file, parts }, report)), name }
    })

  return (
    <>
      <Notices
        messages={[
          ...(about.signed ? [messages.signature] : []),
          ...(about.rights ? [messages.rights] : []),
          ...(about.attachments ? [messages.attachments] : []),
        ]}
      />
      <Choice
        label={messages.mode.label}
        items={modes.map((value) => ({ value, ...messages.mode[value] }))}
        value={mode}
        onValueChange={({ value }) => {
          setMode(modes.find((known) => known === value) ?? mode)
          pdf.change()
        }}
      />
      <PagePicker pictures={pdf.pictures} ranges={ranges} messages={messages.pages} />
      <Result
        outcome={pdf.outcome}
        messages={{
          ...messages,
          done:
            parts.length === 1
              ? messages.done.one
              : format(messages.done.several, { count: parts.length }),
          unclear: parts.length === 1 ? messages.unclear.one : messages.unclear.several,
        }}
        hint={hint()}
        isReady={!isSingle && parts.length > 0 && ranges.problem === undefined}
        onMake={split}
      />
    </>
  )
}

type Props = { locale: string; messages: Messages }

export const SplitPdf = ({ locale, messages }: Props) => {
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
