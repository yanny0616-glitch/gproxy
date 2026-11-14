//! A usage record or log entry as a phone row.
//!
//! The generic row card lists every column as label and value, which for a
//! log is eight lines a row and two rows a screen. A record needs four: when
//! and how it ended, which model, where it went, and its figures.

import type { ReactNode } from "react"
import { TimeCell } from "@/components/cells"

export function RecordCard({ time, title, warn, aside, where, figures, select, onOpen }: {
  time: number
  title: string
  /** A line that should not be missed: a mismatched model, a failure reason. */
  warn?: string | null
  /** The row's verdict, top right: a status, a cost. */
  aside: ReactNode
  /** Provider and credential, as two nodes. */
  where?: ReactNode
  figures: Array<[string, string]>
  select?: ReactNode
  onOpen: () => void
}) {
  return (
    <div data-slot="row-card" role="button" tabIndex={0} className="flex cursor-pointer flex-col gap-1 rounded-2xl bg-card px-3.5 py-2.5 text-sm ring-1 ring-foreground/10" onClick={event => { if (!(event.target as HTMLElement).closest("button, [role='checkbox']")) onOpen() }} onKeyDown={event => { if (event.key === "Enter" && event.target === event.currentTarget) onOpen() }}>
      <div className="flex items-center gap-2">
        {select}
        <span className="min-w-0 flex-1 truncate font-mono text-[0.8125rem] font-semibold">{title}</span>
        <span className="shrink-0">{aside}</span>
      </div>
      {warn ? <div className="truncate text-xs text-destructive">{warn}</div> : null}
      {where ? <div className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground [&>*]:min-w-0 [&>*]:truncate [&>*:first-child]:shrink-0">{where}</div> : null}
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 text-xs text-muted-foreground tabular-nums">
        <TimeCell value={time} />
        {figures.map(([label, value]) => <span key={label}>{label} <span className="font-medium text-foreground">{value}</span></span>)}
      </div>
    </div>
  )
}
