//! The pieces a record's detail dialog is laid out with.
//!
//! Upstream showed a usage record, a captured request and its headers as one
//! `JSON.stringify` each. That is complete and unreadable: the three numbers
//! an operator opened the dialog for are somewhere in sixty lines of braces.
//! Here a record is laid out — figures as tiles, attributes as a labelled
//! grid, headers as a name/value list, bodies as folding panels — and the raw
//! JSON stays one switch away for the cases where it is the thing wanted.

import { useState, type ReactNode } from "react"
import { useTranslation } from "react-i18next"
import { toast } from "sonner"
import { Check, ChevronRight, Copy } from "lucide-react"
import { Button } from "@/components/ui/button"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { copyText } from "@/lib/copy-text"
import { cn } from "@/lib/utils"

export type DetailMode = "layout" | "json"

/** Laid-out view or raw JSON. Lives in the dialog header, beside the title. */
export function DetailModeSwitch({ value, onChange }: { value: DetailMode; onChange: (mode: DetailMode) => void }) {
  const { t } = useTranslation()
  return (
    <ToggleGroup type="single" variant="outline" size="sm" value={value} onValueChange={next => { if (next) onChange(next as DetailMode) }} aria-label={t("observation.viewMode")}>
      <ToggleGroupItem value="layout">{t("actions.details")}</ToggleGroupItem>
      <ToggleGroupItem value="json">{t("observation.json")}</ToggleGroupItem>
    </ToggleGroup>
  )
}

export function CopyButton({ value, className }: { value: string; className?: string }) {
  const { t } = useTranslation()
  const [copied, setCopied] = useState(false)
  return (
    <Button type="button" variant="ghost" size="icon-xs" className={className} aria-label={t("actions.copy")} title={t("actions.copy")} onClick={async () => {
      try {
        await copyText(value)
        setCopied(true)
        setTimeout(() => setCopied(false), 1500)
      } catch {
        toast.error(t("keys.copyFailed"))
      }
    }}>{copied ? <Check /> : <Copy />}</Button>
  )
}

/** Monospaced text in a well, with its own copy button. */
export function CodeBlock({ text, className }: { text: string; className?: string }) {
  return (
    <div className="relative min-w-0">
      <pre className={cn("max-h-96 overflow-auto rounded-xl bg-muted/60 p-3 pr-10 font-mono text-xs leading-relaxed whitespace-pre-wrap break-all", className)}>{text}</pre>
      <CopyButton value={text} className="absolute top-2 right-2" />
    </div>
  )
}

export function JsonBlock({ value, className }: { value: unknown; className?: string }) {
  return <CodeBlock text={JSON.stringify(value, null, 2)} className={className} />
}

/** One figure with its name: a cost, a duration, a token count. */
export function StatTile({ label, children, sub, className }: { label: string; children: ReactNode; sub?: ReactNode; className?: string }) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-0.5 rounded-xl bg-muted/60 px-3 py-2 sm:gap-1 sm:rounded-2xl sm:px-4 sm:py-3", className)}>
      <span className="truncate text-xs text-muted-foreground">{label}</span>
      <span className="truncate text-base leading-tight font-semibold tabular-nums sm:text-lg">{children}</span>
      {sub ? <span className="truncate text-xs text-muted-foreground tabular-nums">{sub}</span> : null}
    </div>
  )
}

export function DetailSection({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className="flex min-w-0 flex-col gap-2.5">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">{title}</h3>
        {aside}
      </div>
      {children}
    </section>
  )
}

export type Fact = { label: string; value: ReactNode; wide?: boolean; copy?: string }

/** Attributes as label over value. Entries with nothing to say are left out. */
export function Facts({ items, className }: { items: Array<Fact | null | false | undefined>; className?: string }) {
  const shown = items.filter((item): item is Fact => Boolean(item))
  if (!shown.length) return null
  return (
    <dl className={cn("grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3", className)}>
      {shown.map(item => (
        <div key={item.label} className={cn("min-w-0", item.wide && "col-span-full")}>
          <dt className="text-xs text-muted-foreground">{item.label}</dt>
          <dd className="mt-0.5 flex min-w-0 items-start gap-1 text-sm">
            <span className="min-w-0 wrap-anywhere">{item.value}</span>
            {item.copy ? <CopyButton value={item.copy} className="-my-0.5 shrink-0" /> : null}
          </dd>
        </div>
      ))}
    </dl>
  )
}

/** Name/value pairs — HTTP headers — as two aligned columns. */
export function PairList({ pairs }: { pairs: ReadonlyArray<readonly [string, string]> }) {
  return (
    <dl className="grid grid-cols-1 gap-x-4 gap-y-1.5 rounded-xl bg-muted/60 p-3 font-mono text-xs sm:grid-cols-[minmax(0,14rem)_minmax(0,1fr)]">
      {pairs.map(([name, value], index) => (
        <div key={`${name}-${index}`} className="contents">
          <dt className="text-muted-foreground wrap-anywhere">{name}</dt>
          <dd className="mb-1 wrap-anywhere sm:mb-0">{value}</dd>
        </div>
      ))}
    </dl>
  )
}

/** A folding panel: a title row that is always there, a body behind it. */
export function FoldPanel({ title, meta, defaultOpen = false, children }: { title: ReactNode; meta?: ReactNode; defaultOpen?: boolean; children: ReactNode }) {
  return (
    <details open={defaultOpen} className="group/fold min-w-0 rounded-2xl ring-1 ring-foreground/10">
      <summary className="flex cursor-pointer list-none items-center gap-2 rounded-2xl px-4 py-3 text-sm font-medium select-none hover:bg-muted/40 [&::-webkit-details-marker]:hidden">
        <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground transition-transform group-open/fold:rotate-90" />
        <span className="min-w-0 flex-1 truncate">{title}</span>
        {meta ? <span className="flex shrink-0 items-center gap-2 text-xs font-normal text-muted-foreground tabular-nums">{meta}</span> : null}
      </summary>
      <div className="flex flex-col gap-3 px-4 pt-1 pb-4">{children}</div>
    </details>
  )
}
