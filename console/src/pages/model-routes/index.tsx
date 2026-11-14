//! Model routes as cards: one per served model, with the upstreams it fans
//! out to listed on the card itself.
//!
//! Upstream drew a table of routes whose members sat behind a dialog, so the
//! one thing an operator reads this page for — "where does this model go" —
//! took a click per row. Members are small and few; they belong on the face of
//! the route. Editing them still happens in the dialog.

import { useMemo, useState, type ReactNode } from "react"
import { useQuery } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { ArrowRight, Pencil, Trash2, UsersRound } from "lucide-react"
import { configFamily } from "@/api/config-family"
import { providers as providerFamily } from "@/api/configuration"
import { directory } from "@/api/models"
import type { RouteDto, RouteWrite, RoutePatch, RouteMemberDto, RouteMemberWrite, RouteMemberPatch } from "@/generated/sdk"
import { CollectionPage } from "@/pages/identity/collection"
import { ManagementDialog } from "@/components/management-dialog"
import { BoolCell } from "@/components/cells"
import { ConfirmButton } from "@/components/confirm"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { MemberForm } from "./member-form"

const routes = configFamily<RouteDto, Partial<RouteWrite>, Partial<RoutePatch>>("/routes")
const members = configFamily<RouteMemberDto, Partial<RouteMemberWrite>, Partial<RouteMemberPatch>>("/route-members")
const byPlace = (a: RouteMemberDto, b: RouteMemberDto) => a.tier - b.tier || b.weight - a.weight

export function ModelRoutesPage() {
  const { t } = useTranslation()
  const [selected, setSelected] = useState<RouteDto | null>(null)
  // One read for every card on the page, rather than a request per route.
  const allMembers = useQuery({ queryKey: ["admin", "/route-members", "by-route"], queryFn: () => directory(members) })
  const grouped = useMemo(() => {
    const result = new Map<string, RouteMemberDto[]>()
    for (const member of allMembers.data ?? []) result.set(member.routeId, [...(result.get(member.routeId) ?? []), member])
    for (const list of result.values()) list.sort(byPlace)
    return result
  }, [allMembers.data])
  return <><CollectionPage id="routes" family={routes} searchable rowId={row => row.id} rowLabel={row => row.name}
    columns={[{ key: "name", header: t("modelRoutes.modelName"), cell: row => row.name }, { key: "strategy", cell: row => row.strategy }, { key: "sessionAffinity", cell: row => <BoolCell value={row.sessionAffinity} /> }, { key: "maxAttempts", cell: row => row.maxAttempts }, { key: "enabled", cell: row => <BoolCell value={row.enabled} /> }]}
    fields={[{ name: "name", label: t("modelRoutes.modelName"), kind: "text", required: true }, { name: "strategy", kind: "select", choices: ["round_robin", "weighted", "failover"].map(value => ({ value, label: t(`values.${value}`) })) }, { name: "sessionAffinity", kind: "switch", defaultChecked: false }, { name: "maxAttempts", kind: "number" }, { name: "enabled", kind: "switch" }]}
    renderList={(rows, row) => <ul className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">{rows.map(route => <li key={route.id} className="min-w-0">
      <RouteCard route={route} members={allMembers.isPending ? undefined : grouped.get(route.id) ?? []} control={row.checkbox(route)} onMembers={() => setSelected(route)} onEdit={() => row.edit(route)} onRemove={() => row.remove(route)} />
    </li>)}</ul>}
  />
    {selected ? <RouteDetails route={selected} onClose={() => setSelected(null)} /> : null}
  </>
}

function RouteCard({ route, members: list, control, onMembers, onEdit, onRemove }: { route: RouteDto; members?: RouteMemberDto[]; control: ReactNode; onMembers: () => void; onEdit: () => void; onRemove: () => void }) {
  const { t } = useTranslation()
  return <article data-slot="card" className={cn("flex h-full flex-col gap-4 rounded-2xl bg-card p-4 ring-1 ring-foreground/10", !route.enabled && "opacity-75")}>
    <header className="flex items-start gap-2">
      {control}
      <div className="min-w-0 flex-1">
        <h2 className="truncate font-mono text-[0.9375rem] font-semibold" title={route.name}>{route.name}</h2>
        <div className="mt-2 flex flex-wrap gap-1.5">
          <Badge variant={route.enabled ? "success" : "secondary"}>{t(route.enabled ? "fields.enabled" : "management.disabled")}</Badge>
          <Badge variant="secondary">{t(`values.${route.strategy}`)}</Badge>
          {route.sessionAffinity ? <Badge variant="outline">{t("fields.sessionAffinity")}</Badge> : null}
          <Badge variant="outline">{t("fields.maxAttempts")} {route.maxAttempts}</Badge>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-0.5">
        <Button variant="ghost" size="icon-sm" title={t("actions.edit")} aria-label={`${t("actions.edit")}: ${route.name}`} onClick={onEdit}><Pencil /></Button>
        <ConfirmButton iconOnly title={t("confirm.deleteTitle", { name: route.name })} onConfirm={onRemove}><Trash2 /></ConfirmButton>
      </div>
    </header>
    <div className="flex flex-1 flex-col rounded-xl bg-muted/50 p-1.5">
      {list === undefined ? <div className="h-9 animate-pulse rounded-lg bg-muted" />
        : list.length === 0 ? <p className="px-2 py-3 text-center text-sm text-muted-foreground">{t("state.emptyTitle")}</p>
          : <ul className="flex flex-col">{list.map(member => <li key={member.id} className={cn("flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm", !member.enabled && "opacity-55")}>
            <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-card px-1 text-[0.6875rem] font-semibold tabular-nums ring-1 ring-foreground/10" title={`${t("fields.tier")} ${member.tier}`} aria-label={`${t("fields.tier")} ${member.tier}`}>{member.tier}</span>
            <span className="min-w-0 shrink truncate font-medium"><ProviderName id={member.providerId} /></span>
            <ArrowRight aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground" />
            <span className="min-w-0 flex-1 truncate font-mono text-xs text-muted-foreground" title={member.upstreamModel}>{member.upstreamModel}</span>
            <span className="shrink-0 text-xs text-muted-foreground tabular-nums" title={`${t("fields.weight")} ${member.weight}`} aria-label={`${t("fields.weight")} ${member.weight}`}>×{member.weight}</span>
          </li>)}</ul>}
    </div>
    <Button variant="outline" size="sm" className="self-start" aria-label={`${t("actions.members")}: ${route.name}`} onClick={onMembers}><UsersRound data-icon="inline-start" />{t("actions.members")}{list ? <span className="tabular-nums opacity-70">{list.length}</span> : null}</Button>
  </article>
}

function RouteDetails({ route, onClose }: { route: RouteDto; onClose: () => void }) {
  return <ManagementDialog className="sm:max-w-3xl" title={route.name} onClose={onClose}>
    <CollectionPage renderForm={props => props.open ? <MemberForm original={props.original} onSubmit={props.onSubmit} onClose={() => props.onOpenChange(false)} pending={props.pending} error={props.error} /> : null} embedded id="route-members" family={members} filter={{ routeId: route.id }} create={body => members.create({ ...body, routeId: route.id })} rowId={row => row.id} rowLabel={row => row.upstreamModel}
      columns={[{ key: "providerId", cell: row => <ProviderName id={row.providerId} /> }, { key: "upstreamModel", cell: row => row.upstreamModel }, { key: "tier", cell: row => row.tier }, { key: "weight", cell: row => row.weight }, { key: "enabled", cell: row => <BoolCell value={row.enabled} /> }]}
      fields={[{ name: "providerId", kind: "select", required: true }, { name: "upstreamModel", kind: "text", required: true }, { name: "tier", kind: "number" }, { name: "weight", kind: "number" }, { name: "enabled", kind: "switch" }]}
    />
  </ManagementDialog>
}

function ProviderName({ id }: { id: string }) {
  const provider = useQuery({ queryKey: ["admin", "/providers", "detail", id], queryFn: () => providerFamily.get(id) })
  return provider.data?.displayName ?? provider.data?.name ?? id
}
