import { usePageTitle } from "@/lib/use-page-title"
//! The shell: one navigation, one header, and the page under it.
//!
//! The sidebar is built from [`sectionsFor`], which is built from the caller's
//! capabilities — that is the whole of v4's answer to v3's two surfaces. An
//! ordinary account sees the self-service section and nothing else; an
//! instance operator sees that section and the administrative groups, in the same
//! shell, without a second application being loaded.

import { ResizableColumns } from "@/components/resizable-columns"
import { toast } from "sonner"
import { useEffect, useRef, useState, type ReactNode } from "react"
import { useTranslation } from "react-i18next"
import { ChevronRight, ChevronsUpDown, LogOut, Menu } from "lucide-react"
import { useIsMutating, useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { INFO_KEY, instanceInfo } from "@/api/settings"
import { signOut } from "@/api/session"
import { inShell } from "@/lib/transport"
import { useConsoleContext } from "@/capability/session"
import { sectionsFor, type NavItem, type NavSection } from "@/capability/navigation"
import { InstanceFooter } from "@/components/instance-footer"
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel,
  DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet"
import { Link } from "@/components/link"
import { useRoute } from "@/lib/router"
import { LanguageMenu, ThemeToggle } from "@/components/shell/controls"
import { cn } from "@/lib/utils"

function AccountMenu() {
  const { t } = useTranslation()
  const context = useConsoleContext()
  const client = useQueryClient()
  // Reset rather than clear: clearing empties the cache but leaves the
  // mounted session query holding its last answer, which keeps the shell on
  // screen after the cookie is already gone. Resetting drops every cached
  // answer *and* re-asks for the session, which is what renders the sign-in
  // page. `onSettled` rather than `onSuccess`, because a sign-out whose
  // request failed still has to end the session on this side.
  const busy = useIsMutating() > 0
  const end = useMutation({ mutationFn: signOut, onSettled: () => client.resetQueries() })
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" className="flex w-full items-center gap-3 rounded-2xl bg-sidebar-accent/50 p-2 text-left outline-none transition-colors hover:bg-sidebar-accent focus-visible:ring-2 focus-visible:ring-ring">
          <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-full bg-sidebar-primary text-sm font-semibold text-sidebar uppercase">{context.userName.slice(0, 1)}</span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium">{context.userName}</span>
            <span className="block truncate text-xs text-muted-foreground">{t(`scope.${context.scope?.kind ?? "none"}`)}</span>
          </span>
          <ChevronsUpDown className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent side="top" align="start" className="w-56">
        <DropdownMenuLabel className="font-normal">
          <span className="block truncate text-sm">{context.userName}</span>
          <span className="block text-xs text-muted-foreground">{t(`scope.${context.scope?.kind ?? "none"}`)}</span>
        </DropdownMenuLabel>
        {inShell && context.scopes.length <= 1 ? null : <DropdownMenuSeparator />}
        {context.scopes.length > 1 ? <DropdownMenuRadioGroup value={context.scope?.selector ?? ""} onValueChange={value => { void context.switchScope?.(value).catch(error => { toast.error(String(error)) }) }}>
          {context.scopes.map(scope => <DropdownMenuRadioItem key={scope.selector} value={scope.selector} disabled={busy}>{scope.name ?? t(`scope.${scope.kind}`)}</DropdownMenuRadioItem>)}
        </DropdownMenuRadioGroup> : null}
        {/* The window is the local administrator; there is no session to end. */}
        {inShell ? null : <DropdownMenuGroup>
          <DropdownMenuItem disabled={end.isPending} onSelect={() => end.mutate()}>
            <LogOut /> {t("actions.signOut")}
          </DropdownMenuItem>
        </DropdownMenuGroup>}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function Brand({ onNavigate, version }: { onNavigate?: () => void; version?: string }) {
  const info = useQuery({ queryKey: INFO_KEY, queryFn: instanceInfo })
  const name = info.data?.instanceName === "default" ? "GPROXY" : info.data?.instanceName ?? "GPROXY"
  return (
    <Link to="/" onClick={onNavigate} className="flex min-w-0 shrink-0 items-center gap-3 rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-ring">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-sidebar-accent"><img src={`${import.meta.env.BASE_URL}favicon-96x96.png`} alt="" className="size-7" /></span>
      <span className="min-w-0">
        <span className="block max-w-36 truncate text-base leading-tight font-semibold tracking-tight" title={name}>{name}</span>
        {version ? <span className="block text-xs leading-tight text-muted-foreground">v{version}</span> : null}
      </span>
    </Link>
  )
}

const NAV_ROW = "group/row flex min-h-11 items-center gap-3 rounded-2xl p-1.5 pr-3 text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring"
const NAV_IDLE = "text-sidebar-foreground/75 hover:bg-sidebar-accent/60 hover:text-sidebar-foreground"
const NAV_ACTIVE = "bg-sidebar-accent font-medium text-sidebar-foreground"
/** The tile an icon sits in; filled with the accent on the current page so the eye finds it first. */
const NAV_ICON = "flex size-8 shrink-0 items-center justify-center rounded-xl transition-colors"
const NAV_ICON_IDLE = "bg-sidebar-accent/50 text-sidebar-foreground/70 group-hover/row:bg-sidebar-accent"
const NAV_ICON_ACTIVE = "bg-sidebar-primary text-sidebar shadow-sm"

function NavRow({ item, route, onNavigate, nested = false }: { item: NavItem; route: string; onNavigate?: () => void; nested?: boolean }) {
  const { t } = useTranslation()
  const Icon = item.icon
  const active = route === item.route
  if (nested) return (
    <Link to={item.route} onClick={onNavigate} aria-current={active ? "page" : undefined} className={cn("flex min-h-9 items-center gap-2.5 rounded-xl px-3 py-1.5 text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring", active ? "bg-sidebar-accent font-medium text-sidebar-primary" : NAV_IDLE)}>
      <span aria-hidden="true" className={cn("size-1.5 shrink-0 rounded-full", active ? "bg-sidebar-primary" : "bg-sidebar-foreground/25")} />
      <span className="min-w-0 whitespace-normal wrap-anywhere">{item.label ?? t(`nav.${item.id}`)}</span>
    </Link>
  )
  return (
    <Link to={item.route} onClick={onNavigate} aria-current={active ? "page" : undefined} className={cn(NAV_ROW, active ? NAV_ACTIVE : NAV_IDLE)}>
      <span className={cn(NAV_ICON, active ? NAV_ICON_ACTIVE : NAV_ICON_IDLE)}><Icon className="size-4.5" strokeWidth={1.75} aria-hidden="true" /></span>
      <span className="min-w-0 whitespace-normal wrap-anywhere">{item.label ?? t(`nav.${item.id}`)}</span>
    </Link>
  )
}

/** One caption and the rows under it; a multi-item section folds, a single item is just a row. */
function NavGroup({ caption, sections, route, onNavigate }: {
  caption?: string
  sections: Array<NavSection>
  route: string
  onNavigate?: () => void
}) {
  const { t } = useTranslation()
  if (!sections.length) return null
  return (
    <div className="flex flex-col gap-1">
      {caption ? <p className="px-3 pt-3 pb-1 text-[0.6875rem] font-semibold tracking-widest text-muted-foreground uppercase">{caption}</p> : null}
      {sections.map((section) => {
        if (section.standalone || section.items.length === 1) return <NavRow key={section.id} item={section.items[0]} route={route} onNavigate={onNavigate} />
        const current = section.items.some((item) => item.route === route)
        const SectionIcon = section.icon
        return (
          <details key={section.id} open={current} className="group/section">
            <summary className={cn(NAV_ROW, "cursor-pointer list-none [&::-webkit-details-marker]:hidden", current ? "font-medium text-sidebar-foreground" : NAV_IDLE)}>
              <span className={cn(NAV_ICON, current ? NAV_ICON_ACTIVE : NAV_ICON_IDLE)}><SectionIcon className="size-4.5" strokeWidth={1.75} aria-hidden="true" /></span>
              <span className="min-w-0 flex-1 wrap-anywhere">{t(`section.${section.id}`)}</span>
              <ChevronRight className="size-3.5 shrink-0 transition-transform group-open/section:rotate-90 motion-reduce:transition-none" aria-hidden="true" />
            </summary>
            <ul className="mt-1 ml-5.5 flex flex-col gap-0.5 border-l border-sidebar-border pb-1 pl-2.5">
              {section.items.map((item) => <li key={item.id}><NavRow nested item={item} route={route} onNavigate={onNavigate} /></li>)}
            </ul>
          </details>
        )
      })}
    </div>
  )
}

/**
 * One list, top to bottom: the caller's own pages, then administration.
 *
 * Upstream put the two behind a personal/admin switch, which hid half the
 * console at any moment and made "where is usage" depend on which half was
 * showing. Captions keep the two apart without hiding either.
 */
function Sidebar({ sections, route, onNavigate }: {
  sections: Array<NavSection>
  route: string
  onNavigate?: () => void
}) {
  const { t } = useTranslation()
  const info = useQuery({ queryKey: INFO_KEY, queryFn: instanceInfo })
  const personal = sections.filter(section => section.id === "self").flatMap(section =>
    section.items.map(item => ({ id: item.id, icon: item.icon, items: [item], standalone: true })),
  )
  const admin = sections.filter(section => section.id !== "self" && section.id !== "about")
  const shared = sections.filter(section => section.id === "about")
  return (
    <div className="flex h-full min-h-0 flex-col bg-sidebar text-sidebar-foreground">
      <div className="flex shrink-0 items-center px-4 pt-4 pb-2"><Brand onNavigate={onNavigate} version={info.data?.version} /></div>
      <nav aria-label={t("shell.navigation")} className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto overscroll-contain px-3 pb-4">
        <NavGroup caption={admin.length ? t("shell.personal") : undefined} sections={personal} route={route} onNavigate={onNavigate} />
        <NavGroup caption={t("shell.admin")} sections={admin} route={route} onNavigate={onNavigate} />
        <NavGroup sections={shared} route={route} onNavigate={onNavigate} />
      </nav>
      <div className="shrink-0 p-3"><AccountMenu /></div>
    </div>
  )
}

/** The routes a phone's tab bar offers, in priority order; the first four the caller may enter are shown. */
const TAB_ROUTES = ["/", "/providers", "/credential-usage", "/observation/usage", "/keys", "/usage", "/requests"]

/**
 * The phone's navigation: the destinations used most, one thumb away, and the
 * full list behind "more". A drawer alone made every page change two taps and
 * a reach to the top corner.
 */
function TabBar({ sections, route, onMore, moreOpen }: {
  sections: Array<NavSection>
  route: string
  onMore: () => void
  moreOpen: boolean
}) {
  const { t } = useTranslation()
  const items = sections.flatMap(section => section.items)
  const tabs = TAB_ROUTES.flatMap(target => items.filter(item => item.route === target)).slice(0, 4)
  const elsewhere = !tabs.some(item => item.route === route)
  const cell = "flex min-h-12 w-full flex-col items-center justify-center gap-1 px-1 text-[0.6875rem] leading-none outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
  return (
    <nav aria-label={t("shell.quickNavigation")} className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden">
      <ul className="mx-auto grid max-w-xl" style={{ gridTemplateColumns: `repeat(${tabs.length + 1}, minmax(0, 1fr))` }}>
        {tabs.map(item => {
          const Icon = item.icon
          const active = item.route === route
          return (
            <li key={item.id}>
              <Link to={item.route} aria-current={active ? "page" : undefined} className={cn(cell, active ? "font-medium text-sidebar-primary" : "text-muted-foreground")}>
                <span className={cn("flex h-7 w-12 items-center justify-center rounded-full transition-colors", active && "bg-sidebar-accent")}><Icon className="size-5" strokeWidth={1.75} aria-hidden="true" /></span>
                <span className="max-w-full truncate">{item.label ?? t(`nav.${item.id}`)}</span>
              </Link>
            </li>
          )
        })}
        <li>
          <button type="button" aria-haspopup="dialog" aria-expanded={moreOpen} onClick={onMore} className={cn(cell, elsewhere ? "font-medium text-sidebar-primary" : "text-muted-foreground")}>
            <span className={cn("flex h-7 w-12 items-center justify-center rounded-full transition-colors", elsewhere && "bg-sidebar-accent")}><Menu className="size-5" strokeWidth={1.75} aria-hidden="true" /></span>
            <span>{t("shell.more")}</span>
          </button>
        </li>
      </ul>
    </nav>
  )
}

export function AppShell({ children }: { children: ReactNode }) {
  const { t } = useTranslation()
  const context = useConsoleContext()
  const route = useRoute()
  const navRoute = route.startsWith("/providers/") ? "/providers" : route === "/settings/transfer" ? "/settings" : route
  const sections = sectionsFor(context)
  const section = sections.find((group) => group.items.some((item) => item.route === navRoute))
  const item = section?.items.find((item) => item.route === navRoute)
  const info = useQuery({ queryKey: INFO_KEY, queryFn: instanceInfo })
  usePageTitle(item ? t(`nav.${item.id}`) : t("shell.mainContent"), info.data?.instanceName === "default" ? "GPROXY" : info.data?.instanceName ?? "GPROXY")
  const ActiveIcon = item?.icon
  const [open, setOpen] = useState(false)
  const mainRef = useRef<HTMLElement>(null)
  const previousRoute = useRef(route)
  const drawerRoute = useRef(route)

  useEffect(() => {
    if (previousRoute.current === route) return
    previousRoute.current = route
    const frame = requestAnimationFrame(() => mainRef.current?.focus({ preventScroll: true }))
    return () => cancelAnimationFrame(frame)
  }, [route])

  return (
    <>
    <a href="#console-main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-40 focus:rounded-lg focus:bg-background focus:px-4 focus:py-3 focus:text-foreground" onClick={event => { event.preventDefault(); mainRef.current?.focus() }}>{t("shell.skipToContent")}</a>
    <ResizableColumns storageKey="gproxy.layout.navigation.v1" initialWidth={248} minWidth={192} maxWidth={400} contentMinWidth={640} label={t("shell.navigation")} handleClassName="sticky top-0 h-dvh bg-transparent" className="min-h-dvh text-foreground">
      <aside className="sticky top-0 hidden h-dvh p-3 pr-0 lg:block">
        <div className="h-full overflow-hidden rounded-3xl border border-sidebar-border shadow-sm"><Sidebar sections={sections} route={navRoute} /></div>
      </aside>
      <div className="min-w-0">
        <header className="sticky top-0 z-30 flex min-h-12 items-center gap-2 bg-background/80 px-3.5 py-1.5 backdrop-blur lg:min-h-16 lg:px-8">
          <div className="min-w-0 flex-1 lg:hidden"><Brand /></div>
          {section && item && ActiveIcon ? (
            <div className="hidden min-w-0 items-center gap-2.5 text-sm lg:flex">
              {!section.standalone && section.items.length > 1 ? <><span className="text-muted-foreground">{t(`section.${section.id}`)}</span>
              <ChevronRight className="size-3.5 text-muted-foreground" aria-hidden="true" /></> : null}
              <ActiveIcon className="size-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <span className="truncate font-medium">{item.label ?? t(`nav.${item.id}`)}</span>
            </div>
          ) : null}
          <div className="ml-auto flex shrink-0 items-center gap-0.5 rounded-full border border-border bg-card p-0.5 shadow-xs">
            <LanguageMenu />
            <ThemeToggle />
          </div>
        </header>
        {/* The bottom padding clears the phone's fixed tab bar, plus the home indicator. */}
        <main id="console-main" ref={mainRef} tabIndex={-1} aria-label={t("shell.mainContent")} className="scroll-mt-20 mx-auto w-full min-w-0 max-w-[1400px] px-3.5 pt-3 pb-[calc(4.75rem+env(safe-area-inset-bottom))] lg:px-8 lg:pt-7 lg:pb-10">
          {!context.scope && context.scopes.length ? <div className="mb-6 flex flex-col gap-2"><p>{t("management.chooseScope")}</p><Select onValueChange={value => { void context.switchScope?.(value).catch(error => toast.error(String(error))) }}><SelectTrigger aria-label={t("management.chooseScope")}><SelectValue placeholder={t("management.chooseScope")} /></SelectTrigger><SelectContent><SelectGroup>{context.scopes.map(scope => <SelectItem key={scope.selector} value={scope.selector}>{scope.name ?? t(`scope.${scope.kind}`)}</SelectItem>)}</SelectGroup></SelectContent></Select></div> : null}
          {children}
          <InstanceFooter />
        </main>
      </div>
    </ResizableColumns>
    <TabBar sections={sections} route={navRoute} moreOpen={open} onMore={() => { drawerRoute.current = route; setOpen(true) }} />
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetContent side="left" onCloseAutoFocus={event => {
        if (drawerRoute.current !== route) { event.preventDefault(); mainRef.current?.focus({ preventScroll: true }) }
      }} closeLabel={t("actions.close")} aria-describedby={undefined} className="gap-0 data-[side=left]:w-72 data-[side=left]:sm:max-w-72">
        <SheetTitle className="sr-only">{t("shell.navigation")}</SheetTitle>
        <Sidebar sections={sections} route={navRoute} onNavigate={() => setOpen(false)} />
      </SheetContent>
    </Sheet>
    </>
  )
}
