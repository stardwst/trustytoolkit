import { cn } from "@trustytoolkit/utils/cn"
import type { ComponentProps } from "react"

import { Icon, type IconName } from "./Icon.tsx"

type Props = Omit<ComponentProps<"button">, "children"> & { icon: IconName; label: string }

export const IconButton = ({ icon, label, className, ...props }: Props) => (
  <button
    type="button"
    aria-label={label}
    title={label}
    className={cn(
      "inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center hover:bg-line/40 disabled:cursor-not-allowed disabled:opacity-35",
      className,
    )}
    {...props}
  >
    <Icon name={icon} />
  </button>
)
