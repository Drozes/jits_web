# ListRow

ListRow is the family of dense one-item rows the app lists data in: MatchCard (a match or challenge against one opponent), RankRow (a ladder position), ParticipantRow (an athlete line with a trailing status or action), ActivityFeedItem (one sentence of community activity) and NotificationRow (one bell item).

## What it is

Five components that share one grammar: a plate-tier row, a heading-font name, a mono or caption second line, and a trailing data column (delta, outcome, rating, date) in JetBrains Mono. They never carry a Signal Red fill; only the Rankings leader carries a red rule.

| Row | Where it is used |
|---|---|
| MatchCard, `type="match"` | Profile stats history, Home Recent Activity (Me) |
| MatchCard, `type="challenge"` | no callers today (kept for the challenge list) |
| RankRow | Rankings fighters and gyms tabs, the sticky "You" footer |
| ParticipantRow | Athlete profile "Recent vs {name}" history |
| ActivityFeedItem | Home Recent Activity (All) |
| NotificationRow | the bell's notification panel |

## When to use it

- Use MatchCard for one match from the viewer's side (opponent, date, delta, W/L/D).
- Use RankRow for anything ranked: athletes or gyms. Never use it unranked.
- Use ParticipantRow for a person plus one trailing status or action.
- Use ActivityFeedItem for a third-person sentence about other athletes; group the items in one plate with dividers.
- Use NotificationRow only in the bell panel.

## Anatomy

**MatchCard**: row, gap 10.5px, padding 10.5px 14px, fill `plate`, 1px `hairline-faint`, `radius-tag` 2px.
- Avatar tile 31.5px square (`h-9 w-9`), `plate-bright`, 1px `hairline-strong`, `radius-tag`; photo or initials (JetBrains Mono 700 `micro`, `tracking-caps-l`, `ink`).
- Name DM Sans 700 `callout` 14/18 `ink`, one line. Date JetBrains Mono 400 `caption` 11/14 `ink-3`, 2px below ("Today", "Yesterday", "3d ago", "2w ago", "1mo ago").
- Trailing group, gap 7px: delta JetBrains Mono 700 `subhead` 16/21 (`gain-green` up with "+", `negative` down, `attention` down after a draw, `ink-3` zero), OutcomeTag, chevron 16 `ink-2` when pressable.
- OutcomeTag: min width 36px, padding 3.5px 7px, 1px edge, `radius-tag`; Mono 700 `micro` `tracking-caps-l`. W `gain-green` edge and letter, L `negative`, D `hairline-strong` edge and `ink-3` letter.
- Challenge pill: padding 3.5px 7px, 1px `hairline-strong`, Mono 700 `micro` caps. "Incoming" and "Accepted" step up to `plate-bright` with `ink` text; "Sent" and "Pending" `ink-2`.

**RankRow**: row, gap 10.5px, 3px left rule (transparent, or `signal-red` for the leader).
- Normal: fill `plate`, padding 10.5px 14px. "You": fill `panel`, padding 14px 17.5px, 1px top `hairline-strong`.
- Rank: Mono 700 `subhead` 16/21, 36px wide, right aligned, two digits (`01`); `ink` for the leader, `ink-2` otherwise.
- Name DM Sans 700 `subhead` `ink`; subtitle Inter `caption` 11/14 `ink-3`, 2px below (gym name or "Free agent"; gyms: `{n} Athletes · Avg {avg}`).
- Value Mono 700 `headline-xl` 28/34 `ink`, over a DeltaNumber `s` 2px below. Every caller passes 0, which draws only the flat glyph (code uses U+2014 in Mono 700 `micro` `ink-3`; the preview draws it as a 6px rule).
- Rows sit 1px apart in a list padded 12px.

**ParticipantRow**: row, gap 10.5px, padding 10.5px 14px, `plate`, 1px `hairline-faint`, `radius-tag`. Name DM Sans 700 `small` 12/16 `ink`; subtitle Mono `small` 12/16 `ink-3`. Trailing: a status badge or an action. On the athlete profile the action is a signed DeltaNumber `m` (Mono 700 16px, "+14" / "-11"; `attention` for a draw's drop through its `draw` prop) plus a chevron 16 `ink-2`. Status badges (padding 2px 7px, 1px edge, Mono 700 `micro` caps): "Available" `gain-green`, "In Match" `hairline-strong` / `ink-2`, "You" `hairline-strong` / `ink-3`. The badges have no callers today.

**ActivityFeedItem**: padding 10.5px 14px, gap 3.5px. Sentence Inter `body` 13/17 `ink` with names in DM Sans 500 and the result ("submission") in Mono 500; date Mono `micro` caps `tracking-caps-l` `ink-3`. Grouped in a `plate` box, 1px `hairline`, `radius-plate` 4px, with 1px `hairline-faint` dividers.

**NotificationRow**: row, top aligned, gap 10.5px, padding 10.5px, `radius-tag`, on the panel's `panel` fill.
- Icon box 28px (`w-8`), 1px `hairline`, `plate`, `radius-tag`; lucide icon 14: `ink-2` for strong kinds (Swords match result, Zap challenge received, CheckCircle accepted), `ink-3` for neutral kinds (XCircle declined, Clapperboard highlight ready).
- Title DM Sans 700 `body` 13/17 `ink`, one line; body Inter `small` 12/16 `ink-2`, two lines; gap 3.5px.
- Right column, gap 5.25px: date Mono `micro` caps `ink-3`; unread dot 7px (`w-2`) round `ink`.

## States

| Row | States |
|---|---|
| MatchCard | rest; pressed (opacity 0.8); no photo (initials); match without delta (legacy row: no delta) |
| RankRow | rest; leader (red rule, `ink` rank); You (panel, larger padding); pressed (`plate-bright`, You row `plate`) |
| ParticipantRow | rest; pressed (`plate-bright`); with badge or action |
| ActivityFeedItem | win sentence ("defeated ... by ..."), draw sentence ("drew with"), no press state |
| NotificationRow | unread (dot plus "new" value), read; pressed (`plate`) |

Loading uses Skeleton (`SkeletonRankRow`, `SkeletonParticipantRow`, see Skeleton).

## Copy

- MatchCard dates from `formatRelativeDate`; challenge pills "Incoming", "Sent", "Accepted", "Pending".
- RankRow: `{displayName} · You`, "Free agent", `{n} Athlete` / `{n} Athletes · Avg {avg}`.
- ParticipantRow on athlete profile: `vs {name}`; section MetaTag `Recent vs {name}` or "No Matches Yet".
- ActivityFeedItem: `{winner} defeated {loser} by {result}`, `{a} drew with {b}`.
- NotificationRow: "Challenge Received" / `{name} sent you a challenge`; "Your highlight is ready" / `Your reel vs {name} is ready to watch.`

Names and numbers in the preview are illustrative.

## Motion

- "List enter stagger" on RankRow (Rankings) and on the Profile recent list, first load only.
- "Rank-up swap flare" on the athlete's own RankRow after a climb.
- "Press scale" does not apply: these rows use a fill or opacity press, not `PressableScale`.

## Accessibility

- Pressable rows are `button`s. MatchCard's label is `Open match vs {name}`; ParticipantRow on the profile is `Open match vs {name}`. RankRow buttons have no explicit label (the row's text is read in order).
- Every pressable row is at least 44pt tall at default text size (MatchCard and ParticipantRow about 54pt, RankRow about 57pt).
- OutcomeTag carries the label "win", "loss" or "draw", not the letter.
- NotificationRow: `accessibilityValue` "new" on unread rows (the dot itself is visual only).
- The flat delta glyph is read as text by screen readers; acceptable while every value is 0.

## Do / Don't

- Do keep every number in JetBrains Mono with tabular figures.
- Do colour a delta by its sign (`gain-green` up, `negative` down, `ink-3` zero), except after a draw: a draw's negative delta is amber (`attention`), never loss red, because a draw is not a loss (owner decision 2026-12-15). A draw's gain stays `gain-green`, and its D tag stays neutral. In code: on development, ships with the next OTA (fix/design-conformance-drift).
- Do keep the leader rule as the only red on Rankings.
- Don't color a challenge state red: Incoming is `plate-bright` plus `ink`.
- Don't add a second line of metadata to MatchCard; there is no "Ranked" suffix (every match is ranked).
- Don't use a red unread dot; it is `ink`.

## Source

- `apps/mobile/components/match-card.tsx` (MatchCard, ChallengePill)
- `apps/mobile/components/ui/elo-system/outcome-tag.tsx`, `apps/mobile/components/ui/elo-system/delta-number.tsx`
- `apps/mobile/components/ui/elo-system/rank-row.tsx`, `apps/mobile/components/leaderboard/fighters-list.tsx`, `apps/mobile/components/leaderboard/gym-row.tsx`
- `apps/mobile/components/ui/elo-system/participant-row.tsx`, `apps/mobile/components/profile/history-row-action.tsx`, `apps/mobile/app/(app)/athlete/[id].tsx`
- `apps/mobile/components/dashboard/activity-feed-item.tsx`, `apps/mobile/components/dashboard/recent-activity-section.tsx`
- `apps/mobile/components/notifications/notification-item.tsx`, `apps/mobile/lib/notifications/notification-items.ts`, `apps/mobile/lib/highlight/discovery.ts`
