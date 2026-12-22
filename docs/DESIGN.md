# Krikbuzz Live — Design System ("Broadcast")

## Visual Direction
**Television scorecard + sports newspaper**: flat solid surfaces, hairline 1px dividers, tight alignment, tabular numerals, and zero SaaS decorative blobs or purple gradients.

## Colour Palette
- **Primary Background / Surface (Dark)**: `#0A0F1C` canvas, `#121A2B` panel surface, `#182338` elevated surface
- **Primary Background / Surface (Light)**: `#F5F7FB` canvas, `#FFFFFF` panel surface, `#EEF2F8` elevated surface
- **Accent**: `#B6F23A` (Dark) / `#3F7D0B` (Light) — live indicator, active state, primary action
- **Neutrals**: `#EEF2FF` / `#94A3B8` (Dark), `#0F172A` / `#475569` (Light)
- **Cricket Semantic**: `#FFB020` / `#A15C00` (boundaries 4/6), `#FF4D5E` / `#C81E32` (wickets)

## Typography & Scale
Self-hosted via `@fontsource/barlow-condensed` and `@fontsource/inter`:
- **Display / Score**: `Barlow Condensed` with `font-variant-numeric: tabular-nums`
- **Body / Tables**: `Inter` with `font-variant-numeric: tabular-nums`
- **Type Scale**: `12, 14, 16, 20, 28, 40, 72 px`
- **Spacing**: 4 px grid (`4, 8, 12, 16, 20, 24, 32 px`)
- **Radii**: `4 px` (`rounded`) controls, `8 px` (`rounded-lg`) panels

## Adaptive Media & Motion Rules
- `<video>` plays only when `!prefers-reduced-motion`, `!navigator.connection.saveData`, and connection is not `2g`/`slow-2g`; includes explicit Pause/Play toggle.
- Boundary (`4`/`6`) triggers a 700 ms amber sweep; Wicket triggers a 900 ms red banner with batter figures; score digits roll smoothly; leaderboard rows animate via `layout` under `<MotionConfig reducedMotion="user">`.
