import { useState } from "react"
import { useIsMutating, useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { toast } from "sonner"
import { credentials } from "@/api/configuration"
import * as actions from "@/api/credentials"
import { MCP_CHANNEL } from "@/api/mcp"
import type { CredentialDto } from "@/generated/sdk"
import type { CredentialProviderDto } from "@/generated/app"
import { ConfirmButton } from "@/components/confirm"
import { ManagementDialog } from "@/components/management-dialog"
import { ErrorNotice, QueryState } from "@/components/state"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { QuotasPanel } from "@/pages/quotas"
import { initializeCredentials } from "./initialize"
import { CredentialForm } from "./form"
import { CredentialExpiry } from "./expiry"

export function CredentialDetails({ credential, provider, initialTab = "basic", onClose }: { credential: CredentialDto; provider: CredentialProviderDto; initialTab?: "basic" | "limits"; onClose: () => void }) {
  const { t } = useTranslation()
  const client = useQueryClient()
  const id = credential.id
  const row = useQuery({ queryKey: ["admin", "/credentials", id], queryFn: () => credentials.get(id) })
  const [tab, setTab] = useState(initialTab)
  const [editingStatus, setEditingStatus] = useState(false)
  const [reason, setReason] = useState("")
  const [status, setStatus] = useState(credential.status)
  const [secret, setSecret] = useState<unknown>(null)
  const [revealing, setRevealing] = useState(false)
  const [revealError, setRevealError] = useState<unknown>(null)
  const refresh = () => client.invalidateQueries({ queryKey: ["admin", "/credentials"] })
  const save = useMutation({ mutationFn: (body: Record<string, unknown>) => credentials.update(id, body), onSuccess: async row => { setSecret(null); await initializeCredentials([row]); await refresh(); toast.success(t("toast.saved")) } })
  const action = useMutation({ mutationFn: async (kind: "refresh" | "health" | "status") => {
    if (kind === "refresh") await actions.refreshCredential(id, true)
    if (kind === "health") await actions.resetHealth(id)
    if (kind === "status") await actions.credentialStatus(id, status, reason.trim() || null)
  }, onSuccess: async () => {
    await refresh()
    await client.invalidateQueries({ queryKey: ["credential-limits", id] })
    setEditingStatus(false)
    toast.success(t("toast.saved"))
  } })
  const mutations = useIsMutating()
  const busy = mutations > 0 || revealing
  async function reveal() {
    setSecret(null); setRevealError(null); setRevealing(true)
    try { setSecret(await actions.revealCredential(id)) } catch (error) { setRevealError(error) } finally { setRevealing(false) }
  }
  const current = row.data ?? credential
  // The revealed secret seeds the form's own secret field rather than a
  // second box: seeded as the original, it only lands in the patch if edited.
  const original = secret === null ? current : { ...current, secret }
  const tone = current.status === "dead" ? "destructive" : "success"
  return <ManagementDialog className="sm:max-w-3xl" title={current.label ?? id} titleAside={<Badge variant="secondary">{provider.displayName ?? provider.name}</Badge>} onClose={onClose} busy={busy}>
    {action.error ? <ErrorNotice error={action.error} /> : null}
    <QueryState isPending={row.isPending} error={row.error}>
      <Tabs value={tab} onValueChange={value => setTab(value as typeof tab)}><TabsList variant="line" className="max-w-full" hidden={provider.channel === MCP_CHANNEL}><TabsTrigger value="basic" disabled={busy}>{t("limits.basic")}</TabsTrigger><TabsTrigger value="limits" disabled={busy}>{t("limits.local")}</TabsTrigger></TabsList>
        <TabsContent value="basic" forceMount hidden={tab !== "basic"} className="flex flex-col gap-5 pt-4 data-[state=inactive]:hidden">
          {/* What this credential is right now, before anything editable: its
              health, and when its tokens run out. The two status verbs live
              with the status they change. */}
          <section aria-label={t("fields.status")} className="flex flex-wrap items-center gap-x-8 gap-y-3 rounded-2xl bg-muted/60 px-4 py-3">
            <div className="flex flex-col gap-1">
              <span className="text-xs text-muted-foreground">{t("fields.status")}</span>
              <Badge variant={tone} className="self-start">{t(`values.${current.status}`)}</Badge>
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-xs text-muted-foreground">{t("management.accessTokenExpiry")}</span>
              <span className="text-sm font-medium"><CredentialExpiry value={current.expiresAtMs} pendingRefresh={provider.capabilities.refresh} /></span>
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-xs text-muted-foreground">{t("management.refreshTokenExpiry")}</span>
              <span className="text-sm font-medium"><CredentialExpiry value={current.refreshExpiresAtMs} /></span>
            </div>
            <div className="ml-auto flex flex-wrap gap-1.5">
              <Button variant="outline" size="sm" disabled={busy} onClick={() => { setStatus(current.status); setReason(""); setEditingStatus(true); action.reset() }}>{t("limits.changeStatus")}</Button>
              <ConfirmButton variant="outline" disabled={busy} title={t("management.healthResetConfirm")} confirmLabel={t("management.healthReset")} onConfirm={() => action.mutate("health")}>{t("management.healthReset")}</ConfirmButton>
            </div>
          </section>
          {editingStatus ? <div className="flex flex-col gap-3"><FieldGroup><Field><FieldLabel htmlFor="credential-status">{t("fields.status")}</FieldLabel><Select value={status} onValueChange={setStatus} disabled={busy}><SelectTrigger id="credential-status"><SelectValue /></SelectTrigger><SelectContent><SelectGroup>{["active", "dead"].map(value => <SelectItem key={value} value={value}>{t(`values.${value}`)}</SelectItem>)}</SelectGroup></SelectContent></Select></Field><Field><FieldLabel htmlFor="status-reason">{t("management.statusReason")}</FieldLabel><Input id="status-reason" value={reason} disabled={busy} onChange={event => setReason(event.target.value)} /></Field><Button disabled={busy} onClick={() => action.mutate("status")}>{t("actions.save")}</Button></FieldGroup><Button className="self-start" variant="ghost" size="sm" disabled={busy} onClick={() => setEditingStatus(false)}>{t("actions.cancel")}</Button></div> : null}
          <CredentialForm secretActions={<div className="flex flex-col gap-3">
          <div className="flex flex-wrap gap-2"><Button variant="outline" size="sm" disabled={busy || !current.hasSecret} onClick={() => secret === null ? void reveal() : setSecret(null)}>{t(secret === null ? "management.reveal" : "keys.hide")}</Button>
            {provider.capabilities.refresh ? <Button variant="outline" size="sm" disabled={busy || !provider.enabled} onClick={() => { setSecret(null); action.mutate("refresh") }}>{t("management.refresh")}</Button> : null}
          </div>
          {revealError ? <ErrorNotice error={revealError} /> : null}
        </div>} key={JSON.stringify(original)} inline open original={original} providerId={provider.id} channel={provider.channel} credentialKinds={provider.credentialKinds} paidUsage={provider.capabilities.paidUsage} quotaCap={provider.capabilities.quotaQuery || provider.capabilities.paidUsage} onOpenChange={() => {}} onSubmit={body => save.mutate(body)} pending={busy} error={save.error} />
        </TabsContent>
        <TabsContent value="limits">{tab === "limits" ? <QuotasPanel ownerKind="credential" ownerId={id} providerId={provider.id} runtimeAvailable={current.enabled && provider.enabled && current.status === "active"} /> : null}</TabsContent>
      </Tabs>
    </QueryState>
  </ManagementDialog>
}
