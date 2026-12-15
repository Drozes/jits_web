# Chip

Chip is the tappable filter and segment pill: a plate-tier box with a strong hairline and a 10px DM Sans caps label; the selected chip steps up one surface tier (`plate-bright`) with an `ink` label, and never uses red.

**Status: Shipped.** The selected chip takes the one selected-state treatment, `selectionSurface(active)` from `components/ui/elo-system/selection.tsx`: a `plate-bright` fill, the `hairline-strong` border and an `ink` label. No red: `__tests__/components/ui/color-semantics-guard.test.ts` fails if a red selected state returns. On this compact control the label's step from `ink-2` to `ink` stands in for the check glyph that radios, checkboxes and list options carry (`SelectCheck`).

## Props, variants, states

| Prop | Values | Notes |
|---|---|---|
| `active` | boolean | `accessibilityState.selected`. |
| `maxFontSizeMultiplier` | number | Dynamic Type cap for the label, for a chip in a fixed-height bar (the legal document switcher passes its header cap). |
| `children` | text | Uppercase. |
| `PressableProps` | | `accessibilityRole="button"`; `hitSlop` 10 top and bottom, 4 left and right. |

| State | Fill | Border | Label |
|---|---|---|---|
| inactive | `plate` | `hairline-strong` | `ink-2` |
| selected | `plate-bright` | `hairline-strong` | `ink` |
| pressed | unchanged | unchanged | 0.7 opacity (`active:opacity-70`) |

Padding 10.5px x 7px (`px-3 py-2`). Rows of chips sit 8px apart (`GenderFilterRow`, the Fighters/Gyms switch on Rankings). Chip plus a chip row is the kit's segmented control; the shadcn `Tabs` was deleted.

## Tokens used

`plate`, `plate-bright` (selected fill), `hairline-strong`, `ink`, `ink-2`, `radius-tag` 2px, `opacity-pressed` 0.7. No `signal-red`. Type `heading` 700 10px, tracking 1.12px.

## Motion

None: a raw `Pressable` with an opacity dip, no press scale.

## Source

`apps/mobile/components/ui/elo-system/chip.tsx`, with `selection.tsx`. 9 JSX uses in 8 files: Rankings (`app/(app)/(tabs)/leaderboard/index.tsx`, the Fighters/Gyms switch), `components/leaderboard/gender-filter-row.tsx`, Home Recent activity (All / Me, `components/dashboard/recent-activity-section.tsx`), Profile stats, the submission breakdown, the legal document switcher (`app/legal/[doc].tsx`), app feedback and highlight feedback.

**The Film tab's filter chips (fixed on development, ships with the next OTA).** The Film (Matches) tab draws its own filter chip, a local `Chip` in `components/film-room/filter-chips.tsx` (the row `All / Wins / Losses / Draws` plus the opponent picker chip, 8px apart), not the kit Chip. It keeps its own size: 36pt tall with 14px side padding and a 4pt hit slop, JetBrains Mono 700 11px caps (tracking 1.68px), because the kit Chip is a 10px DM Sans chip with no fixed height. Its colors now follow the kit Chip's selected treatment (`filterChipColors(palette, on)`): selected `plate-bright` fill, `hairline-strong` edge, `ink` label; unselected `plate` fill, `hairline-strong` edge, `ink-2` label. Before fix/design-conformance-drift its selected state was inverted (border and fill `ink`, label `void`; unselected a `hairline-strong` border on the translucent `secondaryBg`, label `ink`), and the installed app shows that until the OTA lands. New filter rows use the kit Chip.

## Web twin and parity

`apps/web/components/ui/elo-system/chip.tsx`; it still carries the old red active treatment (the change shipped in the mobile app only) and follows in a web parity pass.

## Do and don't

- Do use chips for filters and two-to-four-way switches.
- Do show selection with the surface tier and the `ink` label.
- Don't use red for selection (border, fill or dot).
- Don't use a chip for a primary action.
- Don't copy the Film tab's old inverted (ink-filled) filter chip (fixed on development, ships with the next OTA).
