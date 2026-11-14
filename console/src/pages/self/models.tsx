//! The model names this caller may address, and which of them they may call.
//!
//! `providerCount` and `channelIds` are instance configuration and say nothing
//! about another tenant; `permitted` is this caller's own answer, from their
//! permission rules. Both are rendered, because "the name exists but is not
//! yours" and "the name does not exist" are different problems.
//!
//! A caller comes here to find a name and copy it, so the page is a searchable
//! wall of names grouped by channel rather than a paged table of four columns,
//! three of which rarely differ from one row to the next.

import { useMemo, useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { Check, Copy, Lock, Search } from "lucide-react"
import { toast } from "sonner"
import * as portal from "@/api/portal"
import type { PortalModelDto } from "@/generated/app"
import { Page, PageHeader } from "@/components/page"
import { EmptyNotice, QueryState } from "@/components/state"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group"
import { copyText } from "@/lib/copy-text"
import { cn } from "@/lib/utils"

/** Models reachable through no channel at all still need somewhere to sit. */
const NONE = ""

export function ModelsPage() {
  const { t } = useTranslation()
  const list = useQuery({ queryKey: ["portal", "models"], queryFn: portal.models })
  const [search, setSearch] = useState("")
  const [channel, setChannel] = useState<string | null>(null)

  const rows = useMemo(() => list.data ?? [], [list.data])
  const channels = useMemo(() => {
    const counts = new Map<string, number>()
    for (const row of rows) for (const id of row.channelIds.length ? row.channelIds : [NONE]) counts.set(id, (counts.get(id) ?? 0) + 1)
    return [...counts].sort(([a], [b]) => a.localeCompare(b))
  }, [rows])
  const needle = search.trim().toLowerCase()
  const visible = rows.filter(row =>
    (channel == null || (row.channelIds.length ? row.channelIds.includes(channel) : channel === NONE))
    && (!needle || row.name.toLowerCase().includes(needle)))
  const groups = useMemo(() => {
    const result = new Map<string, PortalModelDto[]>()
    for (const row of visible) {
      const id = row.channelIds[0] ?? NONE
      result.set(id, [...(result.get(id) ?? []), row])
    }
    return [...result].sort(([a], [b]) => a.localeCompare(b))
  }, [visible])

  return (
    <Page>
      <PageHeader title={t("nav.models")} />
      <QueryState isPending={list.isPending} error={list.error}>
        {rows.length === 0 ? <EmptyNotice title={t("models.emptyTitle")} /> : <>
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:flex-wrap md:px-0" role="group" aria-label={t("fields.channelIds")}>
              <Chip active={channel == null} count={rows.length} onClick={() => setChannel(null)}>{t("form.all")}</Chip>
              {channels.length > 1 ? channels.map(([id, count]) => <Chip key={id} active={channel === id} count={count} onClick={() => setChannel(id)}>{id || "—"}</Chip>) : null}
            </div>
            <InputGroup className="md:w-72">
              <InputGroupAddon><Search aria-hidden="true" /></InputGroupAddon>
              <InputGroupInput value={search} onChange={event => setSearch(event.target.value)} placeholder={t("actions.search")} aria-label={t("actions.search")} />
            </InputGroup>
          </div>
          {visible.length === 0 ? <EmptyNotice title={t("models.emptyTitle")} /> : groups.map(([id, models]) => (
            <section key={id} className="flex flex-col gap-3" aria-label={id || undefined}>
              {groups.length > 1 || id ? <h2 className="flex items-center gap-2 text-sm font-medium text-muted-foreground">{id || "—"}<span className="tabular-nums opacity-70">{models.length}</span></h2> : null}
              <ul className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
                {models.map(model => <li key={model.name} className="min-w-0"><ModelTile model={model} /></li>)}
              </ul>
            </section>
          ))}
        </>}
      </QueryState>
    </Page>
  )
}

function Chip({ active, count, onClick, children }: { active: boolean; count: number; onClick: () => void; children: string }) {
  return (
    <Button variant={active ? "default" : "outline"} size="sm" className="shrink-0" aria-pressed={active} onClick={onClick}>
      {children}<span className="tabular-nums opacity-70">{count}</span>
    </Button>
  )
}

function ModelTile({ model }: { model: PortalModelDto }) {
  const { t } = useTranslation()
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    try {
      await copyText(model.name)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1500)
    } catch {
      toast.error(t("keys.copyFailed"))
    }
  }
  // The last path segment is the model; what precedes it is the provider
  // prefix, which is the same for every tile in a provider's run of names.
  const slash = model.name.lastIndexOf("/")
  const prefix = slash > 0 ? model.name.slice(0, slash + 1) : ""
  const leaf = slash > 0 ? model.name.slice(slash + 1) : model.name
  return (
    <div data-slot="card" className={cn("group flex h-full items-center gap-3 rounded-2xl bg-card px-4 py-3 ring-1 ring-foreground/10", !model.permitted && "opacity-70")}>
      <span
        role="img"
        aria-label={`${t("fields.permitted")}: ${t(model.permitted ? "values.yes" : "values.no")}`}
        title={`${t("fields.permitted")}: ${t(model.permitted ? "values.yes" : "values.no")}`}
        className={cn("flex size-8 shrink-0 items-center justify-center rounded-xl", model.permitted ? "bg-state-healthy/12 text-state-healthy" : "bg-muted text-muted-foreground")}
      >
        {model.permitted ? <Check className="size-4" /> : <Lock className="size-4" />}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate font-mono text-sm font-medium" title={model.name}>{leaf}</p>
        <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
          {prefix ? <span className="truncate font-mono">{prefix.slice(0, -1)}</span> : null}
          {model.channelIds.length > 1 ? model.channelIds.map(id => <Badge key={id} variant="outline">{id}</Badge>) : null}
          {model.providerCount > 1 ? <span>{t("rules.providerCount", { count: model.providerCount })}</span> : null}
        </p>
      </div>
      <Button variant="ghost" size="icon-sm" className="shrink-0" title={t("actions.copy")} aria-label={`${t("actions.copy")}: ${model.name}`} onClick={() => void copy()}>
        {copied ? <Check /> : <Copy />}
      </Button>
    </div>
  )
}
