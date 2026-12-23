import { cn } from "@trustytoolkit/utils/cn"
import type { ComponentProps } from "react"

type Props = ComponentProps<"div"> & { active?: boolean }

/** Reclaim the illustration's space while the user is working. */
export const Workspace = ({ active, className, ...props }: Props) => (
  <div
    data-workspace-active={active || undefined}
    className={cn("flex flex-col gap-5 text-left", className)}
    {...props}
  />
)
