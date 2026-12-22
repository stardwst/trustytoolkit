import { clsx, type ClassValue } from "clsx"
import { extendTailwindMerge } from "tailwind-merge"

/** The theme's own names, which would otherwise be taken for colors. */
const merge = extendTailwindMerge({
  extend: {
    theme: {
      shadow: ["key", "raised", "overlay"],
      spacing: ["control"],
      text: ["lead", "heading", "title"],
    },
  },
})

/** Joins class names and settles conflicting Tailwind utilities, the last one winning. */
export const cn = (...values: ClassValue[]): string => merge(clsx(values))
