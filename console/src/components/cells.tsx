//! The cell shapes every table here repeats.

import { useQuery } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { cn } from "@/lib/utils"
import { formatInstant } from "@/lib/format"

export function BoolCell({ value }: { value: boolean }) {
  const { t } = useTranslation()
  // A dot and a word, not a boxed badge: a column of these is read by colour
  // down the table, and twenty pills in a row is twenty boxes to look past.
  return <span className={cn("inline-flex items-center gap-1.5", !value && "text-muted-foreground")}><span aria-hidden="true" className={cn("size-2 shrink-0 rounded-full", value ? "bg-fill-healthy" : "bg-muted-foreground/35")} />{value ? t("values.yes") : t("values.no")}</span>
}

export function InstantCell({ value }: { value: number | null }) {
  const { i18n } = useTranslation()
  return <span className="whitespace-nowrap text-xs">{formatInstant(value, i18n.language) ?? "—"}</span>
}

/** A row's timestamp at the width a column can spare: day and clock time, with the full instant on hover. */
export function TimeCell({ value }: { value: number }) {
  const { i18n } = useTranslation()
  const short = new Intl.DateTimeFormat(i18n.language, { month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false }).format(new Date(value))
  return <time dateTime={new Date(value).toISOString()} title={formatInstant(value, i18n.language) ?? undefined} className="whitespace-nowrap text-xs tabular-nums">{short}</time>
}

/** A nullable string column: the dash is the answer, not a missing render. */
export function MaybeCell({ value, mono }: { value: string | null; mono?: boolean }) {
  if (value === null || value === "") return <span className="text-muted-foreground">—</span>
  return <span className={mono ? "font-mono text-xs" : undefined}>{value}</span>
}

/**
 * A nullable reference column: the referenced row's name, fetched once per id
 * and shared through the query cache; the raw id when the row can't be read.
 */
export function RefCell<D>({ id, family, name }: { id: string | null; family: { path: string; get: (id: string) => Promise<D> }; name: (row: D) => string }) {
  const row = useQuery({ queryKey: ["admin", family.path, "ref", id], queryFn: () => family.get(id!), enabled: !!id, retry: false, staleTime: 60_000 })
  if (!id) return <MaybeCell value={null} />
  const label = row.data ? name(row.data) : null
  return label ? <span>{label}</span> : <MaybeCell value={id} mono />
}
