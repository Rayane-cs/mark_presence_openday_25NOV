import * as React from "react"
import { cn } from "@/lib/utils"

function ChartWrapper({ title, subtitle, className, children }) {
  return (
    <section
      data-slot="chart-wrapper"
      className={cn(
        "ib-admin-dark ib-card ib-card--dark ib-chart-card rounded-[16px] border border-border bg-card p-5 text-card-foreground",
        className
      )}
    >
      {(title || subtitle) && (
        <header className="ib-card-header">
          <div className="ib-card-header-top">
            <div>
              {title && <h2 className="ib-card-title">{title}</h2>}
              {subtitle && <p className="ib-card-subtitle">{subtitle}</p>}
            </div>
          </div>
        </header>
      )}
      {children}
    </section>
  )
}

export { ChartWrapper }
