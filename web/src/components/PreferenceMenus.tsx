import { Globe, Monitor, Palette } from "lucide-react";
import { Button } from "@/components/ui/button.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu.tsx";
import { LOCALES, useI18n, type LocaleCode, type MessageKey } from "@/i18n/index.tsx";
import { THEMES, getSystemResolvedTheme, type ResolvedTheme, type ThemePreference } from "@/lib/theme.ts";

const THEME_LABEL_KEYS: Record<ResolvedTheme, MessageKey> = {
  midnight: "theme.midnight",
  daylight: "theme.daylight",
  ocean: "theme.ocean",
  aurora: "theme.aurora",
  sunset: "theme.sunset",
  paper: "theme.paper",
  "high-contrast": "theme.highContrast",
};

export function LanguageMenu() {
  const { locale, setLocale, t } = useI18n();

  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <Button
          variant="secondary"
          size="icon"
          aria-label={t("lang.buttonAria")}
          data-testid="lang-switcher"
        >
          <Globe className="h-4 w-4" aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60" data-testid="lang-menu">
        <DropdownMenuLabel>{t("lang.menuLabel")}</DropdownMenuLabel>
        <DropdownMenuRadioGroup value={locale} onValueChange={(v) => setLocale(v as LocaleCode)}>
          {LOCALES.map((item) => (
            <DropdownMenuRadioItem key={item.code} value={item.code} lang={item.code}>
              <span className="font-mono text-[11px] uppercase text-muted w-7 shrink-0">
                {item.shortCode}
              </span>
              <span className="truncate">{item.nativeName}</span>
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function ThemeMenu({
  preference,
  onSelect,
}: {
  preference: ThemePreference;
  onSelect: (next: ThemePreference) => void;
}) {
  const { t } = useI18n();
  const sysTheme = getSystemResolvedTheme();
  const sysLabel = t(THEME_LABEL_KEYS[sysTheme]);

  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <Button
          variant="secondary"
          size="icon"
          aria-label={t("theme.buttonAria")}
          data-testid="theme-switcher"
        >
          <Palette className="h-4 w-4" aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56" data-testid="theme-menu">
        <DropdownMenuLabel>{t("theme.menuLabel")}</DropdownMenuLabel>
        <DropdownMenuRadioGroup
          value={preference}
          onValueChange={(v) => onSelect(v as ThemePreference)}
        >
          <DropdownMenuRadioItem value="system">
            <Monitor className="h-3.5 w-3.5 shrink-0 text-secondary" aria-hidden="true" />
            <span className="truncate">
              {preference === "system" ? t("theme.systemCurrent", { theme: sysLabel }) : t("theme.system")}
            </span>
          </DropdownMenuRadioItem>

          <DropdownMenuSeparator />

          {THEMES.map((theme) => (
            <DropdownMenuRadioItem key={theme.id} value={theme.id}>
              <span
                aria-hidden="true"
                className="theme-swatch inline-flex items-center -space-x-1 shrink-0"
              >
                {theme.swatches.map((color, idx) => (
                  <span
                    key={idx}
                    className="h-3.5 w-3.5 rounded-full border border-white/25"
                    style={{ backgroundColor: color }}
                  />
                ))}
              </span>
              <span className="truncate">{t(THEME_LABEL_KEYS[theme.id])}</span>
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
