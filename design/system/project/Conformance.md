# Conformance

How far the shipped mobile app is from this system, and what is left. **Status: the audit of 2026-10-02 (63 findings) has been closed by work packages WP1 to WP7, shipped in OTA `c54b2861` ("Design system conformance") and later releases. Four follow-up beads remain open: jits-3eeg.9, .10, .11 and .12 (see Work packages).**

Source: a read-only audit of `apps/mobile` at jits_web 69e2e7f (481 non-test files) against the brand, motion, typography and accessibility rules. **63 distinct findings: 8 high, 25 medium, 30 low.** Every finding is tracked in beads under the kit epic jits-3eeg (`jits-3eeg.*`). Each work package changed pixels on the "Current app" boards of the ELO RATED Native Screens canvas, so each was followed by a `/canvas-sync` pass after release.

## What conforms, and what keeps it that way

- The haptics vocabulary is clean: the only direct `expo-haptics` calls are the sanctioned ones (the offline-queue Light impact and the launch splash lock beats).
- No `LayoutAnimation`; every Reanimated animation maps to a registry row and reads `useReduceMotion`; ambient loops pause in the background.
- No drop shadows or elevation in product UI (the toast zeroes them; the splash halo is the one sanctioned exception).
- `setInterval` is used for data polling and countdown text only, never for animation.

Guard tests hold the closed work in place; each fails the suite when a rule is broken again:

| Guard | What it stops |
|---|---|
| `__tests__/components/legacy-shadcn-guard.test.ts` | Any legacy shadcn color class (`text-primary`, `bg-card`, `border-border` and friends) coming back |
| `__tests__/components/ui/color-semantics-guard.test.ts` | A new red or green line that is not on the reviewed allowlist |
| `__tests__/components/ui/one-button-guard.test.ts` | A 0.6 dim outside the three reviewed ones (the one disabled style is `opacity-disabled`) |
| `__tests__/components/ui/modal-chrome-guard.test.ts` | A gorhom sheet without the shared chrome (`useSheetChrome()`), an RN `Modal` with a literal animation instead of `useModalAnimation()`, or a backdrop with its own black |
| `__tests__/components/ui/typography-guard.test.ts` | Any size, tracking or untabular mono count rising above the baseline |
| `__tests__/lib/motion/motion-rule-guard.test.ts` | The WP6 Motion Rule fixes coming back (JS-thread width animation, `setState` animation loops, an ungated loop) |
| `__tests__/lib/tokens-mirror-drift.test.ts` | This kit's `tokens.json` or the web `tokens.css` disagreeing with `lib/tokens.ts` |

## Findings by category (the baseline)

The counts as the audit found them on 2026-10-02, kept as the baseline the work packages closed.

| Category | High | Medium | Low |
|---|---|---|---|
| Hardcoded colors and literals | 0 | 1 | 9 |
| Color semantics (red, green, amber, heat) | 2 | 6 | 3 |
| Typography | 2 | 5 | 5 |
| Radius, shadow, spacing | 1 | 1 | 3 |
| Motion Rule | 0 | 5 | 4 |
| Press feedback and disabled states | 2 | 3 | 1 |
| Accessibility | 1 | 1 | 3 |
| Legacy shadcn, dead code, stale docs | 0 | 3 | 2 |
| **Total** | **8** | **25** | **30** |

The fifteen top fixes the audit named (the 15px gorhom sheet radius, Signal Red on data, Gain Green as generic success, the CTA family without press scale, system-font dialog and sheet titles, the legacy `Button`, the error boundary's unlabeled buttons, JS-thread width animation in the live match, the red offline banner, missing `tabular-nums`, unregistered modal transitions, decorative red, the splash `setState` odometer and endless glow, amber with no token, and inputs with no accessible name) are all closed.

## Work packages

| Bead | Package | Covers | What changed | Status |
|---|---|---|---|---|
| jits-3eeg.1 | The kit itself | | This design system, its tokens and component cards | Closed |
| jits-3eeg.2 | WP1 Sheet and modal chrome | SH-1 to SH-5, MO-5, A1-1 backdrops | One shared sheet background and handle with `radius-sheet` top corners; brand type in sheet and dialog titles; one `on-media-scrim` backdrop; a "Sheet / modal present" registry row and a Reduce-Motion-aware modal animation helper | Closed |
| jits-3eeg.3 | WP2 Color semantics sweep | CO-1, CO-2, CO-6, CO-7, ST-1 to ST-3, ST-6, MF-5, MF-8, PR-1, PR-2, PR-6, RK-1, SC-6, FR-1, FR-2 | Red only on CTAs and negatives, green only on gains, wins and live; neutral spinners; one selected state (`plate-bright` + `hairline-strong` + check); neutral Switch track; a grep guard test | Closed |
| jits-3eeg.4 | WP3 One Button, one press feedback | BT-1 to BT-7, SC-3 | A unified `Button` on `PressableScale` (primary, secondary, ghost, destructive, glass), one disabled style (`opacity-disabled`); auth, practice and viewer buttons migrated; `StatePressable` on 25 rows and toggles without feedback | Closed |
| jits-3eeg.5 | WP4 Retire the legacy shadcn layer | LG-1 to LG-3, SC-1, SC-2, ST-8, TY-5, MF-9 | Deleted unused primitives; restyled Badge, the offline banner, the update banner and modal; removed the legacy token keys, `brandOrange` included (Arena heat reads `heatOrange` since WP7) | Closed |
| jits-3eeg.6 | WP5 Type scale and numeric typography | TY-1 to TY-4, TY-6, PR-3, PR-4, MF-3, MF-6, MF-7, FR-7, ST-4, ST-5, AR-1, AR-6, A1-3 | Named size and tracking steps (the Typography styles), a scale-driven mono label, `tabular-nums` on every number, tracking on every caps label, the 10px floor | Closed |
| jits-3eeg.7 | WP6 Motion Rule hygiene | MF-2, SP-1 to SP-4, MO-4, MO-6, MF-11, FR-3, FR-4 | Hold-to-end and time-up on Reanimated `scaleX`; the splash odometer via `RollingNumber`; the splash glow plays once; `useReduceMotion()` everywhere; literal durations named; shimmer restored in Film Room and the highlight viewer | Closed |
| jits-3eeg.8 | WP7 Tokens, on-media, labels, doc truth | CO-3, CO-4, CO-5, AR-4, SP-5, SC-4, SC-5, FR-6, MF-10, A1-2, A1-4, D-1 to D-7 | An amber `attention` token in `tokens.ts`; the heat sub-palette; one on-media source behind `ON_MEDIA` and `BROADCAST`; labels on 7 inputs and switches; the docs brought in line with this kit | Closed |
| jits-3eeg.9 | On-media text on tag fills (P3) | A1-4 follow-up | Move the text-on-tag sites (`hud-tag`, `match-hero`, `verdict-hero`, `player-controls`, `angle-switcher`, `countdown`; the old `poster-card` has been deleted) onto `on-media-badge`, then redraw the live HUD, Film Room and countdown boards | Open |
| jits-3eeg.10 | Fold the match-flow Mono into the kit Mono (P4) | | The match flow's `fight-ui` `Mono` becomes the kit `Mono` (`components/ui/elo-system/mono.tsx`), so the typography guard's Mono-held-at-zero covers the match flow | Open |
| jits-3eeg.11 | Header status chip tracking (P4) | | Caps tracking on the header status chip's copy, once its width estimate (`estimateChipWidth`, `lib/arena/header-chip-model.ts`) models tracked mono advances | Open |
| jits-3eeg.12 | On-device checks for OTA `c54b2861` (P1) | | The conformance OTA checked on real phones (splash in light theme, hold-to-end and time-up drain, offline banner, sheets and modals under Reduce Motion, every Button variant, Dynamic Type on dense screens) | Open |

Order, as it ran: WP3 landed before WP4, because WP4 deleted what WP3 replaced. The decisions in the README (amber scope, the selected state, circular elements) were settled before WP2 and WP5 finalized; Bebas numerals and avatar shape are still open there.

## Known code drift (do not copy)

The shipped code still has a few spots that break this system. They are recorded here so nobody draws from them; draw the kit's version instead.

- **Round play buttons and check badges** still ship in a few places (listed in Decisions, item 15). The kit draws them square at `radius-plate` or `radius-tag`.

### Fixed on development, ships with the next OTA (fix/design-conformance-drift)

These were drift in the shipped app. The fixes are on development and reach users with the next OTA; until then the installed app still shows the old look.

- **The SearchSelect sheet's close control** (`components/ui/search-select.tsx`): the visible "Done" label is `ink-2` text instead of red text (`text-cta`). Its accessibility label changed from "Close" to "Done" so it matches the visible label (WCAG 2.5.3).
- **The Film tab's empty and error panel action** (`components/film-room/film-room-states.tsx`, Try again, Show all, Search older matches): `ink` text instead of a red mono text link.
- **The Film tab's filter chips** (`components/film-room/filter-chips.tsx`): the selected chip takes the kit Chip's selected treatment (`plate-bright` fill, `hairline-strong` edge, `ink` label; unselected `plate`, `hairline-strong`, `ink-2`) instead of the inverted `ink` fill with `void` text (Decisions, item 14). The row keeps its own 36pt mono chip.
- **Draw deltas in rows and on match detail** (`match-card.tsx`, `matches/match-feed-meta.tsx`, `ui/elo-system/delta-number.tsx` through `profile/history-row-action.tsx` and `admin/no-match-video-row.tsx`, `match-detail/match-verdict.tsx`): a draw's negative delta is amber (`attention`) instead of loss red (Decisions, item 18, extended 2026-12-15).

## Finding IDs

Finding IDs (SH, BT, HO, AR, RK, PR, MF, FR, ST, SC, SP, LG, CO, TY, MO, RA, A1, D) are stable and quoted in the beads and in this kit's other sections. The full per-file list lives with the kit's recon (R3).
