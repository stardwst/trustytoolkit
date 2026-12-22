import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

/** Joins class names and settles conflicting Tailwind utilities, the last one winning. */
export const cn = (...values: ClassValue[]): string => twMerge(clsx(values))
