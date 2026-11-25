import * as React from "react"
import { cva } from "class-variance-authority"
import { cn } from "@/lib/utils"

const alertVariants = cva(
  "relative w-full rounded-[12px] border border-l-4 px-4 py-3 text-sm leading-relaxed",
  {
    variants: {
      variant: {
        info: "bg-[var(--color-primary-tint)] border-[var(--color-primary)] text-[var(--text-primary)]",
        success: "bg-[var(--color-success-bg)] border-[var(--color-success-border)] text-[var(--color-success-text)]",
        warning: "bg-[var(--color-warning-bg)] border-[var(--color-warning-border)] text-[var(--color-warning-text)]",
        error: "bg-[var(--color-error-bg)] border-[var(--color-error-border)] text-[var(--color-error-text)]",
      },
    },
    defaultVariants: {
      variant: "info",
    },
  }
)

function Alert({ className, variant = "info", ...props }) {
  return (
    <div
      data-slot="alert"
      role={variant === "error" ? "alert" : "status"}
      className={cn(alertVariants({ variant }), `ib-alert ib-alert--${variant}`, className)}
      {...props}
    />
  )
}

function AlertTitle({ className, ...props }) {
  return <p data-slot="alert-title" className={cn("m-0 mb-1 font-bold", className)} {...props} />
}

function AlertDescription({ className, ...props }) {
  return <div data-slot="alert-description" className={cn("text-sm", className)} {...props} />
}

export { Alert, AlertDescription, AlertTitle }
