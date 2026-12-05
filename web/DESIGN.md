# Design System: Leash (QDay Aevum)

## 1. Visual Theme & Atmosphere
Leash is a restrained, high-precision financial custody and AI-agent spending console built for QDay Aevum (`44005`). The aesthetic blends Linear's crisp dark-mode minimalism with Safe{Wallet}'s unmistakable status clarity and Uniswap's product-as-hero immediacy.

- **Mood:** Clinical, calm, sovereign, hardware-grade trust — never flashy, never cluttered, never text-heavy.
- **Density:** Balanced (5/10) on landing with generous breathing room (≥ 96px section rhythm on desktop); focused operational density (7/10) inside the Owner / Agent / Audit console.
- **Variance:** Offset Asymmetric (7/10) — left-aligned hero paired with a live animated product widget, asymmetric 6-column bento grid with one double-width flagship card, and structured vertical audit timeline.
- **Motion:** Fluid physics (6/10) — tactile spring interactions, live mandate spending simulation, animated horizontal flow pulses, and strict `prefers-reduced-motion` + WCAG 2.2.2 pause/play compliance.

## 2. Color Palette & Roles
Dark-first neutral zinc architecture with **one** calibrated accent color (saturation < 80%) and clean light-mode parity. Pure `#000000` and AI purple/blue neon gradients are banned.

### Dark Theme (Default)
- **Obsidian Canvas** (`#0A0A0C`) — Primary page background
- **Graphite Surface** (`#111215`) — Cards, panels, dialogs, sidebar
- **Carbon Recessed** (`#18191D`) — Inputs, chips, table headers, interactive tracks
- **Alabaster Ink** (`#F4F4F6`) — Primary headings, numeric KPIs, high-emphasis copy
- **Zinc Muted** (`#A1A1AA`) — Secondary labels, metadata (7.3:1 on Graphite)
- **Steel Subtle** (`#8B8D98`) — Tertiary timestamps, units (5.6:1 on Graphite, WCAG AA)
- **Hairline Border** (`rgba(255, 255, 255, 0.08)`) — 1px structural borders and dividers
- **Vault Emerald** (`#22C58B`, HSL 159° 71% 45%) — Singular brand accent for primary CTAs, active indicators, focus rings, and autonomous settlement pulses
- **Emerald Ink** (`#051B12`) — High-contrast text on Vault Emerald fills (8.9:1)

### Light Theme (Optional Toggle)
- **Studio Paper** (`#FAFAFA`) — Primary page background
- **Pure Surface** (`#FFFFFF`) — Cards, panels, dialogs, sidebar
- **Zinc Recessed** (`#F4F4F5`) — Inputs, chips, subtle tracks
- **Charcoal Ink** (`#09090B`) — Primary headings and values
- **Slate Muted** (`#52525B`) — Secondary labels (7.5:1 on Pure Surface)
- **Hairline Light Border** (`rgba(9, 9, 11, 0.09)`) — 1px structural borders
- **Deep Emerald** (`#0B7A53`, HSL 159° 83%→76% calibrated `#0E7C56` 79%) — Singular brand accent on light surfaces with `#FFFFFF` text (5.2:1 WCAG AA)

### Semantic Status Tokens (Guardrail States Only)
- **Paid / Verified / Active:** Emerald (`#22C58B` dark / `#0E7C56` light) on 12% emerald tint
- **Pending / Escalated / Preview:** Amber (`#FBBF24` dark / `#9A5B00` light) on 14% amber tint
- **Blocked / Revoked / Danger:** Crimson (`#F87171` dark / `#C51D26` light) on 14% red tint
- **Rejected / Idle:** Neutral Zinc (`#A1A1AA` dark / `#52525B` light) on 10% zinc tint

### Atmospheric Surface Rules
- Maximum **one** subtle radial emerald glow (`rgba(34, 197, 139, 0.14)` fading to transparent) behind the Hero live product visual.
- Subtle fixed architectural dot grid at low opacity (`0.06` dark / `0.05` light). No multi-stop rainbow gradients.

## 3. Typography Rules
- **Display & UI Sans:** `Geist Variable` (`@fontsource-variable/geist`, self-hosted) — tight tracking (`-0.035em` on hero H1, `-0.025em` on section H2), weight-driven hierarchy (`600`–`700` headings, `400`–`500` UI).
- **Financial & Technical Mono:** `Geist Mono Variable` (`@fontsource-variable/geist-mono`, self-hosted) — mandatory `font-variant-numeric: tabular-nums` on every tUSD8 amount, cap, countdown, block number, and hex address.
- **Scale:**
  - Hero H1: `clamp(2.25rem, 4.6vw, 3.75rem)`, `line-height: 1.05`, `letter-spacing: -0.035em`
  - Section H2: `clamp(1.5rem, 2.5vw, 2rem)`, `line-height: 1.15`, `letter-spacing: -0.025em`
  - KPI Figure: `clamp(1.5rem, 2.2vw, 2rem)`, tabular mono, weight `600`
  - Body / UI: `0.9375rem` (15px) / `0.875rem` (14px), relaxed leading `1.5`, max `65ch`
  - Micro labels & chips: `0.75rem` (12px), weight `500`
- **Banned:** `Inter`, generic system serifs (`Times New Roman`, `Georgia`), serif fonts inside dashboards.

## 4. Component Stylings
- **Buttons:** Crisp 10–12px radius, flat surface, tactile `active:scale-[0.98]` push feedback, zero neon outer glows, minimum 40–44px hit height on primary actions (`min-h-11` on mobile touch targets). Primary CTA uses Vault Emerald fill + dark ink; secondary uses 1px hairline outline; destructive uses muted crimson fill/outline and always opens a confirmation modal.
- **Cards & Panels:** 14–16px radius (`rounded-2xl`), 1px hairline border (`border-border`), subtle elevation only where hierarchy requires it. Inside dense console tables, prefer 1px horizontal dividers over nested card boxes.
- **Status Chips & Badges:** Compact pill (`rounded-full`), 6px status indicator dot or 12px Lucide icon, high-contrast WCAG AA foreground/background pairs.
- **Inputs & Forms:** Explicit `<label htmlFor>` above `<input id>`, tabular mono for token/numeric inputs, clear inline validation below associated via `aria-describedby`, accent focus outline (`outline-2 outline-offset-2`). No floating labels.
- **Dialogs & Tooltips:** Built on Radix UI primitives (`@radix-ui/react-dialog`, `@radix-ui/react-tooltip`) with focus trap, `Esc` dismissal, scroll containment (`overscroll-behavior: contain`), and safe default focus on destructive confirmations.
- **Toasts:** Sonner notifications showing transaction lifecycle (`pending` → `confirmed` → `failed`) with truncated tx-hash links.
- **Loaders & Empty States:** Dimension-matched skeletal shimmer rows (`aria-busy="true"`), never bare spinners. Empty states use a composed Lucide icon emblem + 1 short line + 1 clear CTA.

## 5. Layout Principles
- **Max-width containment:** `1200px` centered container on Landing; `1280px` fluid workspace with `232px` left sidebar on Desktop Console.
- **Asymmetric Hero:** 12-column CSS Grid (5 columns copy + 2 CTAs on left; 7 columns live animated Mandate + Invoice simulator on right). Never centered on desktop.
- **Asymmetric Feature Bento:** 6-column CSS Grid (`col-span-4` flagship card + `col-span-2` companion cards, collapsing cleanly to 2-col at `768px` and 1-col below `768px`). No generic 3-equal-card horizontal strips.
- **Responsive Tables:** Semantic `<table>` with `scope="col"` and sticky headers on desktop; stacked structured cards below `768px`. Zero horizontal overflow at `375px`, `768px`, and `1440px`.
- **Viewport Safety:** Use `min-h-[100dvh]` rather than `h-screen`; spacing rhythm uses `clamp(4rem, 7vw, 6.5rem)` (≥ 96px between major desktop sections).

## 6. Motion & Interaction
- **Physics:** Spring transitions (`stiffness: 260, damping: 26` for UI, `stiffness: 120, damping: 20` for hero/diagram reveals) powered by `motion` (`motion/react`), animating exclusively compositor properties (`transform`, `opacity`).
- **Live Visuals:**
  - Hero mandate simulator animates budget bar drawdown and incoming invoices resolving to `Paid`, `Pending`, or `Blocked`, with interactive scenario pills and a WCAG 2.2.2 Pause/Play control.
  - 4-step architecture flow highlights steps sequentially with a moving emerald token pulse along the connector track, plus Pause/Play control.
- **Scroll Reveals:** Progressive CSS scroll-driven view-timeline (`@supports (animation-timeline: view()) and (animation-range: entry)`) gated inside `@media (prefers-reduced-motion: no-preference)`, keeping final resting opacity at `1` so reduced-motion users see every element immediately.

## 7. Anti-Patterns (Strictly Banned)
- **No walls of text:** Landing `<main>` visible copy strictly ≤ 150 words; no paragraph longer than 1 sentence anywhere in the UI; zero inline disclaimers or helper notes (technical prose lives in `docs/how-it-works.md`, optional detail in Radix Tooltips).
- **No emojis** anywhere in the UI — use crisp Lucide icons exclusively.
- **No `Inter` font** and no pure `#000000` backgrounds.
- **No AI purple/blue neon glows**, multi-gradient backgrounds, or gradient display text.
- **No generic 3-equal-card feature rows** or centered desktop heroes.
- **No AI copy clichés** ("Elevate", "Seamless", "Unleash", "Next-Gen", "Scroll to explore") and no fabricated SLA/uptime metrics.
- **No overlapping text/graphics**, custom cursors, or `LABEL // YEAR` cyber-slop dividers.
