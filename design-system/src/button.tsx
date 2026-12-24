import { ark, type HTMLArkProps } from "@ark-ui/react/factory"
import { cn } from "@trustytoolkit/utils/cn"
import type { RefAttributes } from "react"

const variants = {
  solid: "action-primary",
  outline: "min-h-11 gap-2 border border-accent px-5 font-semibold text-accent hover:bg-surface",
}

export type ButtonProps = HTMLArkProps<"button"> &
  RefAttributes<HTMLButtonElement> & { variant?: keyof typeof variants }

/**
 * Firefox brings back whether a button was disabled, for somebody who comes back or reloads, and React
 * doesn't notice. This is how a page turns that off, though React's types only know it for fields.
 */
const forgetful = { autoComplete: "off" }

/** A button, or with `asChild` a link that looks like one. */
export const Button = ({ variant = "solid", asChild, className, ...props }: ButtonProps) => (
  <ark.button
    {...(asChild ? { asChild } : { type: "button", ...forgetful })}
    className={cn(
      "inline-flex cursor-pointer items-center justify-center",
      "disabled:cursor-not-allowed disabled:border-line disabled:bg-surface disabled:text-muted disabled:shadow-none",
      "forced-colors:disabled:border-dashed forced-colors:disabled:border-[GrayText] forced-colors:disabled:text-[GrayText]",
      variants[variant],
      className,
    )}
    {...props}
  />
)
