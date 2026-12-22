import { ark, type HTMLArkProps } from "@ark-ui/react/factory"
import { cn } from "@trustytoolkit/utils/cn"

const variants = {
  solid: "bg-ink text-surface",
  outline: "bg-surface text-ink",
}

export type ButtonProps = HTMLArkProps<"button"> & { variant?: keyof typeof variants }

/** A button, or with `asChild` a link that looks like one. */
export const Button = ({ variant = "solid", asChild, className, ...props }: ButtonProps) => (
  <ark.button
    {...(asChild ? { asChild } : { type: "button" })}
    className={cn(
      "inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 border px-4 font-medium",
      "disabled:cursor-not-allowed disabled:border-dashed disabled:border-muted disabled:bg-surface disabled:text-muted",
      variants[variant],
      className,
    )}
    {...props}
  />
)
