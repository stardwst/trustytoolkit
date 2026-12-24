import type { Quality } from "./resolution.ts"

/** The kind of image, by the ending of its files. */
export type Format = "jpg" | "png"

/** What shows where a page draws nothing. */
export type Background = "white" | "transparent"

export type Settings = { quality: Quality; background: Background }
