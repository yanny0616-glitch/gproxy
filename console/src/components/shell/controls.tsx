//! The two menus every screen offers, signed in or not: language and theme.

import { useTranslation } from "react-i18next"
import { Languages, Monitor, Moon, Sparkles, Sun } from "lucide-react"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { SUPPORTED_LANGS, setLanguage, type LangCode } from "@/i18n"
import { useTheme } from "@/lib/theme-context"
import type { Theme } from "@/lib/theme-state"

export function ThemeToggle() {
  const { t } = useTranslation()
  const { theme, setTheme } = useTheme()
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label={t("theme.label")} title={t(`theme.${theme}`)}>
          {theme === "cute" ? <Sparkles /> : theme === "system" ? <Monitor /> : theme === "dark" ? <Moon /> : <Sun />}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-40">
        <DropdownMenuRadioGroup value={theme} onValueChange={(value) => setTheme(value as Theme)}>
          <DropdownMenuRadioItem value="cute"><Sparkles />{t("theme.cute")}</DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="light"><Sun />{t("theme.light")}</DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="dark"><Moon />{t("theme.dark")}</DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="system"><Monitor />{t("theme.system")}</DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

export function LanguageMenu() {
  const { t, i18n } = useTranslation()
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="sm" aria-label={t(`language.${i18n.language as LangCode}`)}><Languages data-icon="inline-start" /><span className="hidden sm:inline">{t(`language.${i18n.language as LangCode}`)}</span></Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuRadioGroup value={i18n.language} onValueChange={(value) => void setLanguage(value as LangCode)}>
          {SUPPORTED_LANGS.map((code) => (
            <DropdownMenuRadioItem key={code} value={code}>{t(`language.${code}`)}</DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
