import { fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { beforeEach, expect, it, vi } from "vitest"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import "@/i18n"
import { CredentialUsagePage } from "./usage-board"
import { credentials } from "@/api/configuration"
import { credentialDirectory, credentialQuota, probeQuota } from "@/api/credentials"
import type { CredentialProviderDto } from "@/generated/app"
import type { CredentialCycleDto, CredentialDto } from "@/generated/sdk"

vi.mock("@/api/credentials", () => ({ credentialDirectory: vi.fn(), credentialQuota: vi.fn(), probeQuota: vi.fn(), quotaResetCredits: vi.fn(), resetUpstreamQuota: vi.fn() }))
vi.mock("@/api/configuration", () => ({ credentials: { list: vi.fn() } }))

const capabilities = { refresh: true, quotaQuery: true, quotaReset: false, services: true, websocket: false, paidUsage: false }
const provider = (id: string, name: string): CredentialProviderDto => ({ id, name, displayName: null, channel: "claudecode", enabled: true, credentialKinds: ["oauth"], loginModes: [], loginVariants: [], capabilities })
const credential = (id: string, providerId: string, label: string): CredentialDto => ({ id, providerId, label, organizationId: null, teamId: null, userId: null, authKind: "oauth", hasSecret: true, version: 0, connectionProfileId: null, proxy: null, metadata: {}, expiresAtMs: null, refreshExpiresAtMs: null, status: "active", statusReason: null, enabled: true })
const cycle = (credentialId: string, windowId: string, usedPercent: string): CredentialCycleDto => ({ id: `${credentialId}-${windowId}`, credentialId, windowId, dimensionId: null, scope: null, startsAtMs: 1_790_000_000_000, endsAtMs: 1_790_018_000_000, boundary: "observed", openedBy: "first_use", closedAtMs: null, costUsd: "1.5", sample: { usedPercent, used: null, limit: null, costUsd: "1.5", atMs: 1_790_001_000_000 }, estimatedAllowanceUsd: null, balance: null })

function mount() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  return render(<QueryClientProvider client={client}><CredentialUsagePage /></QueryClientProvider>)
}

beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(credentialDirectory).mockResolvedValue([provider("p1", "Claude pool"), provider("p2", "Spare pool")])
  vi.mocked(credentials.list).mockResolvedValue({ items: [credential("a", "p1", "Account A"), credential("b", "p2", "Account B")], total: 2, offset: 0, limit: 500 })
  vi.mocked(credentialQuota).mockImplementation(async id => ({ cycles: id === "a" ? [cycle("a", "five_hour", "96"), cycle("a", "seven_day", "40")] : [], blocks: [] }))
  vi.mocked(probeQuota).mockResolvedValue({ observedAtMs: 1_790_001_000_000, entries: [] })
})

it("shows every credential's stored windows without asking the upstream", async () => {
  mount()
  expect(await screen.findByRole("progressbar", { name: "5-hour quota" })).toHaveAttribute("aria-valuenow", "96")
  expect(screen.getByRole("progressbar", { name: "7-day quota" })).toHaveAttribute("aria-valuenow", "40")
  expect(screen.getByRole("heading", { name: "Account B" })).toBeInTheDocument()
  expect(probeQuota).not.toHaveBeenCalled()
})

it("narrows to one provider and by search", async () => {
  mount()
  await screen.findByRole("heading", { name: "Account A" })
  fireEvent.click(within(screen.getByRole("group", { name: "Providers" })).getByRole("button", { name: /Spare pool/ }))
  expect(screen.queryByRole("heading", { name: "Account A" })).not.toBeInTheDocument()
  expect(screen.getByRole("heading", { name: "Account B" })).toBeInTheDocument()
  fireEvent.change(screen.getByRole("textbox", { name: "Search credentials" }), { target: { value: "zzz" } })
  expect(screen.getByText("No credentials match")).toBeInTheDocument()
})

it("probes each visible credential on refresh all and reloads the stored readings", async () => {
  mount()
  await screen.findByRole("heading", { name: "Account A" })
  fireEvent.click(screen.getByRole("button", { name: "Refresh all" }))
  await waitFor(() => expect(probeQuota).toHaveBeenCalledTimes(2))
  await waitFor(() => expect(vi.mocked(credentialQuota).mock.calls.length).toBeGreaterThanOrEqual(4))
})
