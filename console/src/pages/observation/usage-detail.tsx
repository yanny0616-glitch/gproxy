//! One usage record, laid out.
//!
//! The order is the order of the questions it gets opened for: what did it
//! cost and how long did it take, how many tokens of each kind, who and what
//! it was, and which upstream calls it was made of. Dynamic per-protocol
//! detail (`metrics`) has no fixed shape, so that part alone stays JSON,
//! folded.

import { useTranslation } from "react-i18next"
import type { UsageExchangeDto, UsageRecordDto } from "@/generated/sdk"
import { DetailSection, Facts, FoldPanel, JsonBlock, StatTile } from "@/components/detail-view"
import { UsageCredentialCell, UsageProviderCell } from "@/components/usage-upstream"
import { Badge } from "@/components/ui/badge"
import { formatCost, formatDurationMs, formatExactCount, formatInstant } from "@/lib/format"
import { formatCacheHitRate, formatCacheTtl, formatUsageTokens, totalInputTokens } from "@/lib/usage"

function usageStateTone(state: string | null) {
  if (state === "settled" || state === "completed") return "success" as const
  if (state === "failed") return "destructive" as const
  if (state === "cancelled" || state === "partial") return "warning" as const
  return "outline" as const
}

const hasContent = (value: unknown) => value != null && !(typeof value === "object" && Object.keys(value as object).length === 0)

export function UsageRecordView({ record }: { record: UsageRecordDto }) {
  const { t, i18n } = useTranslation()
  const locale = i18n.language
  const { tokens } = record
  const writes = tokens.cacheCreation
  const quantities = Object.entries(record.quantities)
  return (
    <div className="flex min-w-0 flex-col gap-5">
      {record.state || record.completeness || record.actualServiceTier ? (
        <div className="flex flex-wrap items-center gap-1.5">
          {record.state ? <Badge variant={usageStateTone(record.state)}>{t(`values.${record.state}`, { defaultValue: record.state })}</Badge> : null}
          {record.completeness ? <Badge variant={record.completeness === "complete" ? "secondary" : "warning"}>{t("observation.completeness")} · {record.completeness}</Badge> : null}
          {record.actualServiceTier ? <Badge variant="outline">{t("observation.serviceTier")} · {record.actualServiceTier}</Badge> : null}
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3">
        <StatTile label={t("fields.cost")}>{record.cost === null ? "—" : formatCost(record.cost, locale)}</StatTile>
        <StatTile label={t("fields.durationMs")}>{record.durationMs === null ? "—" : formatDurationMs(record.durationMs, locale)}</StatTile>
        <StatTile label={t("observation.ttftMs")}>{record.ttftMs === null ? "—" : formatDurationMs(record.ttftMs, locale)}</StatTile>
        <StatTile label={t("fields.cacheHitRate")}>{formatCacheHitRate(tokens, locale)}</StatTile>
      </div>

      <DetailSection title={t("observation.tokens")}>
        {/* Input first as the whole prompt, then the three parts it is made
            of, so the figures visibly add up; then what came back. */}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3">
          <StatTile label={t("fields.inputTokens")}>{formatUsageTokens(totalInputTokens(tokens), locale, true)}</StatTile>
          <StatTile label={t("fields.uncachedInputTokens")}>{formatUsageTokens(tokens.inputTokens, locale, true)}</StatTile>
          <StatTile label={t("fields.cachedInputTokens")}>{formatUsageTokens(tokens.cachedInputTokens, locale, true)}</StatTile>
          <StatTile label={t("fields.cacheCreationTokens")} sub={writes.length ? writes.map(entry => entry.ttlSeconds === null ? t("usage.unknownTtl") : formatCacheTtl(entry.ttlSeconds, locale)).join(" · ") : undefined}>
            {writes.length ? writes.map(entry => formatExactCount(entry.tokens, locale)).join(" · ") : "—"}
          </StatTile>
          <StatTile label={t("fields.outputTokens")}>{formatUsageTokens(tokens.outputTokens, locale, true)}</StatTile>
          <StatTile label={t("fields.reasoningTokens")}>{formatUsageTokens(tokens.reasoningTokens, locale, true)}</StatTile>
        </div>
      </DetailSection>

      <DetailSection title={t("fields.detail")}>
        <Facts items={[
          { label: t("fields.requestId"), value: <code className="font-mono text-xs">{record.requestId}</code>, copy: record.requestId, wide: true },
          { label: t("fields.model"), value: <span className="font-mono text-xs">{record.model}</span> },
          { label: t("fields.responseModel"), value: record.responseModel === null ? "—" : <span className={record.responseModel === record.model ? "font-mono text-xs" : "font-mono text-xs text-destructive"}>{record.responseModel}</span> },
          { label: t("fields.operation"), value: t(`operation.${record.operation}`, { defaultValue: record.operation }) },
          { label: t("fields.startedAtMs"), value: formatInstant(record.startedAtMs, locale) },
          { label: t("observation.endedAtMs"), value: formatInstant(record.endedAtMs, locale) ?? "—" },
          record.userId ? { label: t("fields.userId"), value: <code className="font-mono text-xs">{record.userId}</code> } : null,
          record.apiKeyId ? { label: t("fields.apiKeyId"), value: <code className="font-mono text-xs">{record.apiKeyId}</code> } : null,
          ...quantities.map(([name, amount]) => ({ label: name, value: amount })),
        ]} />
      </DetailSection>

      {record.exchanges.length ? (
        <DetailSection title={t("observation.exchanges")}>
          <ul className="flex flex-col gap-2">
            {record.exchanges.map((exchange, index) => <ExchangeRow key={exchange.attemptId ?? exchange.captureId ?? index} exchange={exchange} index={index} />)}
          </ul>
        </DetailSection>
      ) : null}

      {hasContent(record.metrics) ? <FoldPanel title={t("observation.metrics")}><JsonBlock value={record.metrics} /></FoldPanel> : null}
    </div>
  )
}

function ExchangeRow({ exchange, index }: { exchange: UsageExchangeDto; index: number }) {
  const { t, i18n } = useTranslation()
  const locale = i18n.language
  const figures: Array<[string, string]> = [
    [t("fields.inputTokens"), formatUsageTokens(totalInputTokens(exchange.tokens), locale, true)],
    [t("fields.outputTokens"), formatUsageTokens(exchange.tokens.outputTokens, locale, true)],
    [t("fields.cachedInputTokens"), formatUsageTokens(exchange.tokens.cachedInputTokens, locale, true)],
  ]
  return (
    <li className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl px-4 py-3 ring-1 ring-foreground/10">
      <span aria-hidden="true" className="flex size-7 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-medium tabular-nums">{exchange.attemptOrdinal ?? index + 1}</span>
      <div className="min-w-0 flex-1 basis-48">
        <div className="flex min-w-0 items-center gap-1.5 text-sm font-medium">
          <span className="max-w-[45%] shrink-0 truncate"><UsageProviderCell id={exchange.providerId} /></span>
          <span aria-hidden="true" className="text-muted-foreground">·</span>
          <span className="min-w-0 truncate"><UsageCredentialCell id={exchange.credentialId} /></span>
        </div>
        {exchange.model ? <div className="truncate font-mono text-xs text-muted-foreground">{exchange.model}{exchange.responseModel && exchange.responseModel !== exchange.model ? ` → ${exchange.responseModel}` : ""}</div> : null}
      </div>
      <dl className="flex shrink-0 flex-wrap gap-x-4 gap-y-1 text-xs tabular-nums">
        {figures.map(([label, value]) => <div key={label} className="flex items-baseline gap-1.5"><dt className="text-muted-foreground">{label}</dt><dd className="font-medium">{value}</dd></div>)}
      </dl>
      <span className="shrink-0 text-sm font-semibold tabular-nums">{exchange.cost === null ? "—" : formatCost(exchange.cost, locale)}</span>
    </li>
  )
}
