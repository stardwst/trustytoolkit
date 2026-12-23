import { Input } from "@trustytoolkit/design-system/field"
import { format } from "@trustytoolkit/utils/i18n"
import { useState } from "react"

import { IconButton } from "./IconButton.tsx"
import type { Messages } from "./tool.ts"

type Props = {
  /** Counted from 0. */
  page: number
  pages: number
  messages: Messages["page"]
  onTurn: (page: number) => void
}

/** Leads from page to page, or straight to one by its number. */
export const PageNav = ({ page, pages, messages, onTurn }: Props) => {
  /** What is being typed. It isn't always a page yet, such as when it is empty. */
  const [draft, setDraft] = useState<string>()

  const type = (text: string) => {
    setDraft(text)
    const number = Number(text)
    if (Number.isInteger(number) && number >= 1 && number <= pages) onTurn(number - 1)
  }

  return (
    <nav aria-label={messages.label} className="flex items-center justify-center gap-2">
      <IconButton
        icon="left"
        label={messages.previous}
        disabled={page === 0}
        onClick={() => onTurn(page - 1)}
      />
      <label className="flex items-center gap-2">
        {messages.label}
        <Input
          inputMode="numeric"
          autoComplete="off"
          value={draft ?? String(page + 1)}
          onChange={(event) => type(event.target.value)}
          onBlur={() => setDraft(undefined)}
          className="w-14 text-center"
        />
      </label>
      <span>{format(messages.count, { count: pages })}</span>
      <IconButton
        icon="right"
        label={messages.next}
        disabled={page === pages - 1}
        onClick={() => onTurn(page + 1)}
      />
    </nav>
  )
}
