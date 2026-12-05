# Design System: Leash (QDay Aevum)

## 1. Visual Theme & Atmosphere
Leash is a restrained, high-precision financial custody and AI-agent spending console built for QDay Aevum (`44005`). The aesthetic blends Linear's crisp dark-mode minimalism with Safe{Wallet}'s unmistakable status clarity and Uniswap's product-as-hero immediacy.

- **Mood:** Clinical, calm, sovereign, hardware-grade trust — never flashy, never cluttered, never text-heavy.
- **Density:** Balanced (5/10) on landing with generous breathing room (≥ 96px section rhythm on desktop); focused operational density (7/10) inside the Owner / Agent / Attack Lab / Audit console.
- **Variance:** Offset Asymmetric (7/10) — left-aligned hero paired with a live animated product widget, asymmetric 12-column bento grid with one double-width flagship card, compact on-chain comparison matrix, and structured vertical audit timeline.
- **Motion:** Fluid physics (6/10) — tactile spring interactions, live mandate spending simulation, animated horizontal flow pulses, sequential Attack Lab execution, and strict `prefers-reduced-motion` + WCAG 2.2.2 pause/play compliance.

## 2. Multi-Theme Color Architecture (7 Themes + System)
Leash ships **7 full CSS-variable token sets** (`[data-theme="..."]`) plus a **System** default that tracks `prefers-color-scheme` (`midnight` for dark, `daylight` for light). Every aesthetic theme (1–6) uses one calibrated accent color with zero AI neon gradients and off-black/off-white canvases; Theme 7 (`high-contrast`) is an explicit WCAG AAA accessibility theme using pure `#000000`/`#FFFFFF` and vivid yellow `#FFE600` focus indicators, paired with `@media (forced-colors: active)` system-color fallbacks.

### Complete Token Matrix

| Theme (`data-theme`) | Scheme | Canvas (`--bg-canvas`) | Surface (`--bg-surface`) | Elevated (`--bg-elevated`) | Recessed (`--bg-recessed`) | Primary Ink (`--fg-primary`) | Muted (`--fg-muted`) | Accent (`--accent`) | Accent Ink (`--accent-ink`) | Glow (`--hero-glow`) |
|---|---|---|---|---|---|---|---|---|---|---|
| **Midnight** (`midnight`, default dark) | dark | `#0A0A0C` | `#111215` | `#17191F` | `#181A20` | `#F4F4F6` | `#8B8D98` | `#22C58B` | `#041B12` | `rgba(34,197,139,0.13)` |
| **Daylight** (`daylight`, default light) | light | `#FAFAFA` | `#FFFFFF` | `#FFFFFF` | `#F4F4F5` | `#09090B` | `#5C5C66` | `#0B754F` | `#FFFFFF` | `rgba(13,125,86,0.11)` |
| **Ocean** (`ocean`) | dark | `#070D17` | `#0D1626` | `#122036` | `#111C2E` | `#EEF6FF` | `#849BB8` | `#38BDF8` | `#041522` | `rgba(56,189,248,0.15)` |
| **Aurora** (`aurora`) | dark | `#0B0A14` | `#131122` | `#1B1830` | `#18152B` | `#F4F2FC` | `#938DB0` | `#A78BFA` | `#120926` | `rgba(167,139,250,0.14)` |
| **Sunset** (`sunset`) | dark | `#120D0A` | `#1B1410` | `#251B15` | `#221914` | `#FAF3EC` | `#A69483` | `#F58A38` | `#1A0A02` | `rgba(245,138,56,0.14)` |
| **Paper** (`paper`) | light | `#F7F4EE` | `#FFFDFA` | `#FFFDFA` | `#EFEAE1` | `#171614` | `#5C574F` | `#1D4ED8` | `#FFFFFF` | `rgba(29,78,216,0.09)` |
| **High Contrast** (`high-contrast`) | dark | `#000000` | `#000000` | `#0A0A0A` | `#121212` | `#FFFFFF` | `#D4D4D4` | `#FFE600` | `#000000` | `rgba(255,230,0,0.08)` |

### Theme Rules & Accessibility Guarantees
1. **WCAG AA Enforcement (`web/scripts/check-contrast.mjs`):** All 17 token pairs × 7 themes (119 pairs) must pass `≥ 4.5:1` for text (including alpha-composited status badge foregrounds over tinted badge backgrounds) and `≥ 3.0:1` for chart series and UI controls. `high-contrast` achieves AAA (`≥ 7.5:1` on all text and `21:1` primary contrast) with `1.5px` high-visibility borders and `3px` yellow focus outlines.
2. **Distinguishable Guardrail Statuses:** Paid (`--tone-ok-*`, green), Pending (`--tone-warn-*`, gold/amber), Blocked (`--tone-danger-*`, crimson/coral), and Rejected (`--tone-neutral-*`, neutral) remain visually distinct from each theme's brand accent — including Sunset (terracotta `#F58A38` vs gold `#FDE047` warning vs `#4ADE80` success vs `#FB7185` danger) and High Contrast (`#66FF99`, `#FFE600`, `#FF7A7A`, `#FFFFFF` paired with distinct iconography).
3. **Chart Tokens (`--chart-1`..`--chart-4`, `--chart-grid`):** Every theme defines 4 color-distinct chart series tokens verified at `≥ 3.0:1` against `--bg-surface`. Charts never rely on color alone: dashed lines, pattern/label pairing, and an accessible semantic data table accompany every SVG visualization.
4. **Zero-FOUC & Native Chrome Sync:** An inline `<head>` script resolves `?theme=` / `localStorage` / `prefers-color-scheme` before first paint, setting `data-theme`, `data-scheme`, `<meta name="color-scheme">`, and `<meta name="theme-color">`. Smooth `180ms` color transitions apply only during interactive theme switches and are completely disabled under `prefers-reduced-motion: reduce`.
5. **Forced Colors Mode (`@media (forced-colors: active)`):** Maps tokens to CSS system color keywords (`Canvas`, `CanvasText`, `ButtonBorder`, `Highlight`, `HighlightText`), disables decorative background dots/glows, reinforces active borders with `2px solid Highlight`, and limits `forced-color-adjust: none` strictly to theme picker color swatches.

## 3. Typography & Internationalization Rules
- **Display & UI Sans (Latin & Vietnamese):** `Geist Variable` (`@fontsource-variable/geist`, self-hosted) — includes native `vietnamese` woff2 subset (`U+0102–0103`, `U+0110–0111`, `U+01A0–01A1`, `U+01AF–01B0`, `U+1EA0–1EF9`). Tight display tracking (`-0.035em` on hero H1, `-0.025em` on section H2) for Latin scripts.
- **System CJK Stacks (`:lang()` switched, zero CJK webfont bloat):**
  - `:lang(zh-CN)` / `:lang(zh)`: `"Geist Variable", "PingFang SC", "Microsoft YaHei", "Noto Sans SC", ui-sans-serif, system-ui, sans-serif`
  - `:lang(ja)`: `"Geist Variable", "Hiragino Sans", "Yu Gothic", "Noto Sans JP", ui-sans-serif, system-ui, sans-serif`
  - `:lang(ko)`: `"Geist Variable", "Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans KR", ui-sans-serif, system-ui, sans-serif` (`word-break: keep-all` on headings/buttons)
  - CJK headings relax tracking to `letter-spacing: 0em` and `line-height: 1.22`.
- **Financial & Technical Mono:** `Geist Mono Variable` (`@fontsource-variable/geist-mono`, self-hosted, includes `vietnamese` subset) — mandatory `font-variant-numeric: tabular-nums` on every `tUSD8` amount, cap, countdown, block number, and hex address.
- **Locale Formatting:** All numbers, currencies, percentages, dates, and expiry countdowns format via `Intl.NumberFormat`, `Intl.DateTimeFormat`, and `Intl.RelativeTimeFormat` bound to the active `<html lang>`.
- **Banned:** `Inter`, generic system serifs (`Times New Roman`, `Georgia`), serif fonts inside dashboards.

## 4. Component Stylings
- **Buttons:** Crisp 10–12px radius, flat surface, tactile `active:scale-[0.98]` push feedback, zero neon outer glows, minimum 36–44px hit height (`min-h-11` for primary actions). Destructive buttons use tokenized `--destructive-bg`/`--destructive-fg` and always open a confirmation dialog.
- **Dropdown Menus (Language & Theme Pickers):** Built on `@radix-ui/react-dropdown-menu` with full arrow-key navigation, `Esc` dismissal, `menuitemradio` checkmark indicators, `lang="..."` on native language labels (WCAG 3.1.2), and 3-dot color swatches on themes.
- **Cards & Panels:** 14–16px radius (`rounded-2xl`), tokenized border width (`1px`, or `1.5px` solid in High Contrast), subtle elevation only where hierarchy requires it.
- **Status Chips & Badges:** Compact pill (`rounded-full`), 6px status indicator dot or 12px Lucide icon, high-contrast WCAG AA foreground/background pairs — never conveying state by color alone.
- **Attack Lab Rows & Scoreboard:** Structured single-column audit rows showing attack icon + concise label, guardrail badge, exact Solidity custom error (`PayeeMismatch`, `OverPerTxCap`, `MandateRevokedErr`, etc.) linked to its Foundry test, and `BLOCKED` / `PAID` verdict, culminating in a restrained spring scoreboard (`8/8 blocked · $0 lost`).
- **Policy Template Cards:** 4 compact one-click preset cards on Owner and inside `CreateMandateDialog` (icon, title, 3 tabular figures: cap / budget / auto-pay).
- **Accessible Spend Analytics:** Hand-rolled lightweight SVG rolling 24h spend-vs-cap chart and per-payee breakdown using `--chart-1..4`, wrapped in `<figure>`/`<figcaption>` with an accessible semantic data table alternative.
- **Inputs & Forms:** Explicit `<label htmlFor>` above `<input id>`, tabular mono for numeric inputs, clear inline validation below, accent focus outline (`var(--focus-width)` solid `var(--focus-ring)`).

## 5. Layout Principles
- **Max-width containment:** `1200px` centered container on Landing; `1440px` fluid shell with `224px` left sidebar on Desktop Console.
- **Asymmetric Hero:** 12-column CSS Grid (5 columns copy + 2 CTAs on left; 7 columns live animated Mandate + Invoice simulator on right). Never centered on desktop.
- **Asymmetric Feature Bento:** 12-column CSS Grid (`col-span-8` + `col-span-4`, `col-span-5` + `col-span-7`), collapsing cleanly to 1-col below `768px`.
- **Expansion Resilience (10 Languages):** Flexible wrapping on toolbars, chips, buttons, and table headers (`min-w-0`, no fixed heights on wrapping text) so long German, French, and Vietnamese strings never clip or trigger horizontal overflow at `375px`, `390px`, `768px`, or `1440px`.
- **Viewport Safety:** Use `min-h-[100dvh]` rather than `h-screen`.

## 6. Motion & Interaction
- **Physics:** Spring transitions (`stiffness: 260, damping: 26` for UI, `stiffness: 120, damping: 20` for hero/diagram reveals) powered by `motion` (`motion/react`), animating exclusively compositor properties (`transform`, `opacity`).
- **Accessibility:** WCAG 2.2.2 Pause/Play controls on auto-running Hero and How-It-Works visuals; Attack Lab animation completes instantly under `prefers-reduced-motion: reduce`; no confetti or flashing effects.

## 7. Anti-Patterns (Strictly Banned)
- **No walls of text:** Landing `<main>` visible English copy strictly `≤ 170` words; concise translated strings matching the English text budget.
- **No emojis** anywhere in the UI — use crisp Lucide icons exclusively.
- **No `Inter` font** and no pure `#000000` backgrounds in aesthetic themes (reserved exclusively for the `high-contrast` accessibility theme).
- **No AI purple/blue neon glows**, multi-gradient backgrounds, or gradient display text (Aurora uses muted lavender `#A78BFA` with subtle flat surfaces).
- **No generic 3-equal-card feature rows** or centered desktop heroes.
- **No vendor names in landing comparison UI** (detailed sourced comparisons live in `docs/comparison.md`).
- **No AI copy clichés** ("Elevate", "Seamless", "Unleash", "Next-Gen") and no fabricated SLA/uptime metrics.
