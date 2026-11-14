import { useState, type ReactNode } from "react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { ChevronLeft, ChevronRight, PanelRightOpen, RefreshCw } from "lucide-react"
import * as history from "@/api/observation"
import { DataTable } from "@/components/data-table"
import { TimeCell } from "@/components/cells"
import { DetailModeSwitch, JsonBlock, type DetailMode } from "@/components/detail-view"
import { ManagementDialog } from "@/components/management-dialog"
import { Page, PageHeader } from "@/components/page"
import { EmptyNotice, QueryState } from "@/components/state"
import { UsageCredentialCell, UsageProviderCell } from "@/components/usage-upstream"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import type { LogEntryDto } from "@/generated/sdk"
import { formatDurationMs } from "@/lib/format"
import { cn } from "@/lib/utils"
import { HistoryFilters, type HistoryFilter } from "./filters"
import { useHistoryBatch } from "./history-batch"
import { LogDetailView, StatusBadge } from "./log-detail"
import { RecordCard } from "./record-card"

type Cursor = { cursor?: number; cursorId?: string }

function LogDetail({ id, side, mode }: { id: string; side: history.LogSide; mode: DetailMode }) {
  const result = useQuery({ queryKey: ["admin", "logs", side, id], queryFn: async () => {
    if (side === "downstream") { const data = await history.detail(id); return { raw: data as unknown, records: [data.downstream, ...data.upstream], events: data.events, truncated: data.eventsTruncated, usage: data.usage } }
    const data = await history.capture(id)
    return { raw: data as unknown, records: [data.record], events: data.events, truncated: data.eventsTruncated, usage: [] }
  } })
  return <QueryState isPending={result.isPending} error={result.error}>{result.data
    ? mode === "json" ? <JsonBlock value={result.data.raw} className="max-h-none" /> : <LogDetailView {...result.data} />
    : null}</QueryState>
}

function LogsPage({ side }: { side: history.LogSide }) {
  const { t, i18n } = useTranslation()
  const [filter, setFilter] = useState<HistoryFilter>({})
  const [cursors, setCursors] = useState<Cursor[]>([{}])
  const [selected, setSelected] = useState<string | null>(null)
  const [mode, setMode] = useState<DetailMode>("layout")
  const list = useQuery({ queryKey: ["admin", "logs", side, filter, cursors.at(-1)], queryFn: () => history.logs(side, { ...filter, ...cursors.at(-1), limit: 50 }) })
  const client = useQueryClient()
  const batch = useHistoryBatch({ context: JSON.stringify([side, filter, cursors.at(-1)]), rows: list.data?.items ?? [], remove: ids => history.deleteLogs(side, ids), clear: () => history.clearLogs(side), onDeleted: async () => {
    setCursors([{}])
    await client.invalidateQueries({ queryKey: ["admin", "logs", side] })
  } })
  const open = (row: LogEntryDto) => { setMode("layout"); setSelected(row.requestId) }
  const next = list.data?.nextCursor != null && list.data.nextCursorId ? { cursor: list.data.nextCursor, cursorId: list.data.nextCursorId } : null
  return <Page><PageHeader title={t(side === "downstream" ? "nav.downstreamLogs" : "nav.upstreamLogs")} actions={<>{batch.actions}<Button variant="outline" size="sm" onClick={() => void list.refetch()}><RefreshCw data-icon="inline-start" className={cn(list.isFetching && "animate-spin")} />{t("observation.refresh")}</Button></>} />
    <HistoryFilters logs reasons={side === "upstream"} onApply={value => { setFilter(value); setCursors([{}]) }} />
    {batch.toolbar}
    {/* A log entry has eleven attributes. The row keeps the ones it is scanned
        by — when, how it ended, which model, where it went — and everything
        else is in the detail view, so the table never needs a sideways scroll. */}
    <QueryState isPending={list.isPending} error={list.error}><DataTable fit renderCard={row => <RecordCard select={batch.column[0]?.cell(row)} onOpen={() => open(row)} time={row.startedAtMs} title={row.model ?? row.requestUrl ?? "—"} warn={row.reason ? t(`observation.reasons.${row.reason}`, { defaultValue: row.reason }) : null} aside={<StatusBadge status={row.responseStatus} state={row.state} />} where={row.providerId ? <><UsageProviderCell id={row.providerId} /><UsageCredentialCell id={row.credentialId} /></> : null} figures={[[t("fields.operation"), row.operation ? t(`operation.${row.operation}`, { defaultValue: row.operation }) : "—"], [t("fields.durationMs"), row.endedAtMs === null ? "—" : formatDurationMs(row.endedAtMs - row.startedAtMs, i18n.language)]]} />} rows={list.data?.items ?? []} rowKey={row => row.requestId} empty={<EmptyNotice title={t("requests.emptyTitle")} />} onRowClick={open} columns={[
      ...batch.column,
      { key: "startedAtMs", className: "w-32", cell: row => <TimeCell value={row.startedAtMs} /> },
      { key: "responseStatus", header: t("observation.state"), className: "w-24", cell: row => <StatusBadge status={row.responseStatus} state={row.state} /> },
      { key: "model", header: t("observation.model"), cell: row => <Stack top={<span className="font-mono text-[0.8125rem]">{row.model ?? "—"}</span>} bottom={row.operation ? t(`operation.${row.operation}`, { defaultValue: row.operation }) : row.requestUrl ?? "—"} /> },
      { key: "providerId", className: "hidden xl:table-cell", cell: row => <Stack top={<UsageProviderCell id={row.providerId} />} bottom={<UsageCredentialCell id={row.credentialId} />} /> },
      { key: "userId", className: "hidden 2xl:table-cell 2xl:w-24", cell: row => <span className="font-mono text-xs text-muted-foreground" title={row.userId ?? undefined}>{row.userId ?? "—"}</span> },
      ...(side === "upstream" ? [{ key: "reason", header: t("observation.reason"), className: "hidden lg:table-cell lg:w-36", cell: (row: LogEntryDto) => row.reason ? <Badge variant="outline" className="max-w-full"><span className="truncate">{t(`observation.reasons.${row.reason}`, { defaultValue: row.reason })}</span></Badge> : <span className="text-muted-foreground">—</span> }] : []),
      { key: "durationMs", className: "w-24 text-right tabular-nums", cell: row => row.endedAtMs === null ? "—" : formatDurationMs(row.endedAtMs - row.startedAtMs, i18n.language) },
    ]} actions={row => <Button size="icon-sm" variant="ghost" aria-label={`${t("observation.detail")}: ${row.requestId}`} title={t("observation.detail")} onClick={() => open(row)}><PanelRightOpen /></Button>} />
      <nav className="flex items-center justify-end gap-1" aria-label={t("observation.next")}>
        <Button variant="ghost" size="icon-sm" aria-label={t("observation.previous")} title={t("observation.previous")} disabled={cursors.length === 1 || list.isFetching} onClick={() => setCursors(cursors.slice(0, -1))}><ChevronLeft /></Button>
        <span className="min-w-6 text-center text-sm text-muted-foreground tabular-nums">{cursors.length}</span>
        <Button variant="ghost" size="icon-sm" aria-label={t("observation.next")} title={t("observation.next")} disabled={!next || list.isFetching} onClick={() => { if (next) setCursors([...cursors, next]) }}><ChevronRight /></Button>
      </nav>
    </QueryState>
    {selected ? <ManagementDialog className="sm:max-w-4xl" title={t(side === "downstream" ? "nav.downstreamLogs" : "nav.upstreamLogs")} titleAside={<DetailModeSwitch value={mode} onChange={setMode} />} onClose={() => setSelected(null)}>
      <LogDetail id={selected} side={side} mode={mode} />
    </ManagementDialog> : null}
  </Page>
}

/** Two attributes in one cell: the one a row is scanned by, and its qualifier. */
function Stack({ top, bottom }: { top: ReactNode; bottom: ReactNode }) {
  return <div className="flex min-w-0 flex-col leading-tight"><span className="truncate">{top}</span><span className="truncate text-xs font-normal text-muted-foreground">{bottom}</span></div>
}

export function DownstreamLogsPage() { return <LogsPage side="downstream" /> }
export function UpstreamLogsPage() { return <LogsPage side="upstream" /> }
