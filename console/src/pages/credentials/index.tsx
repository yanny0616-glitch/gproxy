import { useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { credentials } from "@/api/configuration"
import { credentialDirectory, resetHealth } from "@/api/credentials"
import { MCP_CHANNEL } from "@/api/mcp"
import type { CredentialDto } from "@/generated/sdk"
import type { CredentialProviderDto } from "@/generated/app"
import { CollectionPage } from "@/pages/identity/collection"
import { credentialFields } from "@/pages/providers/fields"
import { BatteryMedium, FlaskConical, LogIn, Upload } from "lucide-react"
import { Switch } from "@/components/ui/switch"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Link } from "@/components/link"
import { ErrorNotice, QueryState } from "@/components/state"
import { CredentialDetails } from "./details"
import { CredentialLoginDialog } from "./login"
import { CredentialForm } from "./form"
import { CredentialExpiry } from "./expiry"
import { CredentialBulkImport } from "./bulk-import"
import { CredentialTest } from "./test"
import { expandSessionAccounts, initializeCredentials } from "./initialize"

export function ProviderCredentials({ providerId }: { providerId: string }) {
  const providers = useQuery({ queryKey: ["credential-providers"], queryFn: credentialDirectory })
  const provider = providers.data?.find(row => row.id === providerId)
  return <QueryState isPending={providers.isPending} error={providers.error}>{provider ? <CredentialCollection provider={provider} /> : null}</QueryState>
}
function CredentialCollection({ provider }: { provider: CredentialProviderDto }) {
  const { t } = useTranslation()
  const client = useQueryClient()
  const refresh = () => client.invalidateQueries({ queryKey: ["admin", "/credentials"] })
  const health = useMutation({ mutationFn: resetHealth, onSuccess: async (_, id) => {
    await Promise.all([refresh(), client.invalidateQueries({ queryKey: ["credential-limits", id] })])
  } })
  const toggle = useMutation({ mutationFn: (row: CredentialDto) => credentials.update(row.id, { enabled: !row.enabled }), onSuccess: refresh })
  const busy = health.isPending || toggle.isPending
  const [detail, setDetail] = useState<{ row: CredentialDto; tab: "basic" } | null>(null)
  const [testing, setTesting] = useState<CredentialDto | null>(null)
  const [login, setLogin] = useState(false)
  const [importing, setImporting] = useState(false)
  return <div className="flex flex-col gap-4">
    {health.error || toggle.error ? <ErrorNotice error={health.error || toggle.error} /> : null}
    <CollectionPage toolbar={<>
      <Button variant="ghost" asChild><Link to="/credential-usage"><BatteryMedium data-icon="inline-start" />{t("credentialUsage.open")}</Link></Button>
      <Button variant="outline" disabled={!provider.enabled} onClick={() => setImporting(true)}><Upload data-icon="inline-start" />{t("credentialImport.title")}</Button>
      {provider.enabled && provider.loginModes.some(mode => mode !== "api_key") ? <Button variant="outline" onClick={() => setLogin(true)}><LogIn data-icon="inline-start" />{t("management.loginAdd")}</Button> : null}
    </>} creatable={provider.enabled} embedded id="credentials" family={credentials} filter={{ providerId: provider.id }} create={async body => {
      if (!provider.enabled) return Promise.reject(new Error(t("management.disabled")))
      const row = await credentials.create({ ...body, providerId: provider.id })
      await initializeCredentials([row])
      if (provider.channel === "playground") await expandSessionAccounts([{ row, secret: body.secret, labelled: !!row.label }])
      return row
    }} rowId={row => row.id} rowLabel={row => row.label ?? row.id} searchable
      columns={[{ key: "label", cell: row => row.label ?? row.id }, { key: "authKind", cell: row => t(`credentialKinds.${row.authKind}`, { defaultValue: row.authKind }) }, { key: "expiresAtMs", header: t("management.accessTokenExpiry"), cell: row => <CredentialExpiry value={row.expiresAtMs} pendingRefresh={provider.capabilities.refresh} /> }, { key: "status", cell: row => <button type="button" title={t("management.healthReset")} aria-label={`${t("management.healthReset")}: ${row.label ?? row.id}`} disabled={busy} onClick={() => health.mutate(row.id)} className="inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-sm outline-none transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"><span aria-hidden="true" className={cn("size-2 rounded-full", row.status === "dead" ? "bg-fill-critical" : "bg-fill-healthy")} />{t(`values.${row.status}`)}</button> }, { key: "enabled", cell: row => <Switch checked={row.enabled} aria-label={`${t("fields.enabled")}: ${row.label ?? row.id}`} disabled={busy} onCheckedChange={() => toggle.mutate(row)} /> }]}
      fields={credentialFields} renderForm={props => <CredentialForm {...props} providerId={provider.id} channel={provider.channel} credentialKinds={provider.credentialKinds} paidUsage={provider.capabilities.paidUsage} quotaCap={provider.capabilities.quotaQuery || provider.capabilities.paidUsage} />} onOpen={row => setDetail({ row, tab: "basic" })} onEdit={row => setDetail({ row, tab: "basic" })}
      // Quota windows and a test generation belong to model upstreams.
      rowActions={provider.channel === MCP_CHANNEL ? undefined : row => <Button variant="ghost" size="icon-sm" title={t("providers.models.test")} aria-label={`${t("providers.models.test")}: ${row.label ?? row.id}`} disabled={!provider.enabled || !row.hasSecret} onClick={() => setTesting(row)}><FlaskConical /></Button>}
    />
    {detail ? <CredentialDetails credential={detail.row} initialTab={detail.tab} provider={provider} onClose={() => setDetail(null)} /> : null}
    {testing ? <CredentialTest credential={testing} onClose={() => setTesting(null)} /> : null}
    {importing ? <CredentialBulkImport provider={provider} onClose={() => setImporting(false)} /> : null}
    {login ? <CredentialLoginDialog provider={provider} onClose={() => setLogin(false)} /> : null}
  </div>
}
