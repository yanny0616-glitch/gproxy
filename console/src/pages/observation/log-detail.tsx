//! One captured request, laid out.
//!
//! A downstream request is itself plus the upstream calls made for it, so the
//! view is a tab per exchange and, when the request was metered, one for its
//! usage. Inside an exchange: how it ended, the two durations, who and where,
//! then request and response as folding panels — headers as a name/value
//! list, bodies pretty-printed when they are JSON.

import { useState } from "react"
import { useTranslation } from "react-i18next"
import type { CaptureEventDto, CaptureRecordDto, LogBodyDto, UsageRecordDto } from "@/generated/sdk"
import { CodeBlock, DetailSection, Facts, FoldPanel, JsonBlock, PairList, StatTile } from "@/components/detail-view"
import { UsageCredentialCell, UsageProviderCell } from "@/components/usage-upstream"
import { Badge } from "@/components/ui/badge"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { formatDurationMs, formatInstant, formatNumber } from "@/lib/format"
import { UsageRecordView } from "./usage-detail"

/** The HTTP status when there is one, the capture state when there is not. */
export function StatusBadge({ status, state }: { status: number | null; state: string }) {
  const { t } = useTranslation()
  if (status === null) {
    const tone = state === "completed" ? "success" : state === "failed" ? "destructive" : state === "cancelled" ? "warning" : "outline"
    return <Badge variant={tone}>{t(`values.${state}`, { defaultValue: state })}</Badge>
  }
  const tone = status >= 500 || state === "failed" ? "destructive" : status >= 400 ? "warning" : status >= 300 ? "info" : "success"
  return <Badge variant={tone} className="tabular-nums">{status}</Badge>
}

function formatBytes(bytes: number, locale: string) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${formatNumber(bytes / 1024, locale)} KB`
  return `${formatNumber(bytes / 1024 / 1024, locale)} MB`
}

/** JSON bodies read better indented; anything else is shown as it came. */
function readable(body: LogBodyDto) {
  if (body.encoding !== "utf8" || body.truncated) return body.content
  const text = body.content.trim()
  if (!(text.startsWith("{") || text.startsWith("["))) return body.content
  try { return JSON.stringify(JSON.parse(text), null, 2) } catch { return body.content }
}

function BodyMeta({ body }: { body: LogBodyDto }) {
  const { t, i18n } = useTranslation()
  return <>
    {body.truncated ? <Badge variant="warning">{t("observation.truncated")}</Badge> : null}
    <span>{formatBytes(body.bytes, i18n.language)}</span>
  </>
}

function Body({ body }: { body: LogBodyDto }) {
  const { t } = useTranslation()
  return body.content
    ? <CodeBlock text={readable(body)} />
    : <p className="rounded-xl bg-muted/60 px-3 py-4 text-center text-sm text-muted-foreground">{t("observation.noContent")} · {body.state}</p>
}

function Message({ kind, headers, body }: { kind: "request" | "response"; headers: [string, string][] | null; body: LogBodyDto }) {
  const { t } = useTranslation()
  return (
    <FoldPanel title={t(`values.${kind}`)} meta={<BodyMeta body={body} />} defaultOpen>
      {headers?.length ? <DetailSection title={t(kind === "request" ? "observation.requestHeaders" : "observation.responseHeaders")}><PairList pairs={headers} /></DetailSection> : null}
      <DetailSection title={t(kind === "request" ? "observation.requestBody" : "observation.responseBody")}><Body body={body} /></DetailSection>
    </FoldPanel>
  )
}

function Exchange({ record, events }: { record: CaptureRecordDto; events: CaptureEventDto[] }) {
  const { t, i18n } = useTranslation()
  const locale = i18n.language
  const mono = (value: string) => <code className="font-mono text-xs">{value}</code>
  return (
    <div className="flex min-w-0 flex-col gap-5">
      <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1.5">
        <StatusBadge status={record.responseStatus} state={record.state} />
        {record.responseStatus !== null && record.state !== "completed" ? <Badge variant="outline">{t(`values.${record.state}`, { defaultValue: record.state })}</Badge> : null}
        {record.reason ? <Badge variant="warning">{t(`observation.reasons.${record.reason}`, { defaultValue: record.reason })}</Badge> : null}
        {record.requestMethod ? <span className="font-mono text-xs font-semibold">{record.requestMethod}</span> : null}
        {record.requestUrl ? <span className="min-w-0 font-mono text-xs text-muted-foreground wrap-anywhere">{record.requestUrl}{record.requestQuery ? `?${record.requestQuery}` : ""}</span> : null}
      </div>

      {record.error ? <p role="alert" className="rounded-xl bg-destructive/10 px-3 py-2.5 text-sm text-destructive wrap-anywhere">{record.error}</p> : null}

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3">
        <StatTile label={t("fields.durationMs")}>{record.endedAtMs === null ? "—" : formatDurationMs(record.endedAtMs - record.startedAtMs, locale)}</StatTile>
        <StatTile label={t("observation.firstResponseMs")}>{record.firstResponseAtMs === null ? "—" : formatDurationMs(record.firstResponseAtMs - record.startedAtMs, locale)}</StatTile>
        <StatTile label={t("observation.requestBody")}>{formatBytes(record.requestBody.bytes, locale)}</StatTile>
        <StatTile label={t("observation.responseBody")}>{formatBytes(record.responseBody.bytes, locale)}</StatTile>
      </div>

      <Facts items={[
        { label: t("observation.model"), value: record.model ? mono(record.model) : "—" },
        { label: t("observation.operation"), value: record.operation ? t(`operation.${record.operation}`, { defaultValue: record.operation }) : "—" },
        { label: t("fields.startedAtMs"), value: formatInstant(record.startedAtMs, locale) },
        record.providerId ? { label: t("fields.providerId"), value: <UsageProviderCell id={record.providerId} /> } : null,
        record.credentialId ? { label: t("fields.credentialId"), value: <UsageCredentialCell id={record.credentialId} /> } : null,
        record.attemptOrdinal !== null ? { label: t("observation.attemptOrdinal"), value: record.attemptOrdinal } : null,
        record.userId ? { label: t("fields.userId"), value: mono(record.userId) } : null,
        record.apiKeyId ? { label: t("fields.apiKeyId"), value: mono(record.apiKeyId) } : null,
        record.clientIp ? { label: t("observation.clientIp"), value: mono(record.clientIp) } : null,
        { label: t("observation.requestId"), value: mono(record.id), copy: record.id, wide: true },
        record.initiatorRequestId && record.initiatorRequestId !== record.id ? { label: t("observation.initiatorRequestId"), value: mono(record.initiatorRequestId), copy: record.initiatorRequestId, wide: true } : null,
        record.attemptId ? { label: t("observation.attemptId"), value: mono(record.attemptId), wide: true } : null,
      ]} />

      <Message kind="request" headers={record.requestHeaders} body={record.requestBody} />
      <Message kind="response" headers={record.responseHeaders} body={record.responseBody} />

      {events.length ? (
        <FoldPanel title={t("observation.events")} meta={events.length}>
          <ul className="flex flex-col gap-1.5">
            {events.map(event => (
              <li key={event.sequence}>
                <details className="group/event min-w-0 rounded-xl bg-muted/40">
                  <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-2 text-xs select-none [&::-webkit-details-marker]:hidden">
                    <span className="w-8 shrink-0 text-muted-foreground tabular-nums">#{event.sequence}</span>
                    <Badge variant={event.direction === "request" ? "info" : "secondary"}>{t(`values.${event.direction}`, { defaultValue: event.direction })}</Badge>
                    <span className="min-w-0 flex-1 truncate font-mono">{event.kind}</span>
                    <span className="shrink-0 text-muted-foreground tabular-nums">{formatBytes(event.payload.bytes, locale)}</span>
                  </summary>
                  <div className="px-3 pb-3"><Body body={event.payload} /></div>
                </details>
              </li>
            ))}
          </ul>
        </FoldPanel>
      ) : null}

      {record.metrics != null ? <FoldPanel title={t("observation.metrics")}><JsonBlock value={record.metrics} /></FoldPanel> : null}
    </div>
  )
}

export function LogDetailView({ records, events, truncated, usage }: { records: CaptureRecordDto[]; events: CaptureEventDto[]; truncated: boolean; usage: UsageRecordDto[] }) {
  const { t } = useTranslation()
  const [tab, setTab] = useState(records[0]?.id ?? "")
  const eventsOf = (record: CaptureRecordDto) => events.filter(event => event.captureId === record.id)
  const notice = truncated ? <p role="status" className="rounded-xl bg-muted/60 px-3 py-2 text-sm text-muted-foreground">{t("observation.truncated")}</p> : null
  // The usual case for an upstream log: one exchange, nothing to switch between.
  if (records.length === 1 && !usage.length) return <>{notice}<Exchange record={records[0]} events={eventsOf(records[0])} /></>
  let upstream = 0
  return (
    <Tabs value={tab} onValueChange={setTab}>
      <TabsList variant="line" className="max-w-full">
        {records.map(record => {
          const label = record.side === "downstream" ? t("observation.sides.downstream") : `${t("observation.sides.upstream")} ${record.attemptOrdinal ?? ++upstream}`
          return <TabsTrigger key={record.id} value={record.id}>{label}{record.responseStatus !== null ? <span className={record.responseStatus >= 400 ? "text-destructive tabular-nums" : "text-muted-foreground tabular-nums"}>{record.responseStatus}</span> : null}</TabsTrigger>
        })}
        {usage.length ? <TabsTrigger value="usage">{t("nav.usage")}</TabsTrigger> : null}
      </TabsList>
      {records.map(record => <TabsContent key={record.id} value={record.id} className="flex flex-col gap-4 pt-4">{notice}<Exchange record={record} events={eventsOf(record)} /></TabsContent>)}
      {usage.length ? <TabsContent value="usage" className="flex flex-col gap-6 pt-4">{usage.map(record => <UsageRecordView key={record.requestId} record={record} />)}</TabsContent> : null}
    </Tabs>
  )
}
