//! The page frame: a heading, an optional action, and the body under it.

import type { ReactNode } from "react"
import { cn } from "@/lib/utils"

export function PageHeader({ title, description, actions }: {
  title: string
  /** One line under the title saying what the page is for. */
  description?: string
  actions?: ReactNode
}) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
      <div className="min-w-0">
        <h1 className="text-xl font-semibold tracking-tight wrap-anywhere md:text-2xl">{title}</h1>
        {description ? <p className="mt-1 text-sm text-muted-foreground">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
  )
}

export function Page({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("space-y-4 md:space-y-6", className)}>{children}</div>
}

/** A labelled band inside a page, for the pages that hold more than one thing. */
export function PageSection({ title, actions, children, framed = false }: {
  title: string
  actions?: ReactNode
  children: ReactNode
  /** Draw the body as a panel; for content that has no frame of its own, such as a chart. */
  framed?: boolean
}) {
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-base font-semibold tracking-tight">{title}</h2>
        {actions ? <div className="flex items-center gap-2">{actions}</div> : null}
      </div>
      {framed ? <div data-slot="card" className="space-y-3 rounded-2xl bg-card p-3 ring-1 ring-foreground/10 sm:p-5">{children}</div> : children}
    </section>
  )
}
