//! Usage totals, as a row of figures.
//!
//! `truncated` is shown rather than hidden: the scan has a row cap, and a
//! summary that silently describes the first N records instead of all of them
//! is a number somebody will make a decision on.

import type { CSSProperties } from "react"
import { useTranslation } from "react-i18next"
import { ArrowDownToLine, ArrowUpFromLine, Coins, Send, type LucideIcon } from "lucide-react"
import type { UsageSummaryDto } from "@/generated/app"
import { CACHE_TOKEN_FIELDS, formatCacheCreation, formatCacheHitRate, formatUsageTokens, totalInputTokens } from "@/lib/usage"
import { formatCost, formatCount, formatNumber } from "@/lib/format"

/**
 * The four figures a reader arrives for get a tile each; everything else is
 * detail and shares one quieter panel. Nine equal boxes made "how much did it
 * cost" no easier to find than the cache-write count.
 */
const HEADLINES: Array<{ key: "requests" | "cost" | "inputTokens" | "outputTokens"; icon: LucideIcon; tone: string }> = [
  { key: "requests", icon: Send, tone: "var(--state-info)" },
  { key: "cost", icon: Coins, tone: "var(--state-warning)" },
  { key: "inputTokens", icon: ArrowDownToLine, tone: "var(--state-healthy)" },
  { key: "outputTokens", icon: ArrowUpFromLine, tone: "var(--sidebar-primary)" },
]

export function UsageSummary({ summary }: { summary: UsageSummaryDto }) {
  const { t, i18n } = useTranslation()
  const headline: Record<(typeof HEADLINES)[number]["key"], string> = {
    requests: formatCount(summary.requests, i18n.language),
    cost: formatCost(summary.cost, i18n.language),
    inputTokens: formatUsageTokens(totalInputTokens(summary), i18n.language),
    outputTokens: formatCount(summary.outputTokens, i18n.language),
  }
  const details: Array<[string, string]> = [
    ["averageOutputTps", summary.averageOutputTps == null ? "—" : `${formatNumber(summary.averageOutputTps, i18n.language)} token/s`],
    ["reasoningTokens", formatCount(summary.reasoningTokens, i18n.language)],
    ["uncachedInputTokens", formatCount(summary.inputTokens, i18n.language)],
    ...CACHE_TOKEN_FIELDS.map(key => [key, formatUsageTokens(summary[key], i18n.language)] as [string, string]),
    ["cacheCreationTokens", formatCacheCreation(summary.cacheCreation, i18n.language, t("usage.unknownTtl"))],
    ["cacheHitRate", formatCacheHitRate(summary, i18n.language)],
  ]
  return (
    <div className="flex flex-col gap-3">
      <dl className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {HEADLINES.map(({ key, icon: Icon, tone }) => (
          <div key={key} data-slot="card" style={{ "--tone": tone } as CSSProperties} className="flex items-center gap-3 rounded-2xl bg-card p-3 ring-1 ring-foreground/10 sm:p-4">
            <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[color-mix(in_oklch,var(--tone)_15%,transparent)] text-(--tone) sm:size-11"><Icon className="size-5" strokeWidth={1.75} /></span>
            <div className="min-w-0">
              <dt className="truncate text-xs text-muted-foreground">{t(`fields.${key}`)}</dt>
              <dd className="truncate text-xl font-semibold tracking-tight tabular-nums sm:text-2xl" title={headline[key]}>{headline[key]}</dd>
            </div>
          </div>
        ))}
      </dl>
      <div data-slot="card" className="rounded-2xl bg-card p-4 ring-1 ring-foreground/10">
        <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3 xl:grid-cols-5">
          {details.map(([key, value]) => (
            <div key={key} className="min-w-0">
              <dt className="truncate text-xs text-muted-foreground">{t(`fields.${key}`)}</dt>
              <dd className="mt-0.5 font-medium tabular-nums wrap-anywhere">{value}</dd>
            </div>
          ))}
          {Object.entries(summary.quantities).map(([key, value]) => (
            <div key={`quantity-${key}`} className="min-w-0">
              <dt className="truncate text-xs text-muted-foreground">{t(`modelUI.metrics.${key}`, { defaultValue: key })}</dt>
              <dd className="mt-0.5 font-medium break-all tabular-nums">{value}{key.endsWith("_seconds") ? ` ${t("modelUI.units.second")}` : ""}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 border-t border-border pt-3 text-xs text-muted-foreground">{t("usage.cacheHitRateHelp")}</p>
      </div>
      {summary.truncated ? (
        <p className="text-xs text-state-warning">
          {t("usage.truncated", { scanned: formatCount(summary.scanned, i18n.language) })}
        </p>
      ) : null}
    </div>
  )
}
