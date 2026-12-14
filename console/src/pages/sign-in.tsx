//! The sign-in page, which is also the signed-out state of the whole console.
//!
//! There is one form and no account creation: v4 has no self-registration, and
//! the first administrator is minted by `gproxy bootstrap admin` on the
//! command line. A console that offered a "sign up" link would be promising
//! something no route answers.

import { useState, type FormEvent } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { LockKeyhole, Sparkles, UserRound } from "lucide-react"
import { useTranslation } from "react-i18next"
import { signIn } from "@/api/session"
import { SESSION_KEY } from "@/capability/session"
import { ErrorNotice } from "@/components/state"
import { InstanceFooter } from "@/components/instance-footer"
import { PrivacyNotice } from "@/components/privacy-notice"
import { Button } from "@/components/ui/button"
import { Field, FieldLabel } from "@/components/ui/field"
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group"
import { INFO_KEY, instanceInfo } from "@/api/settings"
import { LanguageMenu, ThemeToggle } from "@/components/shell/controls"
import { usePageTitle } from "@/lib/use-page-title"

export function SignInPage() {
  const { t } = useTranslation()
  usePageTitle(t("signIn.title"))
  const client = useQueryClient()
  const [name, setName] = useState("")
  const [password, setPassword] = useState("")

  const submit = useMutation({
    mutationFn: () => signIn(name, password),
    // The cookie is set by the response; refetching the context is what turns
    // this page into the shell.
    onSuccess: () => client.invalidateQueries({ queryKey: SESSION_KEY }),
  })

  const onSubmit = (event: FormEvent) => {
    event.preventDefault()
    if (!name.trim() || !password) return
    submit.mutate()
  }

  const info = useQuery({ queryKey: INFO_KEY, queryFn: instanceInfo })
  const instance = info.data?.instanceName === "default" ? "GPROXY" : info.data?.instanceName ?? "GPROXY"

  return (
    <main className="relative flex min-h-dvh flex-col items-center justify-center px-4 py-16 text-foreground">
      <div className="absolute top-3 right-3 flex items-center gap-0.5 rounded-full border border-border bg-card p-0.5 shadow-xs">
        <LanguageMenu />
        <ThemeToggle />
      </div>
      <div data-slot="card" className="grid w-full max-w-sm overflow-hidden rounded-3xl bg-card ring-1 ring-foreground/10 md:max-w-3xl md:grid-cols-[5fr_6fr]">
        {/* The welcome panel: decoration only, so it is hidden from assistive tech apart from the name. */}
        <div className="relative flex flex-col items-center justify-center gap-4 overflow-hidden px-6 py-8 text-center md:py-14" style={{ background: "var(--hero)" }}>
          <span aria-hidden="true" className="absolute -top-10 -left-10 size-36 rounded-full bg-card/40" />
          <span aria-hidden="true" className="absolute -right-8 -bottom-12 size-44 rounded-full bg-card/30" />
          <Sparkles aria-hidden="true" className="absolute top-6 right-8 size-5 text-sidebar-primary/50" />
          <Sparkles aria-hidden="true" className="absolute bottom-8 left-8 size-4 text-sidebar-primary/40" />
          <span className="relative flex size-20 items-center justify-center rounded-[1.75rem] bg-card shadow-lg md:size-24"><img src={`${import.meta.env.BASE_URL}favicon-96x96.png`} alt="" className="size-14 md:size-16" /></span>
          <p className="relative max-w-56 truncate text-xl font-semibold tracking-tight md:text-2xl" title={instance}>{instance}</p>
        </div>
        <div className="flex flex-col justify-center gap-6 p-6 md:p-10">
          <h1 className="text-2xl font-semibold tracking-tight">{t("signIn.welcome")}</h1>
          <form className="space-y-4" onSubmit={onSubmit}>
            {submit.error ? <ErrorNotice error={submit.error} /> : null}
            <Field>
              <FieldLabel htmlFor="sign-in-name">{t("fields.name")}</FieldLabel>
              <InputGroup className="h-11">
                <InputGroupAddon><UserRound aria-hidden="true" /></InputGroupAddon>
                <InputGroupInput id="sign-in-name" required autoComplete="username" autoFocus value={name} onChange={(event) => setName(event.target.value)} />
              </InputGroup>
            </Field>
            <Field>
              <FieldLabel htmlFor="sign-in-password">{t("fields.password")}</FieldLabel>
              <InputGroup className="h-11">
                <InputGroupAddon><LockKeyhole aria-hidden="true" /></InputGroupAddon>
                <InputGroupInput id="sign-in-password" required type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} />
              </InputGroup>
            </Field>
            <Button type="submit" size="lg" className="h-11 w-full text-base" disabled={submit.isPending}>
              {t("actions.signIn")}
            </Button>
          </form>
          <div className="text-center text-sm"><PrivacyNotice link /></div>
        </div>
      </div>
      {info.data ? <p className="mt-6 text-xs text-muted-foreground">GPROXY v{info.data.version}</p> : null}
      <InstanceFooter />
    </main>
  )
}
