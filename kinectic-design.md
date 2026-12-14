------
 name: Kinetic (Single-Trainer Edition)
colors:
  surface: '#f7f9fb'
  surface-dim: '#d8dadc'
  surface-bright: '#f7f9fb'
  surface-container-lowest: '#ffffff'
  surface-container-low: '#f2f4f6'
  surface-container: '#eceef0'
  surface-container-high: '#e6e8ea'
  surface-container-highest: '#e0e3e5'
  on-surface: '#191c1e'
  on-surface-variant: '#3c4a42'
  inverse-surface: '#2d3133'
  inverse-on-surface: '#eff1f3'
  outline: '#6c7a71'
  outline-variant: '#bbcabf'
  surface-tint: '#006c49'
  primary: '#006c49'
  on-primary: '#ffffff'
  primary-container: '#10b981'
  on-primary-container: '#00422b'
  inverse-primary: '#4edea3'
  secondary: '#565e74'
  on-secondary: '#ffffff'
  secondary-container: '#dae2fd'
  on-secondary-container: '#5c647a'
  tertiary: '#a43a3a'
  on-tertiary: '#ffffff'
  tertiary-container: '#fc7c78'
  on-tertiary-container: '#711419'
  error: '#ba1a1a'
  on-error: '#ffffff'
  error-container: '#ffdad6'
  on-error-container: '#93000a'
  primary-fixed: '#6ffbbe'
  primary-fixed-dim: '#4edea3'
  on-primary-fixed: '#002113'
  on-primary-fixed-variant: '#005236'
  secondary-fixed: '#dae2fd'
  secondary-fixed-dim: '#bec6e0'
  on-secondary-fixed: '#131b2e'
  on-secondary-fixed-variant: '#3f465c'
  tertiary-fixed: '#ffdad7'
  tertiary-fixed-dim: '#ffb3af'
  on-tertiary-fixed: '#410005'
  on-tertiary-fixed-variant: '#842225'
  background: '#f7f9fb'
  on-background: '#191c1e'
  surface-variant: '#e0e3e5'
typography:
  display-lg:
    fontFamily: Lexend
    fontSize: 40px
    fontWeight: '700'
    lineHeight: 48px
    letterSpacing: -0.02em
  display-lg-mobile:
    fontFamily: Lexend
    fontSize: 32px
    fontWeight: '700'
    lineHeight: 38px
    letterSpacing: -0.02em
  headline-lg:
    fontFamily: Lexend
    fontSize: 28px
    fontWeight: '600'
    lineHeight: 36px
    letterSpacing: -0.015em
  headline-md:
    fontFamily: Lexend
    fontSize: 22px
    fontWeight: '600'
    lineHeight: 28px
    letterSpacing: -0.01em
  headline-sm:
    fontFamily: Lexend
    fontSize: 18px
    fontWeight: '600'
    lineHeight: 24px
    letterSpacing: 0em
  body-lg:
    fontFamily: Plus Jakarta Sans
    fontSize: 16px
    fontWeight: '400'
    lineHeight: 24px
    letterSpacing: 0em
  body-md:
    fontFamily: Plus Jakarta Sans
    fontSize: 14px
    fontWeight: '400'
    lineHeight: 20px
    letterSpacing: 0em
  body-sm:
    fontFamily: Plus Jakarta Sans
    fontSize: 12px
    fontWeight: '400'
    lineHeight: 16px
    letterSpacing: 0.01em
  label-lg:
    fontFamily: Plus Jakarta Sans
    fontSize: 14px
    fontWeight: '600'
    lineHeight: 20px
    letterSpacing: 0.01em
  label-md:
    fontFamily: Plus Jakarta Sans
    fontSize: 12px
    fontWeight: '600'
    lineHeight: 16px
    letterSpacing: 0.02em
  label-sm:
    fontFamily: Plus Jakarta Sans
    fontSize: 11px
    fontWeight: '600'
    lineHeight: 14px
    letterSpacing: 0.04em
rounded:
  sm: 0.25rem
  DEFAULT: 0.5rem
  md: 0.75rem
  lg: 1rem
  xl: 1.5rem
  full: 9999px
spacing:
  gutter: 1rem
  margin: 1rem
  space-xs: 0.25rem
  space-sm: 0.5rem
  space-md: 1rem
  space-lg: 1.5rem
  space-xl: 2rem
---

## Brand & Style

**Kinetic** is the design system for a **single-trainer personal training and coaching storefront**. Designed around one independent trainer's brand and personal schedule—never a multi-coach directory or marketplace—it serves active clients booking an intro assessment, strength block, conditioning session, or session bundle with zero friction.

The interface evokes **crisp energy, focus, and approachability**, using a bright, sunlit studio palette rather than dark or aggressive gym tropes:
- **Sunlit Studio Surfaces:** Layered light surfaces (`#f7f9fb` / `#ffffff`) keep attention on the trainer's profile, session options, and available times.
- **High-Contrast Legibility:** Deep ink (`#191c1e` / `#0f172a`) ensures clear reading on mobile screens between sets or on the move.
- **Focused Athletic Accent:** Vibrant emerald (`#10b981` / `#006c49`) highlights primary booking actions, selected time slots, active dates, and session progress.

## Colors

Tokens pair a high-contrast light surface system with athletic emerald accents and slate/ink hierarchy:
- **Primary Action & Accents (`#10b981` `primary-container` / `#006c49` `primary`):** Primary CTAs (e.g., `"Book Session"`, `"Confirm Booking"`), active tab indicators, selected date/time chips, and progress bars. Use `#ffffff` (`on-primary`) for text/icons on primary buttons and `#00422b` (`on-primary-container`) or `#059669` on soft emerald surfaces.
- **Primary Ink (`#191c1e` `on-surface` / `#0f172a`):** Headlines, trainer name, session titles, and primary copy.
- **Canvas & Layered Surfaces:** `#f7f9fb` (`surface` / `background`) primary canvas; `#ffffff` (`surface-container-lowest`) elevated cards; `#f2f4f6` (`surface-container-low`) through `#e0e3e5` (`surface-container-highest`) for subtle surface steps; `#e2e8f0` / `#bbcabf` (`outline-variant`) for `1px` borders and dividers; `#6c7a71` (`outline`) and `#3c4a42` (`on-surface-variant`) for secondary metadata (duration, format, location, policies).
- **Status & Semantic:** Use `tertiary` (`#a43a3a` / `#711419`) and `error` (`#ba1a1a` / `#93000a`) sparingly for cancellation cutoffs, expired holds, or validation errors.

## Typography

- **Display & Headings (`Lexend`):** Wide, open letterforms for confident studio titles, trainer branding, and dashboard section headers (`display-lg` 40px/48px, `display-lg-mobile` 32px/38px, `headline-lg` 28px/36px, `headline-md` 22px/28px, `headline-sm` 18px/24px).
- **Body & UI Labels (`Plus Jakarta Sans`):** Clean geometric-humanist sans-serif for session descriptions, intake questions, policy notes, and form controls (`body-lg` 16px, `body-md` 14px, `body-sm` 12px, `label-lg` 14px, `label-md` 12px, `label-sm` 11px).
- **Tabular Numerals:** Apply `font-variant-numeric: tabular-nums` (`tabular-nums`) across all time slots, durations, prices, checkout hold timers, and session counts so times and figures align cleanly.

## Layout & Spacing

Mobile-first responsive layout built for quick thumb-driven booking from social bio links:
- **Mobile (< 640px):** 4-column fluid grid with `1rem` (16px) outer margins and `1rem` (16px) gutters. Trainer header, service cards, and booking form span full width; compact stat tiles (e.g., `"Session Length"`, `"Notice Window"`) sit in 2 columns.
- **Tablet (640px – 1024px):** 8-column fluid grid with `1.5rem` (24px) margins and `1rem` (16px) gutters; session cards reflow cleanly into a 2-column grid.
- **Desktop (> 1024px):** 12-column fluid grid capped at `max-w-[1200px]`, with `2rem` (32px) margins and `1.5rem` (24px) gutters.

### Spacing Rhythm
- `space-xs` (`0.25rem` / 4px): Tight icon-to-label spacing.
- `space-sm` (`0.5rem` / 8px): Metadata gaps, tag/chip spacing, and compact slot grids.
- `space-md` (`1rem` / 16px): Standard card padding (`16px`) and vertical spacing between form fields.
- `space-lg` (`1.5rem` / 24px) & `space-xl` (`2rem` / 32px): Section separation across profile, service selection, date/time picker, and booking summary.

## Elevation & Depth

- **Surface Contrast First:** `#f7f9fb` canvas paired with `#ffffff` cards and `1px` borders (`#e2e8f0` / `#bbcabf`) rather than heavy drop shadows.
- **Floating & Sticky Elements:** Sticky mobile booking bars, summary footers, and bottom sheets use `0 8px 24px -4px rgba(15, 23, 42, 0.08)` with a subtle `1px` border so they stay distinct over scrolling content.
- **Selected State:** Selected date pills, time slots, or active service options use a `1.5px` `#10b981` border with a soft emerald tint (`rgba(16, 185, 129, 0.1)`).

## Shapes

- **Cards & Containers (`1rem` / 16px — `rounded-lg`):** Session cards, trainer profile card, booking summary card, and modal sheets.
- **Controls & Inputs (`0.5rem` / 8px — `DEFAULT`):** Form inputs, intake textareas, and secondary rectangular controls.
- **Nested Media (`0.75rem` / 12px — `rounded-md`):** Session or studio thumbnails nested inside `16px` cards for concentric rounding.
- **Pills & Avatars (`9999px` — `rounded-full`):** Primary CTAs, time slot/filter chips, and the circular trainer portrait avatar.

## Components

### Buttons
- **Primary CTA:** Pill-shaped (`9999px`), `#10b981` (`#006c49` hover/pressed), `#ffffff` `label-lg` text, minimum `48px` height (`min-h-12`).
- **Secondary / Ghost:** Pill-shaped (`9999px`) or `0.5rem` (`8px`) where compact, `#ffffff` surface with `1px solid #e2e8f0` border and `#0f172a` / `#191c1e` text.
- **Disabled State:** `#e2e8f0` / `#e0e3e5` background, `#64748b` / `#6c7a71` text, no shadow.

### Chips (Dates & Time Slots)
- **Default:** `1px solid #e2e8f0` border, `#ffffff` background, `#0f172a` `label-md` text with `tabular-nums`, `8px` vertical and `14px` horizontal padding (`py-2 px-3.5`), minimum `44px`–`48px` tap target.
- **Selected:** `1.5px solid #10b981` border, `rgba(16, 185, 129, 0.1)` background, `#059669` / `#006c49` bold text.

### Cards (Trainer & Training Services)
- `#ffffff` surface, `1px solid #e2e8f0` border, `16px` (`1rem`) border radius, `16px` internal padding.
- **Trainer Header:** Circular avatar (`9999px`), trainer name (`headline-lg` / `headline-md`), tagline/specialties, and studio or virtual format badge.
- **Service Card:** Session title (`headline-sm`), duration and price in `tabular-nums`, short description, delivery mode, and clear selection state.

### Lists & Admin Agenda Rows
- Full-width rows with `12px` vertical padding (`py-3`), minimum `48px` height (`min-h-12`), and `1px solid #e2e8f0` dividers inset `16px` (`mx-4`).

### Input Fields
- `48px` height (`h-12`), `0.5rem` (`8px`) radius, `#ffffff` background, `1px solid #e2e8f0` border, `Plus Jakarta Sans` `body-md` / `body-lg`.
- **Focus State:** `1.5px solid #10b981` border with `0 0 0 3px rgba(16, 185, 129, 0.15)` focus ring.

### Checkboxes & Radio Buttons
- `20px` size (`w-5 h-5`), `6px` radius for checkboxes and full circle (`9999px`) for radios; `1.5px solid #cbd5e1` border when unchecked; `#10b981` fill with crisp `#ffffff` checkmark/dot when checked.

### Progress Indicators
- **Linear Progress Bars:** `8px` height (`h-2`), `#e2e8f0` / `#e0e3e5` pill track, `#10b981` pill fill for package credits or booking step progress.