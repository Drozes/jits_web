# Layout

Spacing, radius, borders, sizes and safe areas, all in the px the device actually renders.

## The 14px rem rule

On native, NativeWind's rem is **14px**, not 16. `withNativeWind(config, { input })` in `apps/mobile/metro.config.js:18-20` passes no `inlineRem`, so NativeWind's default of 14 applies. Every rem-based Tailwind class renders at 87.5% of its web size:

- One spacing step is 0.25rem = **3.5px**: `p-4` = 14px, `gap-2` = 7px, `h-11` = 38.5px, `h-8` = 28px.
- `text-xs` = 10.5px, `text-sm` = 12.25px, `text-base` = 14px.
- Arbitrary values (`text-[12px]`, `h-[44px]`, `border-l-[3px]`) and inline style numbers stay literal.

Write sizes for the kit, for boards and for previews in these device px. The web app (rem 16) renders the same class 14% larger: web `Plate` padding is 16px where mobile `Plate` is 14px.

## Spacing

The mobile scale is Tailwind's default (no `spacing` extension in `tailwind.config.js`). Tokens are named by NativeWind step, for the steps the app uses:

| Token | Step | px | Padding / margin / gap uses |
|---|---|---|---|
| `space-0.5` | 0.5 | 1.75 | 11 |
| `space-1` | 1 | 3.5 | 70 |
| `space-1.5` | 1.5 | 5.25 | 13 |
| `space-2` | 2 | 7 | 169 |
| `space-2.5` | 2.5 | 8.75 | 4 |
| `space-3` | 3 | 10.5 | 203 (the most used) |
| `space-4` | 4 | 14 | 146 |
| `space-5` | 5 | 17.5 | 34 |
| `space-6` | 6 | 21 | 20 |
| `space-8` | 8 | 28 | 11 |
| `space-10` | 10 | 35 | 1 |
| `space-11` | 11 | 38.5 | 2 |
| `space-12` | 12 | 42 | 3 |
| `space-16` | 16 | 56 | 10 |
| `gutter` | (literal) | 16 | screen side gutter |

In CSS the dotted names are escaped: `var(--space-0\.5)`, `var(--space-1\.5)`, `var(--space-2\.5)`.

- Pad a `Plate` with `space-4` (14px).
- Keep screen content `gutter` (16px) from the screen edges: `PageContainer` (`page-container.tsx:32`) and the header bars (`app-header.tsx:72-73`) use a literal 16, widened by the safe-area inset in landscape.
- Leave room for the tab bar: `PageContainer` pads the bottom 96px plus the inset (16px plus inset on screens with no tab bar).
- Prefer steps over literals. The October audit counted 106 off-grid inline paddings in the match flow (R3 MF-6); new code uses the steps.

## Radius

| Token | Value | Tailwind (mobile) | Use |
|---|---|---|---|
| `radius-tag` | 2px | `rounded-xs` (72 uses) | Tags, chips, MetaTag, Avatar32, OutlineAction, StripShell, CountPill |
| `radius-button` | 3px | `rounded-sm` (25) | Buttons (`Button` and its wrappers, glass buttons; `BUTTON_RADIUS` in `button.tsx`) |
| `radius-plate` | 4px | `rounded-md` (56) | THE default: plates, cards, rating tiles, toasts, popovers |
| `radius-sheet` | 8px | `rounded-lg` (7) | Sheets and modals only, the ceiling |
| `radius-round` | 9999px | `rounded-full` (15) | Live dots, status dots, seek markers and the notification unread dot only (D-6: play buttons and check badges are not dots; the ones still round are listed in Decisions, item 15) |

Sources: `tailwind.config.js` `theme.extend.borderRadius`, `FIGHT_RADIUS` (`fight-tokens.ts:9`), `BROADCAST_RADIUS` (`broadcast-tokens.ts`), `PROMPT_RADIUS = 8` (`challenge-prompt-sheet.tsx:97`).

- Corners are sharp. Nothing exceeds `radius-sheet`.
- A bottom sheet takes `radius-sheet` on its top corners only, with a square bottom. Every gorhom sheet takes `useSheetChrome()` (`components/ui/sheet.tsx`, `SHEET_RADIUS` 8), which also zeroes gorhom's default 15px radius (WP1).
- Web Tailwind `rounded-sm` is 2px, not 3px; the token is 3px.
- `Avatar32` is a 2px-radius square in code, while the old DESIGN.md says avatars are circular. See Decisions in the README (item 6).

## Borders

| Token | Value | Use |
|---|---|---|
| `stroke-hairline` | 1px | Every border and divider (321 `border` class uses, 50 inline `borderWidth: 1`) |
| `stroke-edge` | 2px | State edges: the active tab top edge in `signal-red`, the challenge afterglow edge, the time-up drain bar |
| `stroke-rail` | 3px | Rails: the Plate accent / live / win / loss left rail, the StripShell rail, the EloTile bottom bar |

"Hairline" means a 1px line in a hairline color (`hairline`, `hairline-faint`, `hairline-strong`), not `StyleSheet.hairlineWidth` (never used). The old "no 2px borders" rule is contradicted by the code; the 2px and 3px widths above are the sanctioned exceptions.

## Shadows

None. There is no shadow token family and there will not be one. Hierarchy comes from surface steps (`void`, `panel`, `plate`, `plate-bright`) and hairlines. The toast zeroes its shadow explicitly (`components/ui/toast.tsx:188`). The single shadow in the app is the launch splash's text halo (`splash-statement.tsx:284-286`), sanctioned for that moment only. No gradients either, except camera scrims and the steel sheen (`components/ui/steel-sheen.tsx`, the Ambient highlight that crosses the one waiting-on-you button; see Motion).

## Sizes

| Token | Value | Use |
|---|---|---|
| `size-header` | 56px | Header bar height, plus the top inset (`app-header.tsx:70`) |
| `size-button` | 56px | `Button` default height (`BUTTON_HEIGHT`, `components/ui/elo-system/button.tsx:45`; FightButton is now a thin wrapper of `Button`) |
| `size-hit` | 44px | Minimum touch target; OutlineAction reaches it with an 8px vertical `hitSlop` |
| `size-action` | 28px | OutlineAction (`h-8`), Avatar32 (`w-8 h-8`; 28px on device despite the name) |
| `size-tab-icon` | 18px | Tab bar icons (`elo-tab-bar.tsx:261`) |
| `size-live-dot` | 7px | LiveDot default (`live-pill.tsx:65`) |
| `safe-top` | 47px | Top safe area for 390px frames (`design/native-screens/BUILD-SPEC.md:123`) |
| `safe-bottom` | 34px | Bottom safe area (`BUILD-SPEC.md:124`) |

Other fixed sizes live with their components: the live broadcast HUD uses `BROADCAST_SIZE` (strip 32, bar 56, slab 104, controls 64, tally 28, max width 480; `broadcast-tokens.ts`) and `BROADCAST_LANDSCAPE`.

## Opacity

| Token | Value | Use |
|---|---|---|
| `opacity-disabled` | 0.5 | The one disabled style: `DISABLED_OPACITY` in `components/ui/elo-system/button.tsx`, used by `Button`, `OutlineAction` and the Arena controls (WP3). `__tests__/components/ui/one-button-guard.test.ts` fails on any 0.6 dim (`opacity: 0.6` or an `opacity-60` class) except three reviewed ones: the challenge prompt busy dims (Adding Flare), the Mat Board locked live toggle (locked, not disabled) and the face-off Cancel match pressed / cancelling dip |
| `opacity-pressed` | 0.7 | Press dip on rows, chips and ghost links that do not scale (`active:opacity-70`, `StatePressable dim`, `Button` ghost; `PRESSED_OPACITY`) |
| `opacity-reduced-press` | 0.85 | PressableScale's dip under Reduce Motion (`pressable-scale.tsx:45`) |
| `opacity-ember-min` | 0.35 | Countable embers never fade below this (`arena-tab-icon.tsx:148`) |

## Screen frame

- Design at 390px wide (the canvas board width), dark first.
- A tab root is: header bar (`panel`, `size-header` plus inset, `hairline` bottom rule), a scrolling `void` body with a `gutter`, and the tab bar (`panel`, five tabs: Home, Arena, Matches, Rankings, Profile).
- Pushed screens use `AppHeader` ([back | title | live dot and actions]). Every tab root uses `BrandHeader`: [wordmark | rule | your rating ... status chip and bell, 8px apart], with no drawn tab title (an accessibility-only heading names the tab).
- Immersive routes (the match flow, profile setup) hide the tab bar.

## Z order

Mobile has no z tokens. In use: splash overlays 9999, the offline banner 1000, the update banner 900. The web ladder (`tokens.css:235-241`: 1 / 10 / 100 / 1000 / 1100 / 1200 / 1300) is web only.
