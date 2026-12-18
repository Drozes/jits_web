# Legacy (retired, WP4)

The pre-redesign shadcn layer was retired from the mobile app by bead jits-3eeg.5 (WP4, closed), after WP3 landed the unified Button. It was never part of this system: its colors were not kit tokens and were not contrast-gated. `__tests__/components/legacy-shadcn-guard.test.ts` fails if a deleted primitive, a legacy color class or the legacy CSS-variable plumbing comes back.

## Legacy colors

Removed. The legacy keys are gone from `apps/mobile/lib/tokens.ts`, the legacy `cssVarColors` and `lightVars` entries from `tailwind.config.js`, and the legacy variables from `lib/theme/theme-provider.tsx` `buildVars`, so a legacy class (`bg-background`, `text-foreground`, `text-muted-foreground`, `bg-primary`, `bg-destructive`, `border-input` and friends) no longer resolves to a color. The last three keys (`background`, `primary`, `muted`), which only `components/ui/switch.tsx` read, left `ColorTokens` once WP2 moved the Switch onto ELO tokens; `__tests__/components/legacy-shadcn-guard.test.ts` fails if one comes back. What each retired key became, for reading old code and the web shadcn layer:

- `background` to `void`; `secondary` to `panel`; `card` and `popover` to `plate`; `muted` to `plate-bright`.
- `foreground`, `cardForeground`, `popoverForeground` and `secondaryForeground` to `ink`; `mutedForeground` to `ink-2` or `ink-3`.
- `primary`, `accent`, `destructive`, `ring` and `deepRed` to `signal-red` for fills and `negative` for text; `primaryForeground`, `accentForeground` and `destructiveForeground` to `on-signal` (white on red was 3.54:1).
- `success` to `gain-green`, only for gains, wins and live (`successForeground` has no replacement).
- `border` to `hairline`; `input` to `hairline-strong`.
- `gold` to `attention`; `brandOrange` to `heat-orange` (`heatOrange` / `bg-heat-orange`, the same value, added by WP7).

**Naming trap.** On mobile `text-primary` was the LEGACY brand red (`--primary`), while web's `--text-primary` is the ink. ELO ink on mobile is `text-ink`. Never write `text-primary`. The same collision exists in web Tailwind, where the shadcn layer still lives.

## Legacy components

Deleted by WP4: the `Card` family (use `Plate`), `Input` (it had no callers; text inputs use the ELO form fields), `Label`, `Separator` (a 1px `hairline` view), the round `Avatar` (it contradicted the square `Avatar32`), `Select` (use `SearchSelect`), `Tabs` (use `Chip` rows), `OnlineIndicator`, and the legacy `Button` (every caller is on the unified `Button`, `components/ui/elo-system/button.tsx`, WP3, the update banner last). Kept or restyled:

| Component | Path | Fate |
|---|---|---|
| `Badge` | `components/ui/badge.tsx` | Kept, restyled (WP4): the `MetaTag` look (`radius-tag`, 1px border, 10px mono caps) with tones `default` (`hairline-strong`, `ink`), `secondary` (`plate` fill, `ink-2`), `destructive` (`negative`), `success` (`gain-green`, kept for win badges) and `outline` (exactly `MetaTag`). One caller (admin members) |
| `Dialog` | `components/ui/dialog.tsx` | Kept: brand titles since WP1 (Compare Stats) |
| `Sheet` | `components/ui/sheet.tsx` | Kept: the one sheet shell, and home of `useSheetChrome()` / `SheetBackdrop` (WP1) |
| `Switch` | `components/ui/switch.tsx` | Kept: the one app switch (also the face-off "Record from my phone" toggle since WP4, R3 MF-9); since WP2 on ELO tokens with a neutral track (`switchColors()`: `ink` on, `ink-3` off, `void` thumb), no legacy tokens |
| `OfflineBanner` | `components/offline-banner.tsx` | Restyled (WP4): `panel` bar, `hairline-strong` bottom edge, mono caps `ink` copy, Reanimated slide on `duration.fast`, still under Reduce Motion |
| Update banner and modal | `components/updates/*` | Restyled (WP4): the banner is a `panel` card with a `hairline-strong` border, `ink` text and a `secondary` RESTART `Button`; the critical modal sits on `void` with `ink` / `ink-2` text and the primary `Button` |

The system-font weight classes (`font-semibold`, `font-medium`, `text-xs` without a brand family) lived in these atoms; React Native cannot synthesize weights from the custom fonts, so they rendered in the system font (R3 TY-5). They left with the deleted files and the restyles.

`components/ui/` also holds two newer primitives that are not legacy: `FormSheet` (`form-sheet.tsx`, the gorhom sheet around a short form such as the highlight feedback, report and block sheets) and `NativeSelect` (`native-select.tsx`, a thin wrapper of `SearchSelect` for the profile-setup gym field). See Components.

## Retired brand assets

- The old "E with ascending bars and a gold peak" mark, `apps/web/public/logo.svg` (red `#bf1212` rounded-square ground), is retired. The E·R lettermark replaced it on 2026-06-08.
- The `#bf1212` splash background is retired; the splash is `void` (`#0D0F14`, `app.json:43,98`).
- The app-icon explorations in `design/icon-options/batch1..batch10` are history, not assets.
- The old screen files (`apps/web/public/design/native-screen-inventory.html`, `wireframe.html`) are stale and are not a source.
