import { beginningOf } from "@trustytoolkit/utils/beginning"
import { isLong, joinedWith } from "@trustytoolkit/utils/paste"
import type { ChangeEvent, ClipboardEvent } from "react"

import { useTyped } from "./typed.ts"

/**
 * `useTyped` for text of any length. Of a text that would make the browser slow, the text area has only
 * the beginning, and nobody can change it there. `text` has all of it.
 */
export const useLongText = () => {
  const { area, text, setText, empty } = useTyped()
  const isCut = isLong(text)

  const take = (target: HTMLTextAreaElement, all: string) => {
    if (isLong(all)) target.value = beginningOf([all])
    setText(all)
  }

  const onPaste = (event: ClipboardEvent<HTMLTextAreaElement>) => {
    if (isCut) return
    const all = joinedWith(event.currentTarget, event.clipboardData.getData("text/plain"))
    if (!isLong(all)) return
    // The browser would need seconds to put all of it there.
    event.preventDefault()
    take(event.currentTarget, all)
  }

  return {
    area,
    text,
    empty,
    /** Whether only the beginning is in the text area. */
    isCut,
    /** For the text area, next to its `ref`. */
    typing: {
      readOnly: isCut,
      onPaste,
      onChange: ({ target }: ChangeEvent<HTMLTextAreaElement>) => take(target, target.value),
    },
  }
}
