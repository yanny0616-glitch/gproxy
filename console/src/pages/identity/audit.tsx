import { usePagination } from "@/lib/use-pagination"
//! The audit trail.
//!
//! Non-channel API operations, including reads; model and vendor service traffic uses request logs.

import { useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { PanelRightOpen, Search, Wrench } from "lucide-react"
import * as admin from "@/api/admin"
import { MCP_TOOL_CALL } from "@/api/mcp"
import { MaybeCell, TimeCell } from "@/components/cells"
import { DataTable, Pagination } from "@/components/data-table"
import { DetailModeSwitch, Facts, JsonBlock, type DetailMode } from "@/components/detail-view"
import { ManagementDialog } from "@/components/management-dialog"
import { Page, PageHeader } from "@/components/page"
import { EmptyNotice, QueryState } from "@/components/state"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group"
import { formatInstant } from "@/lib/format"

type Row = Awaited<ReturnType<typeof admin.audit.list>>["items"][number]

/** An entry's free-form detail as name/value pairs; nested values stay JSON. */
function pairs(detail: unknown): Array<[string, string]> {
  if (detail == null || typeof detail !== "object" || Array.isArray(detail)) return detail == null ? [] : [["", JSON.stringify(detail)]]
  return Object.entries(detail as Record<string, unknown>).map(([name, value]) => [name, typeof value === "string" ? value : JSON.stringify(value)])
}

export function AuditPage() {
  const { t, i18n } = useTranslation()
  const { page, pageSize, setPage, setPageSize } = usePagination("audit")
  const [action, setAction] = useState("")
  const [actor, setActor] = useState("")
  const [selected, setSelected] = useState<Row | null>(null)
  const [mode, setMode] = useState<DetailMode>("layout")

  const filter = {
    page,
    pageSize,
    action: action.trim() || undefined,
    actorUserId: actor.trim() || undefined,
  }
  const list = useQuery({ queryKey: ["admin", "/audit", filter], queryFn: () => admin.audit.list(filter) })
  const open = (row: Row) => { setMode("layout"); setSelected(row) }
  const mono = (value: string) => <code className="font-mono text-xs">{value}</code>

  return (
    <Page>
      <PageHeader title={t("nav.audit")} />
      <div className="flex flex-wrap gap-2">
        <InputGroup className="sm:w-72">
          <InputGroupAddon><Search aria-hidden="true" /></InputGroupAddon>
          <InputGroupInput aria-label={t("fields.action")} placeholder={t("fields.action")} value={action} onChange={(event) => { setAction(event.target.value); setPage(1) }} />
        </InputGroup>
        <InputGroup className="sm:w-72">
          <InputGroupAddon><Search aria-hidden="true" /></InputGroupAddon>
          <InputGroupInput aria-label={t("fields.actorUserId")} placeholder={t("fields.actorUserId")} value={actor} onChange={(event) => { setActor(event.target.value); setPage(1) }} />
        </InputGroup>
        <Button
          variant={action === MCP_TOOL_CALL ? "secondary" : "outline"} size="icon"
          aria-label={t("mcp.toolCalls")} title={t("mcp.toolCalls")} aria-pressed={action === MCP_TOOL_CALL}
          onClick={() => { setAction(action === MCP_TOOL_CALL ? "" : MCP_TOOL_CALL); setPage(1) }}
        ><Wrench /></Button>
      </div>
      <QueryState isPending={list.isPending} error={list.error}>
        <div className="space-y-3">
          <DataTable paginate={false} fit onRowClick={open}
            columns={[
              { key: "createdAtMs", className: "w-32", cell: (row) => <TimeCell value={row.createdAtMs} /> },
              { key: "action", cell: (row) => <span className="font-mono text-[0.8125rem]" title={row.action}>{row.action}</span> },
              {
                key: "outcome",
                className: "w-20",
                cell: (row) => (
                  <Badge variant={row.outcome === "ok" ? "success" : "destructive"}>{row.outcome}</Badge>
                ),
              },
              { key: "actorUserId", className: "hidden w-28 lg:table-cell", cell: (row) => <MaybeCell value={row.actorUserId} mono /> },
              { key: "sourceIp", className: "hidden w-36 xl:table-cell", cell: (row) => <MaybeCell value={row.sourceIp} mono /> },
              {
                key: "detail",
                className: "hidden md:table-cell",
                cell: (row) => {
                  const shown = [...(row.entityKind ? [[row.entityKind, row.entityId ?? ""] as [string, string]] : []), ...pairs(row.detail)]
                  return shown.length
                    ? <span className="flex min-w-0 items-center gap-1 overflow-hidden">{shown.slice(0, 3).map(([name, value]) => <Badge key={name} variant="outline" className="max-w-40 shrink-0 font-normal"><span className="text-muted-foreground">{name}</span><span className="truncate font-mono">{value}</span></Badge>)}</span>
                    : <span className="text-muted-foreground">—</span>
                },
              },
            ]}
            rows={list.data?.items ?? []}
            rowKey={(row) => row.id}
            empty={<EmptyNotice title={t("state.emptyTitle")} />}
            actions={row => <Button size="icon-sm" variant="ghost" aria-label={`${t("actions.details")}: ${row.action}`} title={t("actions.details")} onClick={() => open(row)}><PanelRightOpen /></Button>}
          />
          <Pagination page={page} pageSize={pageSize} total={list.data?.total ?? 0} onPage={setPage} onPageSize={setPageSize} />
        </div>
      </QueryState>
      {selected ? <ManagementDialog className="sm:max-w-2xl" title={selected.action} titleAside={<DetailModeSwitch value={mode} onChange={setMode} />} onClose={() => setSelected(null)}>
        {mode === "json" ? <JsonBlock value={selected} className="max-h-none" /> : <Facts items={[
          { label: t("fields.outcome"), value: <Badge variant={selected.outcome === "ok" ? "success" : "destructive"}>{selected.outcome}</Badge> },
          { label: t("fields.createdAtMs"), value: formatInstant(selected.createdAtMs, i18n.language) },
          { label: t("fields.actorUserId"), value: selected.actorUserId ? mono(selected.actorUserId) : "—" },
          { label: t("fields.sourceIp"), value: selected.sourceIp ? mono(selected.sourceIp) : "—" },
          selected.entityKind ? { label: t("fields.entityKind"), value: selected.entityKind } : null,
          selected.entityId ? { label: t("fields.entityId"), value: mono(selected.entityId) } : null,
          ...pairs(selected.detail).map(([name, value]) => ({ label: name || t("fields.detail"), value: mono(value), wide: value.length > 40 })),
        ]} />}
      </ManagementDialog> : null}
    </Page>
  )
}
