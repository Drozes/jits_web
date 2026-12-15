# Banner

Banner is the notice family: one-line or short messages that sit above a screen's content and say something about the athlete's state, never about a single tap. It covers the app-wide offline bar, the milestone banner, Home's timekeeper banners, and Home's action cards (the practice offer, Resume match, the timekeeping card and the invite card).

## What it is

Seven shipped pieces. None of them shares a component today: each lives beside the screen it serves, so this card fixes the shared rules.

| Piece | Where | Shape |
|---|---|---|
| OfflineBanner | Root layout, over every route (and a second copy inside the incoming challenge prompt `Modal`) | full-width `panel` bar under the status bar, `hairline-strong` bottom edge, centred icon and mono caps line |
| MilestoneBanner | Above the celebrated Highlights carousel (Home, Film tab) or Matches card | one-line plate with a 3pt left rule, icon and copy |
| Timekeeper banners | Home, top of the feed (timekeeper mode only) | `BannerShell`: plate with an optional 2pt amber top rule; standby, reopen request and released notices |
| PracticeOfferCard | Home, a brand-new athlete | `Plate` default with a title, MetaTag, body, primary and ghost buttons |
| ResumeMatchCard | Home, top of the feed, while a match the app lost is open | `Plate` accent with a title, MetaTag, body and a primary button |
| TimekeepingResumeCard | Home, under Resume match, while this athlete is timekeeping a match (seated, live, waiting on their result, or recorded and still editable) | `Plate` default with an amber Timer and `TIMEKEEPER` role tag, the matchup as title, one line and a Button: `primary` while on duty with no athlete Resume card, `secondary` otherwise |
| InviteHomeCard | Home, only when there is no practice offer, no resume card and no timekeeping card, and invites are on | plain card: one sentence and a secondary button |

## When to use it

- Use OfflineBanner for connectivity only. Background reads that fail stay quiet; the bar is what tells the athlete the network is gone.
- Use MilestoneBanner only for a real milestone claim (first match, first win, first highlight), once per milestone, never on mount or refetch.
- Use a timekeeper banner for a timekeeper state the athlete has to know about outside the match (standby, a pending request whose sheet is closed, a seat that was released or ended).
- Use a Home action card when Home has a single next step for this athlete. A card is never a modal and never auto-navigates.
- For a one-off result of a tap ("Saved locally", "Could not share"), use Toast, not a banner.

### Rules

1. **Home has one Signal Red CTA at a time.** Resume, the on-duty timekeeping card (only when there is no athlete Resume card) or the practice offer holds it, never two (the practice offer is not offered while a match is open or while this athlete is timekeeping one, and the timekeeping card drops to `secondary` beside Resume or once the match is recorded). Timekeeper banner actions and the invite card are always `secondary`. A highlight row, a milestone banner or an empty state never adds a red CTA to Home.
2. **Offline is a state, not a loss.** The bar is `panel` with `ink` text, never Signal Red, never `negative`.
3. **Amber marks waiting, nothing else.** A timekeeper banner uses `attention` for its top rule and the Timer icon only, and the timekeeping card for its Timer icon and role tag only, never as a fill or for body text.
4. **Green means a win.** The milestone rule is `gain-green` only for the first win; every other milestone uses an `ink` rule.

## Anatomy

| Part | Spec | Tokens |
|---|---|---|
| Offline bar | absolute at the top, under the status bar inset, z 1000; row centred, 7pt gap, 14pt sides, 7pt top and bottom; 1px bottom edge | `panel`, `hairline-strong` |
| Offline icon | WifiOff 14 | `ink` |
| Offline line | JetBrains Mono 400 `caption` 11/14, uppercase, `tracking-caps-l`, tabular; centred, wraps to a second line at 390 | `ink` |
| Milestone plate | row, 10pt gap, min 44 tall, 12pt top and bottom, 14pt sides; 1px edge, `radius-plate` 4px, 3pt left rule | `plate`, `hairline-strong`; rule `gain-green` (first win) or `ink` |
| Milestone icon | Trophy 16 (first win), Sparkles 16 (others) | `ink` |
| Milestone line | DM Sans 700 `body` 13/17, one line, tail truncation | `ink` |
| BannerShell | column, 10.5pt gap, 14pt sides, 10.5pt top and bottom; 1px edge, `radius-plate`; amber variant swaps the top edge for a 2pt rule | `plate`, `hairline-strong`; rule `attention` |
| Timekeeper row | Timer 16, then a column (1.75pt gap) of kicker and body, then a `secondary` Button 36 tall (hit slop 8, so 44pt to touch); 10.5pt gaps | icon `attention` |
| Kicker | JetBrains Mono 700 `micro` 10/13, uppercase, `tracking-caps`, tabular | `ink-3` |
| Body | Inter `body` 13/17 | `ink` |
| Notice title | DM Sans 700 `body` 13/17 | `ink` |
| Notice body | Inter `small` 12/16, 3.5pt under the title | `ink-2` |
| Notice action | full-width `secondary` Button, 44 tall, `Go live` | `plate`, `hairline-strong`, `ink` |
| Home card plate | `Plate` (`plate` fill, 1px `hairline`, `radius-plate`, padding 14); Resume uses the `accent` variant (3pt `signal-red` left rail) | |
| Home card header | title DM Sans 700 `title` 18/22, one line, then a MetaTag; 7pt under | `ink`; MetaTag `hairline`, `ink-2` |
| Home card body | Inter `body` 13/17, 10.5pt under (Resume: two lines max) | `ink-2` |
| Home card actions | primary Button 44 tall; Not now is a `ghost` Button 44 tall, 7pt under | `signal-red`, `on-signal`; ghost `ink` |
| Timekeeping card header | row, 7pt gap, 7pt under: Timer 16, then the role tag (1px border, `radius-tag` 2px, 7pt sides, 3.5pt top and bottom; Label JetBrains Mono 400 `micro` 10/13, uppercase, `tracking-caps-l`) | icon and tag `attention` |
| Timekeeping card text | title DM Sans 700 `title` 18/22, one line; line Inter `body` 13/17, two lines max, 3.5pt under the title and 10.5pt above the Button | `ink`; line `ink-2` |
| Timekeeping card action | full-width Button 44 tall: `primary` on duty with no Resume card, `secondary` otherwise | `signal-red`, `on-signal`; or `plate`, `hairline-strong`, `ink` |
| Invite card | column, 10.5pt gap, padding 14; 1px edge, `radius-button` 3px; sentence Inter `callout` 14 with line height 21; `secondary` Button at the default 56 | `plate`, `hairline-faint`, `ink` |

## States

| Piece | States |
|---|---|
| OfflineBanner | hidden (online: content unmounted, empty bar parked 100pt above the screen); shown (offline) |
| MilestoneBanner | `first_win` (Trophy, green rule); `first_match`, `first_highlight` (Sparkles, ink rule); leaving (fading out) |
| Timekeeper standby | shown while this athlete is the standby timekeeper; Not now busy (spinner, inert, settles within the send ceiling) |
| Timekeeper reopen request | shown while a request to this athlete is pending, unexpired and its sheet is closed; the kicker counts down `M:SS` from the server clock |
| Timekeeper notice | seat ended (amber rule; reason sentence and the tail) or swapped or standby released (plain shell); with `Go live` when the athlete is not live, without it when they are; Go live busy |
| PracticeOfferCard | shown once to a new athlete with no open match; Not now hides it at once and marks it skipped (replayable from Settings) |
| ResumeMatchCard | `Match in progress` / `In progress` (status `in_progress`); `Match waiting to start` / `Waiting` (otherwise); body with or without the opponent |
| TimekeepingResumeCard | seated or live (`pending`, `in_progress`): "You run the clock and record the result."; ended and waiting on the result; recorded and editable (`completed`, before the edit window closes on the server clock); hidden once the edit window closes. CTA `primary` while on duty (`pending` or `in_progress`) and no athlete Resume card shows, `secondary` otherwise |
| InviteHomeCard | shown only with invites on and no practice offer, resume card or timekeeping card; hidden otherwise |

## Copy

Literal strings from code:
- Offline: "You're offline. Some features may not work."
- Milestones: "First win. That one counts." / "First match in the books" / "Your first highlight is ready"
- Standby: kicker "STANDBY", body "{timekeeper} is timing. You're next if {timekeeper} can't.", action "Not now"
- Reopen request: kicker "TIMEKEEPER REQUEST · {M:SS}", body "{athleteA} asked you to timekeep", action "Open"
- Seat ended: "You're no longer timekeeping this match." then a reason ("You were away from ELO RATED for more than 30 s before the start, so we asked the next person.", "Camera access is off for ELO RATED, so we asked the next person.", "Your camera wasn't ready in time, so we asked the next person.", "Recording wasn't allowed, so we asked the next person.") and "Nothing counts against you." (not live) or "Nothing counts against you, and you're still live." (live); action "Go live"
- Swapped: "Not needed this time" / "The athletes went with someone else. Thanks for being up for it." plus "You're still live, so you can be asked for the next match." when live
- Standby released: "Not needed this time." / "{timekeeper} is timing this one. Thanks for being up for it." (or "Someone else is timing this one. Thanks for being up for it.") plus "You're still live, so you can be asked for the next match." when live
- Practice: "Try a practice match", MetaTag "Practice", "Walk through a real Arena match against a practice bot. No rating, nobody else sees it, about a minute.", "Start practice", "Not now"
- Resume: "Match in progress" / "Match waiting to start", MetaTag "In progress" / "Waiting", "vs {opponent}. Pick up where you left off.", "Resume match →"
- Timekeeping: role tag "TIMEKEEPER", title "{athleteA} vs {athleteB}", line "You run the clock and record the result." (on duty) / "The result is waiting on you." (ended) with "Back to the match"; or "Result recorded. You can fix it until {4:35 PM}." with "Review result"
- Invite: "Got a training partner who isn't on ELO RATED yet? Invite them.", "Invite a training partner"

Names are short names (`D. Okafor`). Button labels draw uppercase. Voice: plain, no blame, no exclamation marks.

## Motion

- **Offline banner** (Moment): slides down on the UI thread over `duration.fast` (240ms) with the brand ease-out when the device goes offline; the content drops at once when back online. Reduce Motion: appears in place, no slide.
- **Milestone banner** (Moment): shows at once with the claim and fades out over `duration.fast` after 4 s (`MILESTONE_BANNER_MS`) or on tap. Reduce Motion: appears and leaves in place. The `milestone` haptic belongs to the Milestone burst, not the banner.
- **Press scale** (Reactive) on every Button in these cards.
- Timekeeper banners and the Home action cards have no motion of their own; the countdown kicker is a text update, not an animation.

## Accessibility

- OfflineBanner has `pointerEvents="none"`: it never intercepts touches, and once online its content unmounts so a screen reader never reads a stale line.
- MilestoneBanner is a `status` with a polite live region (Android) and an `announceForAccessibility` call on mount (iOS), read once. It is one press target (min 44) labelled with its line, hint "Dismisses".
- Timekeeper actions carry fuller names than their labels: Not now is "Leave the standby", Open is "Open the timekeeper request", and Go live is "Go live from Home" (kept apart from the Arena toggle's "Go live"). The request kicker is labelled "Timekeeper request", so VoiceOver does not re-read the ticking time.
- Resume's button is named "Resume your match". Every action is 44pt to touch (the 36pt timekeeper buttons through their hit slop).
- Colour never carries the meaning: the copy says what happened (offline, first win, standby, released).

## Do and don't

- Do keep Home to one Signal Red CTA: Resume, the on-duty timekeeping card (only when there is no athlete Resume card) or the practice offer holds it, and every other banner action is secondary or ghost.
- Do keep the milestone banner to one line; the copy is short by design.
- Do put the reason first in a timekeeper notice and the reassurance last ("Nothing counts against you.").
- Don't draw the offline bar red, or add a dismiss to it.
- Don't fill a timekeeper banner with amber, or color its body text amber.
- Don't use a green rule for any milestone but the first win.
- Don't show the invite card beside a practice offer, a resume card or a timekeeping card.

## Source

- `apps/mobile/components/offline-banner.tsx` (`OfflineBanner`, `OFFLINE_BANNER_HIDDEN_Y`), mounted in `apps/mobile/app/_layout.tsx` and `components/arena/challenge-prompt-sheet.tsx`
- `apps/mobile/components/milestones/milestone-banner.tsx` (`MilestoneBanner`, `MILESTONE_BANNER_MS`), `milestone-moment.tsx`; copy `apps/mobile/lib/milestones/milestone-store.ts` (`MILESTONE_COPY`)
- `apps/mobile/components/dashboard/timekeeper-banners.tsx` (`TimekeeperBanners`, `BannerShell`, `StandbyBanner`, `ReopenRequestBanner`, `NoticeCard`); copy `apps/mobile/lib/match-flow/timekeeper-copy-tks.ts`, `timekeeper-copy.ts`, `timekeeper-notices.ts` (`noticeCopy`)
- `apps/mobile/components/dashboard/practice-offer-card.tsx`; copy `apps/mobile/lib/practice/constants.ts` (`PRACTICE_OFFER_TITLE`, `PRACTICE_OFFER_BODY`)
- `apps/mobile/components/dashboard/resume-match-card.tsx`, `home-resume-cards.tsx`
- `apps/mobile/components/dashboard/timekeeping-resume-card.tsx` (`TimekeepingResumeCard`, `timekeepingCardCopy`); copy `apps/mobile/lib/match-flow/timekeeper-copy.ts` (`TK-H1` to `TK-H9`); on-duty test `isTimekeepingActive` in `apps/mobile/lib/match-flow/timekeeping-match-store.ts`
- `apps/mobile/components/invite/invite-home-card.tsx`
- Home order and the one-red rule: `apps/mobile/app/(app)/(tabs)/(home)/index.tsx`
