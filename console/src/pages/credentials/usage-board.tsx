//! Every credential's upstream quota on one page.
//!
//! Upstream ships this reading three levels down: a provider, its credential
//! table, one row's dialog, and a tab inside that dialog. An operator who
//! wants to know "which of my accounts still has room" had to open each row in
//! turn. Here the question is the page: one card per credential, across all
//! providers, each showing the windows this instance has already observed.
//!
//! A card reads only what is stored (`GET …/quota`), so opening the page costs
//! the upstream nothing. Asking the upstream is an explicit act — the refresh
//! on a card, or "refresh all", which walks the visible cards a few at a time.

import { useMemo, useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { RefreshCw, Search } from "lucide-react"
import type { TFunction } from "i18next"
import { credentials } from "@/api/configuration"
import { credentialDirectory, credentialQuota, probeQuota } from "@/api/credentials"
import type { CredentialCycleDto, CredentialDto, CycleBalanceDto } from "@/generated/sdk"
import type { CredentialProviderDto } from "@/generated/app"
import { ManagementDialog } from "@/components/management-dialog"
import { Page, PageHeader } from "@/components/page"
import { EmptyNotice, ErrorNotice, QueryState } from "@/components/state"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group"
import { Progress } from "@/components/ui/progress"
import { Skeleton } from "@/components/ui/skeleton"
import { formatCost, formatInstant, formatNumber, formatPercent } from "@/lib/format"
import { cn } from "@/lib/utils"
import { UpstreamQuota } from "./upstream"
import { quotaWindowName } from "./upstream-label"

/** How many upstream probes "refresh all" keeps in flight at once. */
const PROBE_CONCURRENCY = 3

type Row = { credential: CredentialDto; provider: CredentialProviderDto }

const providerLabel = (provider: CredentialProviderDto) => provider.displayName ?? provider.name
const credentialLabel = (credential: CredentialDto) => credential.label ?? credential.id

function windowTitle(cycle: CredentialCycleDto, t: TFunction) {
  if (cycle.windowId === "month") return t("limits.monthCycle")
  if (cycle.windowId === "codex_credits") return t("limits.codexCredits")
  if (cycle.windowId.endsWith("_primary")) return t("limits.primaryQuota")
  if (cycle.windowId.endsWith("_secondary")) return t("limits.secondaryQuota")
  const name = quotaWindowName(cycle.windowId, t, cycle.balance?.label)
  return name === cycle.windowId ? cycle.balance?.label ?? name : name
}

/** A balance-reporting credential's remaining amount, in its own unit. */
function balanceAmount(balance: CycleBalanceDto, language: string) {
  if (balance.remaining == null) return "—"
  if (balance.unit === "USD") return formatCost(balance.remaining, language)
  return `${formatNumber(balance.remaining, language)}${balance.unit ? ` ${balance.unit}` : ""}`
}

const toneOf = (percent: number) => percent >= 100 ? "destructive" : percent >= 80 ? "warning" : "success"

export function CredentialUsagePage() {
  const { t } = useTranslation()
  const client = useQueryClient()
  const directory = useQuery({ queryKey: ["credential-providers"], queryFn: credentialDirectory })
  const list = useQuery({ queryKey: ["admin", "/credentials", "usage-board"], queryFn: () => credentials.list({ pageSize: 500 }) })
  const [providerId, setProviderId] = useState<string | null>(null)
  const [search, setSearch] = useState("")
  const [detail, setDetail] = useState<Row | null>(null)

  const rows = useMemo<Row[]>(() => {
    const byId = new Map((directory.data ?? []).map(provider => [provider.id, provider]))
    return (list.data?.items ?? []).flatMap(credential => {
      const provider = byId.get(credential.providerId)
      return provider ? [{ credential, provider }] : []
    })
  }, [directory.data, list.data])
  const counts = useMemo(() => {
    const result = new Map<string, number>()
    for (const row of rows) result.set(row.provider.id, (result.get(row.provider.id) ?? 0) + 1)
    return result
  }, [rows])
  const needle = search.trim().toLowerCase()
  const visible = rows.filter(row =>
    (providerId == null || row.provider.id === providerId)
    && (!needle || `${credentialLabel(row.credential)} ${providerLabel(row.provider)}`.toLowerCase().includes(needle)))
  const probeable = visible.filter(row => row.provider.enabled && row.provider.capabilities.quotaQuery && row.credential.hasSecret)

  const refreshAll = useMutation({
    mutationFn: async () => {
      const queue = [...probeable]
      const failures: unknown[] = []
      await Promise.all(Array.from({ length: Math.min(PROBE_CONCURRENCY, queue.length) }, async () => {
        for (let row = queue.shift(); row; row = queue.shift()) {
          try { await probeQuota(row.credential.id) } catch (error) { failures.push(error) }
        }
      }))
      await client.invalidateQueries({ queryKey: ["credential-quota"] })
      // One failed account must not hide the others' fresh readings; the
      // first error is still surfaced so a silent total failure cannot happen.
      if (failures.length && failures.length === probeable.length) throw failures[0]
    },
  })

  const providersWithCredentials = (directory.data ?? []).filter(provider => counts.has(provider.id))
  return (
    <Page>
      <PageHeader title={t("nav.credential-usage")} actions={
        <Button variant="outline" disabled={!probeable.length || refreshAll.isPending} onClick={() => refreshAll.mutate()}>
          <RefreshCw data-icon="inline-start" className={cn(refreshAll.isPending && "animate-spin")} />{t("credentialUsage.refreshAll")}
        </Button>
      } />
      <QueryState isPending={directory.isPending || list.isPending} error={directory.error ?? list.error}>
        {refreshAll.error ? <ErrorNotice error={refreshAll.error} /> : null}
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:flex-wrap md:px-0" role="group" aria-label={t("nav.providers")}>
            <FilterChip active={providerId == null} count={rows.length} onClick={() => setProviderId(null)}>{t("credentialUsage.allProviders")}</FilterChip>
            {providersWithCredentials.map(provider => (
              <FilterChip key={provider.id} active={providerId === provider.id} count={counts.get(provider.id) ?? 0} onClick={() => setProviderId(provider.id)}>{providerLabel(provider)}</FilterChip>
            ))}
          </div>
          <InputGroup className="md:w-64">
            <InputGroupAddon><Search aria-hidden="true" /></InputGroupAddon>
            <InputGroupInput value={search} onChange={event => setSearch(event.target.value)} placeholder={t("credentialUsage.search")} aria-label={t("credentialUsage.search")} />
          </InputGroup>
        </div>
        {visible.length === 0 ? <EmptyNotice title={t(rows.length ? "credentialUsage.noMatch" : "credentialUsage.noCredentials")} /> : (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {visible.map(row => <UsageCard key={row.credential.id} row={row} onOpen={() => setDetail(row)} />)}
          </div>
        )}
      </QueryState>
      {detail ? (
        <ManagementDialog className="sm:max-w-3xl" title={`${credentialLabel(detail.credential)} · ${providerLabel(detail.provider)}`} onClose={() => setDetail(null)}>
          <UpstreamQuota id={detail.credential.id} provider={detail.provider} />
        </ManagementDialog>
      ) : null}
    </Page>
  )
}

function FilterChip({ active, count, onClick, children }: { active: boolean; count: number; onClick: () => void; children: string }) {
  return (
    <Button variant={active ? "default" : "outline"} size="sm" className="shrink-0" aria-pressed={active} onClick={onClick}>
      {children}<span className="tabular-nums opacity-70">{count}</span>
    </Button>
  )
}

function UsageCard({ row: { credential, provider }, onOpen }: { row: Row; onOpen: () => void }) {
  const { t, i18n } = useTranslation()
  const client = useQueryClient()
  const id = credential.id
  const saved = useQuery({ queryKey: ["credential-quota", id], queryFn: () => credentialQuota(id) })
  const probe = useMutation({
    mutationFn: () => probeQuota(id),
    onSuccess: () => client.invalidateQueries({ queryKey: ["credential-quota", id] }),
  })
  const windows = (saved.data?.cycles ?? []).filter(cycle => cycle.closedAtMs == null)
  const blocked = (saved.data?.blocks.length ?? 0) > 0
  const usable = credential.enabled && provider.enabled && credential.status === "active"
  const canProbe = provider.enabled && provider.capabilities.quotaQuery && credential.hasSecret
  const latest = windows.reduce<number | null>((max, cycle) => cycle.sample ? Math.max(max ?? 0, cycle.sample.atMs) : max, null)
  const resetTime = new Intl.DateTimeFormat(i18n.language, { month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false })
  return (
    <Card className={cn(!usable && "opacity-80")}>
      <CardHeader className="grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3">
        <div className="min-w-0">
          <CardTitle className="truncate" headingLevel={2} title={credentialLabel(credential)}>{credentialLabel(credential)}</CardTitle>
          <p className="truncate text-xs text-muted-foreground" title={providerLabel(provider)}>{providerLabel(provider)}</p>
        </div>
        <div className="flex flex-wrap justify-end gap-1">
          {blocked ? <Badge variant="warning">{t("credentialUsage.blocked")}</Badge> : null}
          {!credential.enabled || !provider.enabled
            ? <Badge variant="secondary">{t("management.disabled")}</Badge>
            : <Badge variant={credential.status === "dead" ? "destructive" : "success"}>{t(`values.${credential.status}`)}</Badge>}
        </div>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col gap-3">
        {probe.error ? <ErrorNotice error={probe.error} /> : null}
        {saved.isPending ? <><Skeleton className="h-8 w-full" /><Skeleton className="h-8 w-full" /></>
          : saved.error ? <ErrorNotice error={saved.error} />
            : windows.length === 0 ? <p className="py-3 text-center text-sm text-muted-foreground">{t("limits.noObservation")}</p>
              : windows.map(cycle => {
                const percent = cycle.sample?.usedPercent != null ? Number(cycle.sample.usedPercent) : null
                const title = windowTitle(cycle, t)
                return (
                  <div key={cycle.id} className="flex flex-col gap-1.5">
                    <div className="flex items-baseline justify-between gap-2 text-sm">
                      <span className="min-w-0 truncate" title={title}>{title}</span>
                      <span className={cn("shrink-0 font-medium tabular-nums", percent != null && percent >= 100 && "text-destructive")}>
                        {percent != null ? formatPercent(percent / 100, i18n.language) : cycle.balance ? balanceAmount(cycle.balance, i18n.language) : formatCost(cycle.costUsd, i18n.language)}
                      </span>
                    </div>
                    {percent != null ? <Progress className="h-2" tone={toneOf(percent)} value={Math.min(100, Math.max(0, percent))} aria-label={title} /> : null}
                    <div className="flex flex-wrap justify-between gap-x-3 text-xs text-muted-foreground tabular-nums">
                      <span>{t("limits.cycleSpent")} {formatCost(cycle.costUsd, i18n.language)}</span>
                      {cycle.endsAtMs != null ? <time dateTime={new Date(cycle.endsAtMs).toISOString()} title={formatInstant(cycle.endsAtMs, i18n.language) ?? undefined}>{t("limits.resetsAt")} {resetTime.format(cycle.endsAtMs)}</time> : null}
                    </div>
                  </div>
                )
              })}
      </CardContent>
      <CardFooter className="flex-wrap justify-between gap-2">
        <span className="min-w-0 truncate text-xs text-muted-foreground">{latest != null ? t("credentialUsage.updatedAt", { at: formatInstant(latest, i18n.language) }) : ""}</span>
        <div className="flex gap-2">
          {canProbe ? <Button variant="ghost" size="sm" disabled={probe.isPending} onClick={() => probe.mutate()}>
            <RefreshCw data-icon="inline-start" className={cn(probe.isPending && "animate-spin")} />{t("credentialUsage.refresh")}
          </Button> : null}
          <Button variant="outline" size="sm" aria-label={`${t("credentialUsage.details")}: ${credentialLabel(credential)}`} onClick={onOpen}>{t("credentialUsage.details")}</Button>
        </div>
      </CardFooter>
    </Card>
  )
}
