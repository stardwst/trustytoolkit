import type { Locale } from "@trustytoolkit/utils/i18n"

import { en } from "./en.ts"

export type Messages = typeof en

/** The shell's own texts. Every language needs all of them; a tool may be translated later. */
export const messages: Record<Locale, Messages> = { en }
