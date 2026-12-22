import { ark, type HTMLArkProps } from "@ark-ui/react/factory"
import { cn } from "@trustytoolkit/utils/cn"

const variants = {
  // High contrast mode would put a box in the page's color behind the text, which has that color too.
  solid:
    "not-disabled:forced-color-adjust-none bg-brand text-on-brand shadow-key hover:bg-brand-strong active:translate-y-px active:shadow-none",
  outline:
    "border-edge bg-surface text-ink hover:border-brand hover:bg-brand-soft active:translate-y-px",
  ghost: "text-ink hover:bg-sunken",
}

const sizes = {
  md: "px-5",
  /** For a single icon. Name the button with `aria-label`. */
  icon: "w-control shrink-0",
}

export type ButtonProps = HTMLArkProps<"button"> & {
  variant?: keyof typeof variants
  size?: keyof typeof sizes
}

/** A button, or with `asChild` a link that looks like one. */
export const Button = ({
  variant = "solid",
  size = "md",
  asChild,
  className,
  ...props
}: ButtonProps) => (
  <ark.button
    {...(asChild ? { asChild } : { type: "button" })}
    className={cn(
      "inline-flex min-h-control cursor-pointer items-center justify-center gap-2 rounded-md border border-transparent font-semibold focus-gap transition-colors duration-150",
      "[&_svg]:size-5 [&_svg]:shrink-0",
      variants[variant],
      sizes[size],
      "disabled:cursor-not-allowed disabled:border-transparent disabled:bg-sunken disabled:text-muted disabled:shadow-none disabled:active:translate-y-0",
      variant === "ghost" && "disabled:bg-transparent disabled:opacity-40",
      className,
    )}
    {...props}
  />
)
