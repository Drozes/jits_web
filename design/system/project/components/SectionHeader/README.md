# SectionHeader

SectionHeader is the family of small uppercase titles that open a section of a screen: a MetaTag title with an optional "View all" link, the Arena's mono section labels with a count, the Film tab's month header with a hairline rule, and the bell panel's group labels.

## What it is

No single component: five local patterns that share one rule (a section title is 10px caps, never a heading-size title) and differ in font, tone and trailing data.

| Pattern | Where | Title | Trailing |
|---|---|---|---|
| MetaTag title + View all | Home Recent Activity, Profile and athlete sections | MetaTag (boxed) | "View all" link (Me scope with matches only) |
| MatSectionLabel | Arena mat board ("On the mat", "Closest match") | DM Sans 700 caps `ink-3` | Mono 700 data `ink-2` (count, `You {rating}`) |
| Arena SectionLabel | Practice roster ("Online now") | Mono 700 caps `ink-2` | Mono 700 count `ink` |
| MonthHeader | Film tab library | Mono 700 caps `ink-2` | 1px `hairline` rule, then `N MATCHES` |
| Bell group label | Notification panel ("Today", "Yesterday", "Earlier", "Missed") | Mono 700 caps `ink-3` | none |

SearchSelect's section headers ("In your city · ...", "Nearby") follow the bell pattern with `tracking-caps-xl`; see SearchSelect.

## When to use it

- Use the MetaTag title for a content section on Home, Profile and pushed screens.
- Use the MatSectionLabel pattern for a live list where the trailing figure is data the athlete reads at a glance.
- Use MonthHeader for date groups in a long chronological list.
- Don't use a section header above a single plate that already has its own title.

## Anatomy

| Part | Spec | Tokens |
|---|---|---|
| MetaTag title | padding 3.5px 7px, 1px edge, `radius-tag` 2px; Mono 400 `micro` 10/13 caps `tracking-caps-l` | `hairline`, `ink-2` |
| Header row (MetaTag) | row, bottom aligned, space between; section gap 10.5px to content | |
| View all | Mono 700 `micro` caps `tracking-caps-l`; hit slop 14 top and bottom, 8 sides | `ink-3` |
| MatSectionLabel | row, baseline aligned, space between, 3.5px below; title DM Sans 700 `micro` caps `tracking-caps-xl` 2.52px; trailing Mono 700 `micro` caps `tracking-caps-l`; Dynamic Type capped (`MAX_SCALE`) | title `ink-3`, trailing `ink-2` |
| Arena SectionLabel | row, baseline aligned, space between; both Mono 700 `micro` caps `tracking-caps-xl` | title `ink-2`, count `ink` |
| MonthHeader | row, gap 10px, 22px above, 12px below; label Mono 700 `micro` `tracking-caps-xl`; flexible 1px rule; count Mono 500 `micro` `tracking-caps-l` | label `ink-2`, rule `hairline`, count `ink-3` |
| Bell group label | padding 14px 14px 3.5px; Mono 700 `micro` caps `tracking-caps-l` | `ink-3` on `panel` |

## States

- View all shows only when the Me scope has matches.
- MonthHeader drops its count while the oldest loaded month may continue on the next page (the count would be wrong).
- "Closest match" drops its trailing `You {rating}` when the viewer's rating is unknown.
- No pressed state except View all (opacity 0.7).

## Copy

Literal strings: "Recent Activity", "View all"; "On the mat · friends first", "On the mat · near you", "On the mat · closest first", "Closest match", `You {rating}`; "Online now"; month labels "DECEMBER 2026" (uppercase month and year, "UNDATED" when unknown), "1 MATCH" / "6 MATCHES"; bell "Today", "Yesterday", "Earlier", "Missed". Numbers in the preview are illustrative.

## Motion

None.

## Accessibility

- MonthHeader and the bell group labels carry the `header` role, so screen-reader users can jump between groups.
- The MetaTag title, MatSectionLabel and Arena SectionLabel have no `header` role today: known gap (they read as plain text in order).
- View all is a `button` with its visible text as the name. Its target is about 41pt tall (13pt line plus 14 + 14 slop), a little under 44pt: known gap.
- Counts and ratings are Mono with tabular figures so they do not jitter as they change.

## Do / Don't

- Do keep section titles at the `micro` step in caps; the screen title is the only large heading.
- Do put live data (counts, the viewer's rating) on the right in Mono.
- Don't use Signal Red or Gain Green in a section header.
- Don't make the whole header row a link; only "View all" is pressable.

## Source

- `apps/mobile/components/ui/elo-system/meta-tag.tsx`, `apps/mobile/components/ui/elo-system/label.tsx`
- `apps/mobile/components/dashboard/recent-activity-section.tsx` (MetaTag title, View all)
- `apps/mobile/components/arena/mat-board.tsx` (`MatSectionLabel`), `apps/mobile/app/(app)/(tabs)/arena/index.tsx`
- `apps/mobile/components/arena/arena-plates.tsx` (`SectionLabel`), `apps/mobile/components/practice/practice-steps.tsx`
- `apps/mobile/components/film-room/film-room-states.tsx` (`MonthHeader`), `apps/mobile/lib/film-room/format.ts`
- `apps/mobile/components/notifications/notification-panel.tsx` (group label), `packages/shared/src/utils/shared.ts` (`getDateGroup`)
