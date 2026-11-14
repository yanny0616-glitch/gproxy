import { formatCount, formatExactCount, formatPercent } from "@/lib/format"

export const CACHE_TOKEN_FIELDS = ["cachedInputTokens"] as const

type CacheUsage = {
  inputTokens: number | null
  cachedInputTokens: number | null
  cacheCreationTokens?: number
  cacheCreation: ReadonlyArray<{ tokens: number; ttlSeconds: number | null }>
}

/** Input is normalized uncached input. Cache reads and writes are disjoint from it. */
export function cacheHitRate(tokens: CacheUsage): number | null {
  if (tokens.inputTokens == null || tokens.cachedInputTokens == null) return null
  const writes = tokens.cacheCreationTokens ?? tokens.cacheCreation.reduce((sum, entry) => sum + entry.tokens, 0)
  const total = tokens.inputTokens + tokens.cachedInputTokens + writes
  return total > 0 ? tokens.cachedInputTokens / total : null
}

/**
 * Everything the model was sent: uncached input, cache reads and cache writes.
 *
 * `inputTokens` alone is only the part of the prompt that touched no cache.
 * A client that marks its whole prompt cacheable — Claude Code does — reports
 * a hundred thousand tokens of prompt as `inputTokens: 4`, the rest split
 * between reads and writes, and a column headed "input" that says 4 beside a
 * one-dollar charge reads as a bug. The three parts are disjoint, so their
 * sum is the prompt.
 */
export function totalInputTokens(tokens: CacheUsage): number | null {
  if (tokens.inputTokens == null) return null
  const writes = tokens.cacheCreationTokens ?? tokens.cacheCreation.reduce((sum, entry) => sum + entry.tokens, 0)
  return tokens.inputTokens + (tokens.cachedInputTokens ?? 0) + writes
}

export function formatCacheHitRate(tokens: CacheUsage, locale: string) {
  const rate = cacheHitRate(tokens)
  return rate === null ? "—" : formatPercent(rate, locale)
}

/** Unreported counts must stay distinguishable from a measured zero. */
export function formatUsageTokens(value: number | null | undefined, locale: string, exact = false) {
  return value == null ? "—" : (exact ? formatExactCount : formatCount)(value, locale)
}

export const USAGE_RANGES = { day: 86_400_000, week: 604_800_000, month: 2_592_000_000, sum: null } as const
export type UsageRange = keyof typeof USAGE_RANGES

/** All-time totals have no lower bound or trend; bounded ranges use 24 buckets. */
export function usageWindow(range: UsageRange, filter: { fromMs?: number; toMs?: number } = {}) {
  const toMs = filter.toMs ?? Date.now()
  const duration = USAGE_RANGES[range]
  const fromMs = filter.fromMs ?? (duration === null ? undefined : toMs - duration)
  return {
    fromMs,
    toMs,
    // All time has no known span; daily buckets from the first record.
    bucketMs: fromMs === undefined ? 86_400_000 : Math.max(1, Math.ceil((toMs - fromMs) / 24)),
  }
}

/** Each reported retention bucket is shown, including an explicit zero. */
export function formatCacheCreation(entries: CacheUsage["cacheCreation"], locale: string, unknownTtl: string, exact = false): string {
  return entries.length ? entries.map(entry => `${(exact ? formatExactCount : formatCount)(entry.tokens, locale)} (${entry.ttlSeconds === null ? unknownTtl : formatCacheTtl(entry.ttlSeconds, locale)})`).join(" · ") : "—"
}

export function formatCacheTtl(seconds: number, locale: string): string {
  const [value, unit] = seconds % 3600 === 0 ? [seconds / 3600, "hour"] : seconds % 60 === 0 ? [seconds / 60, "minute"] : [seconds, "second"]
  return new Intl.NumberFormat(locale, { style: "unit", unit, unitDisplay: "short" }).format(value)
}
