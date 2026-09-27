# Snipwise Design System

## Base palette (Claude-derived)

Warm cream canvas + scarce coral CTA + dark navy product surfaces.

| Token | Hex | Use |
|-------|-----|-----|
| `canvas` | `#faf9f5` | Page background (not white) |
| `surface-card` | `#efe9de` | Card backgrounds |
| `surface-dark` | `#181715` | Code blocks, dark cards |
| `primary` (coral) | `#cc785c` | Primary CTA, brand accent |
| `primary-active` | `#a9583e` | CTA hover |
| `ink` | `#141413` | Headlines, primary text |
| `body` | `#3d3d3a` | Running text |
| `muted` | `#6c6a64` | Sub-headings |
| `hairline` | `#e6dfd8` | Borders (elevation step) |

## Typography

| Role | Font | Weight | Notes |
|------|------|--------|-------|
| Display (h1-h3) | Cormorant Garamond (serif) | 500 | Negative tracking, editorial |
| Body | Inter (sans) | 400-500 | Humanist proportions |
| Code | JetBrains Mono | 400 | All code blocks |

## Per-snip-type accents

Used on TypeBadge, card accent rails, filter chips. Tuned to sit on cream.

| Type | Color | Soft | Ink |
|------|-------|------|-----|
| Text | `#4263eb` (blue) | `#e9ecfb` | `#2b3fa8` |
| Code | `#7c5cd6` (purple) | `#efe9f8` | `#52399a` |
| Link | `#2f9e6b` (green) | `#e6f3ec` | `#1f6e49` |
| Color | `#e8854a` (orange) | `#fbeadd` | `#a4571f` |
| Image | `#d64a8f` (pink) | `#fae6ef` | `#a02f68` |

## Elevation

Color-block first, shadows rare. Most depth comes from cream→dark contrast.

## Radius

`xs: 4px`, `sm: 6px`, `md: 8px` (buttons/inputs), `lg: 12px` (cards), `xl: 16px`, `pill: 9999px` (badges).

## Spacing

4px base unit: 4, 8, 12, 16, 24, 32, 48px. Card padding: 16–32px.

## Implementation

All tokens live in `apps/desktop/src/styles/globals.css` as Tailwind v4 `@theme`
variables. Tailwind generates utilities automatically:
- `bg-canvas`, `text-ink`, `border-hairline`, `bg-primary`…
- `text-type-text`, `bg-type-text-soft`…
- `font-display`, `font-sans`, `font-mono`
- `rounded-md`, `rounded-lg`, `rounded-pill`…
