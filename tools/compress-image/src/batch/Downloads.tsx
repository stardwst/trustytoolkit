import { Button } from "@trustytoolkit/design-system/button"
import { format } from "@trustytoolkit/utils/i18n"
import { downloadZip } from "client-zip"
import { useEffect, useMemo, useState } from "react"

import { distinct } from "../image/names.ts"

export type Download = { name: string; blob: Blob }

export type DownloadMessages = {
  download: string
  /** Names a file's own link for screen readers: `Download {file}`. */
  downloadFile: string
  downloadAll: string
}

/** An address for a file made on this page, for as long as it is shown. */
const useUrl = (blob: Blob): string => {
  const url = useMemo(() => URL.createObjectURL(blob), [blob])
  useEffect(() => () => URL.revokeObjectURL(url), [url])
  return url
}

/** One file's own link, for its row in the list. */
export const DownloadLink = ({
  file: { name, blob },
  messages,
}: {
  file: Download
  messages: DownloadMessages
}) => (
  <a
    href={useUrl(blob)}
    download={name}
    aria-label={format(messages.downloadFile, { file: name })}
    className="inline-flex min-h-6 items-center font-medium text-accent underline"
  >
    {messages.download}
  </a>
)

const MainLink = ({ file, label }: { file: Download; label: string }) => (
  <Button asChild>
    <a href={useUrl(file.blob)} download={file.name}>
      {label}
    </a>
  </Button>
)

/** Several files as one, put together on the device. They are stored as they are. */
const useArchive = (files: readonly Download[]): Blob | undefined => {
  const [archive, setArchive] = useState<Blob>()
  useEffect(() => {
    if (files.length < 2) return
    let outdated = false
    const names = distinct(files.map(({ name }) => name))
    const entries = files.map(({ blob }, index) => ({
      name: names[index] ?? "",
      input: blob,
      lastModified: new Date(),
    }))
    downloadZip(entries)
      .blob()
      .then((blob) => {
        if (!outdated) setArchive(blob)
      })
      // Each file still has its own link.
      .catch(() => {})
    return () => {
      outdated = true
      setArchive(undefined)
    }
  }, [files])
  return archive
}

type Props = {
  files: readonly Download[]
  /** What the file with all of them is called. */
  archive: string
  messages: DownloadMessages
}

/** The main download: the file itself, or all of them in a ZIP. */
export const Downloads = ({ files, archive: name, messages }: Props) => {
  const archive = useArchive(files)
  const all = useMemo(() => archive && { name, blob: archive }, [name, archive])
  const [only] = files
  if (files.length === 1 && only) return <MainLink file={only} label={messages.download} />
  return all && <MainLink file={all} label={messages.downloadAll} />
}
