import { LocaleProvider } from "@trustytoolkit/design-system/locale"
import { Notices, Workspace } from "@trustytoolkit/design-system/workspace"
import type { About } from "@trustytoolkit/split-pdf/pages/document.ts"
import { PagePicker } from "@trustytoolkit/split-pdf/pages/PagePicker.tsx"
import { PdfUpload } from "@trustytoolkit/split-pdf/pages/PdfUpload.tsx"
import { Result } from "@trustytoolkit/split-pdf/pages/Result.tsx"
import { baseOf } from "@trustytoolkit/split-pdf/pages/session.ts"
import { usePdf, type Pdf } from "@trustytoolkit/split-pdf/pages/usePdf.ts"
import { useRanges } from "@trustytoolkit/split-pdf/pages/useRanges.ts"
import { format } from "@trustytoolkit/utils/i18n"

import type { Messages } from "./tool.ts"
import type { Jobs } from "./worker.ts"

const start = () => new Worker(new URL("./worker.ts", import.meta.url), { type: "module" })

type EditorProps = { file: File; about: About; pdf: Pdf<Jobs>; messages: Messages }

const Editor = ({ file, about, pdf, messages }: EditorProps) => {
  const ranges = useRanges(about.pages, pdf.change)
  const { pages, problem } = ranges
  const left = about.pages - pages.size

  const hint = () => {
    if (about.pages === 1) return messages.single
    if (pages.size === 0) return messages.missing
    if (left === 0) return messages.everything
    return left === 1 ? messages.left.one : format(messages.left.several, { count: left })
  }

  const remove = () =>
    pdf.make(async (run) => ({
      blob: await run("remove", { file, pages }),
      name: `${baseOf(file.name)}-edited.pdf`,
    }))

  return (
    <>
      <Notices
        messages={[
          ...(about.signed ? [messages.signature] : []),
          ...(about.attachments ? [messages.attachments] : []),
        ]}
      />
      <PagePicker file={file} ranges={ranges} messages={messages.pages} tone="remove" />
      <Result
        outcome={pdf.outcome}
        messages={messages}
        hint={hint()}
        isReady={pages.size > 0 && left > 0 && problem === undefined}
        onMake={remove}
      />
    </>
  )
}

type Props = { locale: string; messages: Messages }

export const DeletePdfPages = ({ locale, messages }: Props) => {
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
