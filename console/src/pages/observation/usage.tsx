import { useState, type ReactNode } from "react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import * as history from "@/api/observation"
import { UsagePage } from "@/pages/self/usage"
import { type HistoryFilter } from "./filters"
import { useHistoryBatch } from "./history-batch"
import { PageSection } from "@/components/page"
import { DataTable, Pagination } from "@/components/data-table"
import { UsageProviderCell, UsageCredentialCell } from "@/components/usage-upstream"
import { TimeCell } from "@/components/cells"
import { RecordCard } from "./record-card"
import { EmptyNotice, QueryState } from "@/components/state"
import { usePagination } from "@/lib/use-pagination"
import { formatCacheCreation, formatUsageTokens, totalInputTokens } from "@/lib/usage"
import { formatCost } from "@/lib/format"
import { Search, PanelRightOpen } from "lucide-react"
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group"
import { Button } from "@/components/ui/button"
import { ManagementDialog } from "@/components/management-dialog"
import { DetailModeSwitch, JsonBlock, type DetailMode } from "@/components/detail-view"
import { UsageRecordView } from "./usage-detail"
import type { UsageRecordDto } from "@/generated/sdk"

export function GlobalUsagePage() {
  return <UsagePage global renderRecords={filter => <UsageRecords key={JSON.stringify(filter)} filter={filter} />} />
}

function UsageRecords({ filter }: { filter: HistoryFilter }) {
  const { t, i18n } = useTranslation()
  const locale = i18n.language
  const [requestId, setRequestId] = useState("")
  const { page, pageSize, setPage, setPageSize } = usePagination("usage-records")
  const [selected, setSelected] = useState<UsageRecordDto | null>(null)
  const [mode, setMode] = useState<DetailMode>("layout")
  const records = useQuery({ queryKey: ["admin", "usage-records", filter, requestId, page, pageSize], queryFn: () => history.records({ ...filter, requestId, page, pageSize }) })
  const client = useQueryClient()
  const batch = useHistoryBatch({ context: JSON.stringify([filter, requestId, page, pageSize]), rows: records.data?.items ?? [], remove: history.deleteRecords, clear: history.clearRecords, onDeleted: () => Promise.all([
    client.invalidateQueries({ queryKey: ["admin", "usage-records"] }),
    client.invalidateQueries({ queryKey: ["admin", "usage"] }),
  ]) })
  return <div className="flex flex-col gap-6">
    <PageSection title={t("observation.records")} actions={batch.actions}>
      <InputGroup className="sm:w-80">
        <InputGroupAddon><Search aria-hidden="true" /></InputGroupAddon>
        <InputGroupInput value={requestId} onChange={event => { setRequestId(event.target.value); setPage(1) }} placeholder={t("observation.requestId")} aria-label={t("observation.requestId")} />
      </InputGroup>
      {batch.toolbar}
      {/* A record has fourteen attributes; the row carries the six a reader
          scans for and the rest live in its detail view, so the table fits
          its frame and nothing is behind a sideways scroll. */}
      <QueryState isPending={records.isPending} error={records.error}><DataTable fit renderCard={row => <RecordCard select={batch.column[0]?.cell(row)} onOpen={() => { setMode("layout"); setSelected(row) }} time={row.startedAtMs} title={row.model} warn={row.responseModel !== null && row.responseModel !== row.model ? `→ ${row.responseModel}` : null} aside={<span className="font-semibold tabular-nums">{row.cost === null ? "—" : formatCost(row.cost, locale)}</span>} where={<><UsageProviderCell id={row.exchanges[0]?.providerId ?? null} /><UsageCredentialCell id={row.exchanges[0]?.credentialId ?? null} /></>} figures={[[t("fields.inputTokens"), formatUsageTokens(totalInputTokens(row.tokens), locale, true)], [t("fields.outputTokens"), formatUsageTokens(row.tokens.outputTokens, locale, true)], [t("fields.cachedInputTokens"), formatUsageTokens(row.tokens.cachedInputTokens, locale, true)]]} />} rows={records.data?.items ?? []} rowKey={row => row.requestId} empty={<EmptyNotice title={t("usage.emptyTitle")} />} onRowClick={row => { setMode("layout"); setSelected(row) }} columns={[
        ...batch.column,
        { key: "startedAtMs", className: "w-32", cell: row => <TimeCell value={row.startedAtMs} /> },
        { key: "model", cell: row => <Stack top={<span className="font-mono text-[0.8125rem]">{row.model}</span>} bottom={row.responseModel !== null && row.responseModel !== row.model ? <span className="font-mono text-destructive">→ {row.responseModel}</span> : t(`operation.${row.operation}`, { defaultValue: row.operation })} /> },
        { key: "providerId", className: "hidden xl:table-cell", cell: row => <Stack top={<UsageProviderCell id={row.exchanges[0]?.providerId ?? null} />} bottom={<UsageCredentialCell id={row.exchanges[0]?.credentialId ?? null} />} /> },
        { key: "userId", className: "hidden 2xl:table-cell 2xl:w-24", cell: row => <span className="font-mono text-xs text-muted-foreground" title={row.userId ?? undefined}>{row.userId ?? "—"}</span> },
        { key: "inputTokens", header: `${t("fields.inputTokens")} / ${t("fields.outputTokens")}`, className: "w-24 text-right tabular-nums", cell: row => <Stack top={formatUsageTokens(totalInputTokens(row.tokens), locale, true)} bottom={formatUsageTokens(row.tokens.outputTokens, locale, true)} /> },
        { key: "cachedInputTokens", header: `${t("fields.cachedInputTokens")} / ${t("fields.cacheCreationTokens")}`, className: "hidden lg:table-cell lg:w-48 text-right tabular-nums", cell: row => <Stack top={formatUsageTokens(row.tokens.cachedInputTokens, locale, true)} bottom={formatCacheCreation(row.tokens.cacheCreation, locale, t("usage.unknownTtl"), true)} /> },
        { key: "cost", className: "w-28 text-right font-medium tabular-nums", cell: row => row.cost === null ? "—" : formatCost(row.cost, locale) },
      ]} actions={row => <Button size="icon-sm" variant="ghost" aria-label={`${t("observation.detail")}: ${row.requestId}`} title={t("observation.detail")} onClick={() => { setMode("layout"); setSelected(row) }}><PanelRightOpen /></Button>} />
        <Pagination page={page} pageSize={pageSize} total={records.data?.total ?? 0} onPage={setPage} onPageSize={setPageSize} />
      </QueryState>
    </PageSection>
    {selected ? <ManagementDialog className="sm:max-w-3xl" title={selected.model} titleAside={<DetailModeSwitch value={mode} onChange={setMode} />} onClose={() => setSelected(null)}>
      {mode === "json" ? <JsonBlock value={selected} className="max-h-none" /> : <UsageRecordView record={selected} />}
    </ManagementDialog> : null}
  </div>
}

/** Two attributes in one cell: the one a row is scanned by, and its qualifier. */
function Stack({ top, bottom }: { top: ReactNode; bottom: ReactNode }) {
  return <div className="flex min-w-0 flex-col leading-tight"><span className="truncate">{top}</span><span className="truncate text-xs font-normal text-muted-foreground">{bottom}</span></div>
}
