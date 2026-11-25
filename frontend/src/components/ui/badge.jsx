import * as React from "react"
import { cva } from "class-variance-authority"
import { Slot } from "radix-ui"
import { cn } from "@/lib/utils"

const badgeVariants = cva(
  "inline-flex w-fit shrink-0 items-center justify-center gap-1 rounded-full border border-transparent px-2.5 py-0.5 text-xs font-bold tracking-wide uppercase whitespace-nowrap",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground",
        secondary: "bg-muted text-muted-foreground border-border",
        info: "bg-[var(--dark-info-bg)] border-[var(--dark-info-border)] text-[var(--dark-info-text)]",
        success: "bg-[var(--dark-success-bg)] border-[var(--dark-success-border)] text-[var(--dark-success-text)]",
        warning: "bg-[var(--dark-warning-bg)] border-[var(--dark-warning-border)] text-[var(--dark-warning-text)]",
        error: "bg-[var(--dark-error-bg)] border-[var(--dark-error-border)] text-[var(--dark-error-text)]",
        accent: "bg-[var(--brand-accent-400)] text-[var(--brand-navy-950)]",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

function Badge({ className, variant = "default", asChild = false, ...props }) {
  const Comp = asChild ? Slot.Root : "span"
  return (
    <Comp
      data-slot="badge"
      data-variant={variant}
      className={cn(badgeVariants({ variant }), className)}
      {...props}
    />
  )
}

export { Badge, badgeVariants }
