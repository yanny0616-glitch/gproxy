import { KeyCreateDialog } from "@/components/keys/create-dialog"
import { KeySettingsDialog } from "@/components/keys/settings-dialog"
import { createApiKey } from "@/api/admin"
import type { ApiKeyWrite, PortalKeyDto } from "@/generated/app"
//! The caller's own gateway keys.
//!
//! What a key is bound to — an organization or a team — decides
//! the budget chain, the permission subject and which credentials it may reach,
//! all at once and at mint time. It is never taken from a request header, so
//! the choice is made here or not at all; the two selects are populated from
//! the caller's own memberships, because those are the only bindings the server
//! will accept.

import { useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { KeyRound, Pencil, Plus, RefreshCw, Trash2 } from "lucide-react"
import { toast } from "sonner"
import * as portal from "@/api/portal"
import { useConsoleContext } from "@/capability/session"
import { modelSource } from "@/api/options"
import { SELF_KEYS_WRITE } from "@/capability/capability"
import { ConfirmButton } from "@/components/confirm"
import { Pagination } from "@/components/data-table"
import { formatInstant } from "@/lib/format"
import { usePagination } from "@/lib/use-pagination"
import { cn } from "@/lib/utils"
import { Page, PageHeader } from "@/components/page"
import { type FormField } from "@/components/record-form"
import { KeySecretCell } from "@/components/key-secret-cell"
import { SecretDialog } from "@/components/secret-dialog"
import { EmptyNotice, QueryState } from "@/components/state"
import { Alert, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"

const KEYS = ["portal", "keys"] as const

export function KeysPage() {
  const { t, i18n } = useTranslation()
  const client = useQueryClient()
  const context = useConsoleContext()
  const maySetBudget = context.has("identity.api-keys.write") && context.has("configuration.quotas.write")
  const [editing, setEditing] = useState<{ row: PortalKeyDto; tab: "basic" | "budget" } | null>(null)
  const mayWrite = context.has(SELF_KEYS_WRITE)
  const [creating, setCreating] = useState(false)
  const [token, setToken] = useState<string | null>(null)

  const list = useQuery({ queryKey: KEYS, queryFn: portal.keys.list })
  const { page, pageSize, setPage, setPageSize } = usePagination("self-keys")
  const rows = list.data ?? []
  const currentPage = Math.min(page, Math.max(1, Math.ceil(rows.length / pageSize)))
  const visible = rows.slice((currentPage - 1) * pageSize, currentPage * pageSize)
  const invalidate = () => client.invalidateQueries({ queryKey: KEYS })
  const fail = (error: Error) => toast.error(error.message)

  const create = useMutation({
    mutationFn: (body: Record<string, unknown>) => maySetBudget ? createApiKey({ ...body, userId: context.userId } as ApiKeyWrite) : portal.keys.create(body as Parameters<typeof portal.keys.create>[0]),
    onSuccess: (created) => { setCreating(false); setToken(created.token); void invalidate(); void client.invalidateQueries({ queryKey: ["admin", "/api-keys"] }); void client.invalidateQueries({ queryKey: ["admin", "/quotas"] }) },
  })
  const rotate = useMutation({
    mutationFn: portal.keys.rotate,
    onSuccess: (created) => { setToken(created.token); void invalidate() },
    onError: fail,
  })
  const remove = useMutation({
    mutationFn: portal.keys.remove,
    onSuccess: () => { void invalidate(); toast.success(t("toast.deleted")) },
    onError: fail,
  })

  const fields: Array<FormField> = [
    { name: "name", kind: "text", required: true },
    { name: "expiresAtMs", kind: "datetime", nullable: true },
    ...(context.organizations.length
      ? [{
        name: "organizationId",
        kind: "select" as const,
        nullable: true,
        choices: context.organizations.map((entry) => ({ value: entry.id, label: entry.name })),
      }]
      : []),
    ...(context.teams.length
      ? [{
        name: "teamId",
        kind: "select" as const,
        nullable: true,
        choices: context.teams.map((entry) => ({ value: entry.id, label: entry.name })),
      }]
      : []),
    { name: "retainSecret", kind: "switch" },
  ]

  return (
    <Page>
      <PageHeader
        title={t("nav.keys")}
        actions={
          mayWrite ? (
            <Button size="sm" onClick={() => setCreating(true)}><Plus /> {t("actions.new")}</Button>
          ) : null
        }
      />
      {mayWrite ? null : (
        <Alert>
          <AlertTitle>{t("keys.readOnlyTitle")}</AlertTitle>
        </Alert>
      )}
      <QueryState isPending={list.isPending} error={list.error}>
        {rows.length === 0 ? <EmptyNotice title={t("keys.emptyTitle")} /> : (
          <ul className="grid gap-3 xl:grid-cols-2">
            {visible.map(row => (
              <li key={row.id} data-slot="card" className={cn("flex min-w-0 flex-col gap-3 rounded-2xl bg-card p-4 ring-1 ring-foreground/10", !row.enabled && "opacity-70")}>
                <div className="flex items-start gap-3">
                  <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-secondary text-secondary-foreground"><KeyRound className="size-5" /></span>
                  <div className="min-w-0 flex-1">
                    <h2 className="truncate font-medium" title={row.name}>{row.name}</h2>
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
                      <span className="inline-flex items-center gap-1.5"><span aria-hidden="true" className={cn("size-2 rounded-full", row.enabled ? "bg-fill-healthy" : "bg-muted-foreground/40")} />{t(row.enabled ? "fields.enabled" : "values.disabled")}</span>
                      {row.expiresAtMs != null ? <span>{t("fields.expiresAtMs")} {formatInstant(row.expiresAtMs, i18n.language)}</span> : null}
                      {row.organizationId ? <span className="font-mono">{t("fields.organizationId")} {row.organizationId}</span> : null}
                      {row.teamId ? <span className="font-mono">{t("fields.teamId")} {row.teamId}</span> : null}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-0.5">
                    {maySetBudget ? <Button size="icon-sm" variant="ghost" title={t("actions.edit")} aria-label={`${t("actions.edit")}: ${row.name}`} onClick={() => setEditing({ row, tab: "basic" })}><Pencil /></Button> : null}
                    {mayWrite ? (
                      <>
                        <ConfirmButton iconOnly title={t("confirm.rotateTitle", { name: row.name })} confirmLabel={t("actions.rotate")} onConfirm={() => rotate.mutate(row.id)}><RefreshCw /></ConfirmButton>
                        <ConfirmButton iconOnly title={t("confirm.deleteTitle", { name: row.name })} onConfirm={() => remove.mutate(row.id)}><Trash2 /></ConfirmButton>
                      </>
                    ) : null}
                  </div>
                </div>
                <div className="rounded-xl bg-muted/60 px-3 py-1.5">
                  <KeySecretCell className="w-full items-center" key={`${row.id}:${row.prefix}`} prefix={row.prefix} revealable={row.hasSecret} reveal={() => portal.keys.reveal(row.id)} />
                </div>
              </li>
            ))}
          </ul>
        )}
        {rows.length > pageSize || currentPage > 1 ? <Pagination page={currentPage} pageSize={pageSize} total={rows.length} onPage={setPage} onPageSize={setPageSize} /> : null}
      </QueryState>

      <KeyCreateDialog
        canSetBudget={maySetBudget}
        models={modelSource(context.has)}
        open={creating}
        onOpenChange={setCreating}
        title={t("create.keys")}
        fields={fields}
        onSubmit={(body) => create.mutate(body)}
        pending={create.isPending}
        error={create.error}
      />
      {editing ? <KeySettingsDialog apiKey={editing.row} fields={[...fields.filter(field => field.name !== "retainSecret"), { name: "enabled", kind: "switch" }]} initialTab={editing.tab} onClose={() => setEditing(null)} /> : null}
      <SecretDialog token={token} onClose={() => setToken(null)} />
    </Page>
  )
}
