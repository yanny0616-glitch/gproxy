import { invalidateConfiguration } from "@/api/invalidation"
import { QuotasPanel } from "@/pages/quotas"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { Boxes, KeyRound, ListChecks, Route, Settings2, Trash2, Wrench } from "lucide-react"
import { toast } from "sonner"
import { channels, providers, providerPath } from "@/api/configuration"
import { MCP_CHANNEL, MCP_TOOLS_READ } from "@/api/mcp"
import { useConsoleContext } from "@/capability/session"
import type { ChannelDescriptor, ProviderDto } from "@/generated/sdk"
import { ConfirmButton } from "@/components/confirm"
import { Page, PageSection } from "@/components/page"
import { ProviderForm } from "@/pages/providers/provider-form"
import { ErrorNotice, QueryState } from "@/components/state"
import { Badge } from "@/components/ui/badge"
import { Switch } from "@/components/ui/switch"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { ProviderCredentials } from "@/pages/credentials"
import { ProviderRules, ProviderOperations, ProviderEndpoints } from "@/pages/providers/rules"
import { ProviderModels } from "@/pages/providers/models"
import { ProviderTools } from "@/pages/providers/tools"
import { useNavigate } from "@/lib/router"

export function ProviderDetailPage({ providerId, tab }: { providerId: string; tab: string }) {
  const provider = useQuery({ queryKey: ["admin", "/providers", "detail", providerId], queryFn: () => providers.get(providerId) })
  const catalog = useQuery({ queryKey: ["configuration", "channels"], queryFn: channels })
  return (
    <QueryState isPending={provider.isPending || catalog.isPending} error={provider.error ?? catalog.error}>
      {provider.data ? <ProviderDetail provider={provider.data} catalog={catalog.data ?? []} tab={tab} /> : null}
    </QueryState>
  )
}

function ProviderDetail({ provider, catalog, tab }: { provider: ProviderDto; catalog: Array<ChannelDescriptor>; tab: string }) {
  const { t } = useTranslation()
  const client = useQueryClient()
  const navigate = useNavigate()
  const channel = catalog.find((entry) => entry.id === provider.channel)
  const context = useConsoleContext()
  // A tool server has no models to list, route or rewrite.
  const mcp = provider.channel === MCP_CHANNEL
  const saved = () => {
    void client.invalidateQueries({ queryKey: ["admin", "/providers"] })
    void client.invalidateQueries({ queryKey: ["credential-providers"] })
    toast.success(t("toast.saved"))
  }
  const update = useMutation({
    mutationFn: (body: Parameters<typeof providers.update>[1]) => providers.update(provider.id, body),
    onSuccess: saved,
  })
  const remove = useMutation({
    mutationFn: () => providers.remove(provider.id),
    onSuccess: () => {
      client.removeQueries({ queryKey: ["admin", "/providers", "detail", provider.id], exact: true })
      void invalidateConfiguration(client, "/providers")
      toast.success(t("toast.deleted"))
      navigate("/providers")
    },
  })
  return (
    <Page>
      <header className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <span aria-hidden="true" className="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-sidebar-accent text-xl font-semibold text-sidebar-primary uppercase">{(provider.displayName ?? provider.name).slice(0, 1)}</span>
        <div className="min-w-0 flex-1 basis-48">
          <h1 className="text-2xl font-semibold tracking-tight wrap-anywhere">{provider.displayName ?? provider.name}</h1>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <Badge variant="secondary">{channel?.displayName ?? provider.channel}</Badge>
            <span className="break-all">{t("providers.routePrefix")}: <code className="text-foreground">{mcp ? "/connect/mcp" : ""}/{provider.name}</code></span>
          </p>
        </div>
        <div className="flex items-center gap-3">
          <label className="flex items-center gap-2 text-sm">
            <Switch aria-label={t("fields.enabled")} checked={provider.enabled} disabled={update.isPending} onCheckedChange={(enabled) => update.mutate({ enabled })} />
            <span aria-hidden="true" className={provider.enabled ? "text-state-healthy" : "text-muted-foreground"}>{t(provider.enabled ? "fields.enabled" : "values.disabled")}</span>
          </label>
          <ConfirmButton title={t("confirm.deleteTitle", { name: provider.displayName ?? provider.name })} disabled={remove.isPending} onConfirm={() => remove.mutate()}><Trash2 data-icon="inline-start" />{t("actions.delete")}</ConfirmButton>
        </div>
      </header>
      {update.error ? <ErrorNotice error={update.error} /> : null}
      {remove.error ? <ErrorNotice error={remove.error} /> : null}
      <Tabs value={tab} onValueChange={(value) => navigate(`${providerPath(provider.id)}/${value}`)} className="gap-6">
        <TabsList variant="line" className="max-w-full flex-wrap justify-start group-data-horizontal/tabs:h-auto">
          <TabsTrigger value="credentials"><KeyRound />{t("nav.credentials")}</TabsTrigger>
          {mcp ? (context.has(MCP_TOOLS_READ) ? <TabsTrigger value="tools"><Wrench />{t("mcp.tools")}</TabsTrigger> : null) : <>
            <TabsTrigger value="models"><Boxes />{t("nav.provider-models")}</TabsTrigger>
            <TabsTrigger value="rules"><ListChecks />{t("nav.provider-rule-sets")}</TabsTrigger>
            <TabsTrigger value="routing"><Route />{t("nav.operation-rules")}</TabsTrigger>
          </>}
          <TabsTrigger value="settings"><Settings2 />{t("providers.settings")}</TabsTrigger>
        </TabsList>
        <TabsContent value="credentials"><ProviderCredentials providerId={provider.id} /></TabsContent>
        {mcp ? <TabsContent value="tools"><ProviderTools providerId={provider.id} /></TabsContent> : <>
          <TabsContent value="rules"><ProviderRules providerId={provider.id} providerName={provider.name} /></TabsContent>
          <TabsContent value="routing"><ProviderOperations providerId={provider.id} /></TabsContent>
          <TabsContent value="models"><ProviderModels provider={provider} /></TabsContent>
        </>}
        <TabsContent value="settings" className="flex flex-col gap-6">
          <ProviderForm key={`${provider.id}-${JSON.stringify(provider)}`} provider={provider} catalog={catalog} onSubmit={(body) => update.mutate(body)} pending={update.isPending} error={update.error} />
          {mcp ? null : <>
            <PageSection title={t("limits.providerDefaults")}><QuotasPanel ownerKind="provider" ownerId={provider.id} /></PageSection>
            <PageSection title={t("nav.operation-endpoints")}><ProviderEndpoints providerId={provider.id} /></PageSection>
          </>}
        </TabsContent>
      </Tabs>
    </Page>
  )
}
