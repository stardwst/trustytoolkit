import { Button } from "@trustytoolkit/design-system/button"
import { FileUpload } from "@trustytoolkit/design-system/file-upload"
import { Actions, Status } from "@trustytoolkit/design-system/workspace"
import { format } from "@trustytoolkit/utils/i18n"

import type { PageMessages } from "./messages.ts"
import type { Session } from "./session.ts"

type Props = {
  session: Session
  messages: PageMessages
  onPick: (file: File | undefined) => void
  onRetry: () => void
}

/** Takes the one PDF that a tool works on, and says why another can't be used. */
export const PdfUpload = ({ session, messages, onPick, onRetry }: Props) => {
  const { file, about, refusal, stalled } = session
  const status = stalled ? messages.unloaded : messages.checking

  return (
    <>
      <FileUpload
        accept={{ "application/pdf": [".pdf"] }}
        maxFiles={1}
        acceptedFiles={file === undefined ? [] : [file]}
        onFileAccept={({ files: [next] }) => {
          if (next !== file) onPick(next)
        }}
        messages={{
          ...messages.files,
          reasons: {
            FILE_INVALID_TYPE: messages.problems.format,
            FILE_EXISTS: messages.files.exists,
            TOO_MANY_FILES: messages.files.many,
          },
        }}
        problems={refusal && [format(messages.problems[refusal.problem], { file: refusal.file })]}
      />
      {stalled && (
        <Actions>
          <Button onClick={onRetry}>{messages.retry}</Button>
        </Actions>
      )}
      <Status>{file && !about ? status : ""}</Status>
    </>
  )
}
