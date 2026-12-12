# Matches tab + Home reel carousel (mobile, phase 1)

Status: owner-approved direction (2026-10-06), build-ready spec, amended with the owner's round-2 decisions (2026-10-06, section 2.3). **Amended 2026-12-09:** the full-screen viewer is now "Flat Stories" (owner decision, section 2.4; section 8 rewritten; criteria 17.4; beads 20.5), which supersedes the vertical pager wherever earlier text describes it. Where round 2 and earlier text disagree, round 2 wins; this file has been edited throughout so it should not disagree anywhere. Author: PM agent, 2026-10-06.
Platform: `apps/mobile` only, plus five small `jr_be` RPC changes. Web is out of scope (native-first rollout rule).
Beads: mobile epic `jits-a4fw` (children `.1` to `.11`), follow-up `jits-766g`; backend `jr_be-405`, `jr_be-cl1`, `jr_be-pdf`, `jr_be-62n`, `jr_be-gpz`; future gated epics `jr_be-o7c`, `jr_be-tjx`, `jr_be-880`, `jr_be-293`, `jr_be-7t0`. Full map in section 20.

Code references below were verified against `origin/development` of both repos on 2026-10-06. The local `development` checkouts are behind (jits_web by about 220 commits, jr_be by about 100). Every implementer must branch from, and read current code at, `origin/development`, never the stale local tip.

---

## 1. Problem

The athlete's own match history is buried. Today it lives in the Film Room (`apps/mobile/app/(app)/film-room.tsx`), a pushed screen reached only from a preview block halfway down Profile (`components/profile/film-room-preview.tsx`) or from a back-button fallback on match detail. Profile itself has grown three overlapping "my matches" surfaces (Recent Matches list, the HighlightsRow, the Film Room preview) on top of identity, stats and settings, so it reads as a dumping ground rather than an identity page.

At the same time Home has no social pull. The only highlight surface there is a single "Your new highlight" card (`components/dashboard/new-highlight-card.tsx`) that appears only while one unseen reel exists and disappears as soon as it is dismissed. There is nothing that makes opening the app feel rewarding, and nothing that makes a brand new athlete want to play their first match.

Finally, low-data states are dead ends. A new athlete sees "NO FILM YET" and "No Matches Yet" panels that explain the absence instead of selling the next action, and the first match, first win and first highlight pass without any moment of celebration.

## 2. Decisions

### 2.1 Owner decisions (2026-10-06, final)

1. A fifth tab named **Matches**. Tab order: Home, Arena, Matches, Rankings, Profile. This reopens the settled four-tab decision recorded in jits_web `jits-tj5n` / `jits-icei` (a note is added there).
2. The **Matches tab is the athlete's own history only** and replaces the pushed Film Room screen. Layout, top to bottom: a horizontal reel carousel of the athlete's own highlights (9:16 tiles, a reusable component shared with Home); the Film Room filter chips (All, Wins, Losses, Draws, plus the Opponent picker); a vertical feed of full-width match cards (YouTube mobile style). Matches with no film are still listed. Keyset pagination, pull to refresh, empty state, skeletons. The Oct 4 upload strip applies here as on every tab. Portrait phone footage needs an explicit crop rule.
3. **Profile cleanup**: the Film Room preview, the HighlightsRow and the Recent Matches list leave Profile. Profile keeps identity, stats and settings.
4. **Home is the social surface.** A reel carousel at the top of Home. (Amended by round 2, R2-1: one mixed carousel titled **Highlights**, not a "Your Reels" lane.) Phase 1 fills it only with the athlete's own reels (from `get_my_highlights`), and it absorbs the `NewHighlightCard` and its unseen treatment. Friend, Local (nearby) and Elo highlights, Athletes you might follow, and a Me / Friends / Gym / World filter on the Matches tab are future, gated epics (section 18). A carousel tap opens a vertical, swipeable, shorts-style viewer; swiping between the athlete's own reels is in phase 1, full-screen (R2-2). (Amended 2026-12-09, 2.4: the viewer is now horizontal "Flat Stories".)
5. **Low-data and empty states are first-class and designed for a dopamine hit, not a dead end** (owner requirement, 2026-10-06). See section 10.

### 2.2 PM decisions taken in this spec

| # | Decision | Why |
|---|---|---|
| PM1 | Profile keeps **no** "View all matches" link. | The Matches tab is one tap away on every screen, so a link row on Profile is a second path to the same place that has to be kept in sync and pulls Profile back toward being a history page. The Profile stat tiles stay non-interactive in phase 1. If analytics later show athletes looking for history on Profile, a link row is a one-line addition. |
| PM2 | Matches tab route directory is `app/(app)/(tabs)/matches/` (`_layout.tsx` + `index.tsx`); href constant `MATCHES_TAB_HREF = "/(app)/(tabs)/matches"` replaces `FILM_ROOM_HREF` in `lib/film-room/href.ts`. | A Tabs.Screen must land with its route directory or expo-router drops it (comment in `(tabs)/_layout.tsx`). |
| PM3 | `app/(app)/film-room.tsx` becomes a one-line `<Redirect href={MATCHES_TAB_HREF} />` for two OTA releases, then is deleted (owner confirmed, Q5; tracked in `jits-766g`). | No push payload or universal link targets the Film Room today (verified in `lib/notifications/handlers.ts` and `+native-intent.tsx`), but navigation state restoration and any build running the previous bundle can still hold the path; a redirect is free insurance. |
| PM4 | Directory and file names under `components/film-room/` and `lib/film-room/` are **not** renamed. The seen-store key `film-room:seen:v1` is **not** renamed. | Renames churn imports, the canvas `board-map.json`, and a key rename would reset every athlete's NEW badges. User-facing copy changes; code names do not. |
| PM5 | Backend: the minimum is the `get_my_highlights` id tiebreak (B1). Three further small, additive changes are recommended (B2 in-flight reels, B3 elected primary flag in the library, B4 two new funnel steps). No combined `get_film_feed` / home-carousel RPC. | A combined RPC would duplicate two well-tested RPCs and their pagination for one saved round trip on Matches (library and highlights load in parallel anyway). B2 is the one change that genuinely saves Home several calls. |
| PM6 | No new native dependency. The feed uses `FlatList` (no FlashList), the celebration uses Reanimated, haptics use the already-linked `expo-haptics`. | Keeps the whole client OTA-eligible on runtime 0.5.0 (section 15). |
| PM7 | Home order: `ResumeMatchCard` (only when a lost match exists) sits above the carousel; otherwise the carousel is the first thing in the Home scroll. | A lost live match is the one urgent, money-on-the-line action and owns Home's single red CTA; it is rare. Everything else yields to the carousel. |
| PM8 | Phase 1 milestones: first match, first win, first highlight. Elo milestones are deferred. | The verdict screen already animates every Elo change, so an Elo milestone on Home would double-celebrate. The three phase 1 milestones are moments nothing celebrates today. |
| PM9 | Matches tab has no tab-bar badge in phase 1. | The Arena badge is the only tab badge and carries live state; a second badge dilutes it. Unseen reels already ring on Home. |
| PM10 | Tab icon: lucide `Film`. | Reads as "my footage", is distinct from Arena's blades and Rankings' trophy, and is already in `lucide-react-native` (no install). Design may swap it at canvas review without changing the spec. |
| PM11 | Home carousel title `Highlights` (C-HM3). | Neutral enough to hold the athlete's own reels now and friend, nearby and Elo highlights later without a rename; matches the in-app term "highlight" (`TERM_APP`). |
| PM12 | Pager is a `FlatList` with `pagingEnabled`, not `react-native-pager-view`. | `react-native-pager-view` is not in `apps/mobile/package.json` (verified on `origin/feat/matches-tab`, 2026-10-06); adding it is a native dependency and would force a TestFlight build. `FlatList` paging is native scroll on both platforms and ships OTA. **Amended 2026-12-09 (2.4):** the vertical `FlatList` pager is retired for Flat Stories, built on gesture-handler and Reanimated (already linked); the ban on `react-native-pager-view` stands. |
| PM13 | Zero-state secondary CTA when invites are on: `Challenge a friend` (C-Z7), opening the shipped challenge invite screen `/invite?from=matches`. | "Challenge" is the word the invite flow already uses ("Keep this challenge open?", "Withdraw this challenge?"), and it frames the invite as a match, which is what the zero state is selling. A new `matches` entry point (B5) keeps invite conversion from this surface measurable. |

### 2.3 Owner decisions, round 2 (2026-10-06, final)

The owner reviewed the spec and said "the rest looks solid". Everything not listed here stands.

- **R2-1 Home: one mixed carousel.** The "Your reels" lane and label are removed. Home gets one carousel titled `Highlights` (C-HM3, PM11). Phase 1 holds only the athlete's own reels (`ReelItem.source === "own"`). Later the friend, local (new: nearby athletes' highlights, gated on `jr_be-17f` plus location consent, epic `jr_be-880`) and Elo highlights join the **same** carousel as further sources, never as separate titled lanes. Non-own tiles carry a small source chip (section 5). Home's zero and low-data tiles and the first-highlight milestone on Home stay. Sections 7, 11, 17.3 and 18 are amended.
- **R2-2 Full-screen swipe viewer.** Smooth native swiping is a must. Phase 1 pager pages are full-screen, edge-to-edge 9:16 video (Shorts / TikTok style) with actions overlaid, not today's inset `ViewerScreen` layout. Q6 is resolved this way. Single-reel mode (push, bell, match detail) is full-screen too. Section 8 is rewritten. (Paging model superseded 2026-12-09 by Flat Stories, 2.4; full-screen pages stand.)
- **R2-3 Not yours.** When `ReelItem.isOwn` is false, the viewer hides Share to Instagram, Save to Photos and Improve this reel. It may show the athlete's name, and Open match only when the viewer is a participant (else it opens the athlete profile). Phase 1 has only own reels, but the rule is implemented and unit tested now against the committed contract `apps/mobile/lib/highlight/reel-types.ts` (`ReelItem`, `ReelSource`, `isOwn`, `canManageReel`). Section 8.6.
- **R2-4 Open questions resolved.** Q3: no Matches tab badge (PM9 stands). Q5: delete the Film Room redirect after two OTAs (follow-up `jits-766g`). Q6: per R2-2. Q7: a carousel with 1 to 2 ready reels appends one C-L5 ghost.
- **R2-5 Zero-state invite CTA.** On the Matches tab zero state (boards `P-MT-10` and the clips-off zero state on `P-MT-16`), the secondary "Try a practice match" link (C-Z5) is replaced by a challenge-invite CTA, `Challenge a friend` (C-Z7, PM13). When `invites_enabled` is false the practice link comes back so the zero state always has a secondary action. The red primary "Find a match in the Arena" stays. Section 10.2.

### 2.4 Owner decision, Flat Stories viewer (2026-12-09, final)

Mattie chose "Option B: Flat Stories" from the three viewer prototypes (https://claude.ai/artifact/QuHauXrqUXLHNU7M1dcdwz) to replace the vertical Reels-style viewer of R2-2, and asked to go straight to build with no further approval round. Section 8 is rewritten for it; 17.4 holds the new acceptance criteria; 20.5 the beads.

- **D-S1 Each reel is one story.** Horizontal interactive 3D cube between reels; tap right two thirds for next and left third for previous (restart on the first); press and hold pauses and fades the chrome; segmented progress bars at the top with a sliding window of about 10; auto-advance when a reel ends (no looping); swipe down to close (interactive, cancellable) with the card flying back into the tile; zoom open out of the tile (about 300 ms); on close the row has scrolled to the last reel watched; the right rail (Share as the red primary on own reels, Save, Improve; Report on others) and mute stay.
- **D-S2 End of list (answer 1).** While more reels exist the viewer keeps going, with the next reels preloaded ahead so there is never a spinner; it closes only when truly out.
- **D-S3 Seen (answer 2).** Every reel watched loses its ring, including other athletes' public reels. This reverses jr_be spec 025 O7 and needs a backend change (`jr_be-iirf`, 8.9).
- **D-S4 Sound (answer 3).** On by default; the last mute choice is remembered per device (`reels:muted:v1`, unchanged).
- **D-S5 (answer 4).** Straight to build.

PM decisions taken for this amendment (defaults; each is listed again in 21 as an assumption):

| # | Decision | Why |
|---|---|---|
| PM14 | The new model applies to every entry point; single-reel mode is the same page with one segment, which holds on its last frame instead of closing. | A push or match-detail open lands on one reel the athlete chose; closing it under them at the end (or under the timekeeper arrival share bar) would feel like a crash. |
| PM15 | Tap transitions and auto-advance are cuts; only a horizontal drag turns the cube. | Matches the prototype and Instagram; a cube on every tap slows tap-through. |
| PM16 | Close moves to the top-right, mute to its left. | Stories convention and the prototype; the bars now own the top edge. |
| PM17 | An upward drag does nothing. | Swipe up has no meaning in Flat Stories and must not fight the dismiss. |
| PM18 | Carousel snapping is unchanged; the row only follows the reel current at close programmatically. | The prototype kept snapping out of scope; changing the row's scroll feel is a separate decision. |
| PM19 | A reel counts as watched after 1 s of playback (the tapped one once its first frame shows; amended 2026-12-09). | The prototype's rule; a fast tap-through should not wipe rings the athlete never saw. |
| PM20 | No new step in the backend funnel; new detail fields on `viewer_opened` and `viewer_swiped` plus two Sentry funnel events. | Avoids a `log_highlight_share_event` CHECK migration; the step names stay comparable across the redesign. |
| PM21 | Screen readers get an adjustable element with actions and no auto-advance. | Gestures are not discoverable, and a focus change the user did not ask for breaks VoiceOver navigation. |
| PM12 (amended) | Still no `react-native-pager-view`. The vertical `FlatList` pager is retired; the stories viewer is built on `react-native-gesture-handler` and Reanimated, both already in the binary. | Keeps the release an OTA (8.11). |

## 3. Goals and non-goals

Goals:

1. One tap from anywhere to "my matches": a fifth tab with the full history, newest first, including matches without film.
2. A reusable reel carousel, used by the Matches tab and Home, that makes the athlete's own highlights the first thing they see.
3. A full-screen, shorts-style viewer that swipes smoothly between the athlete's own reels, already enforcing the "not yours" rule for future sources. (Since 2026-12-09: a Flat Stories viewer, section 8.)
4. A leaner Profile: identity, stats, settings.
5. Empty, low-data and in-flight states that sell the next action and celebrate firsts.

Non-goals (phase 1):

- Showing any reel or match that is not the athlete's own. No friend, local or Elo sources, follows, suggestions, or visibility filter (section 18). No change to any RPC's read scope: everything stays participant-scoped. (The client-side "not yours" rule and the source chip are built and tested now, R2-3, so future sources need no viewer or tile change.)
- Web. The web Film Room and profile are untouched.
- The match detail screen, the match video player (`video/[id]`), the verdict screen and the highlight share flow, beyond the links that point at the Film Room and the viewer's new swipe container.
- Renaming Film Room code (PM4), a Matches tab badge (PM9), Elo milestones (PM8).
- Home's `RecentActivitySection` (its "My matches" / "All activity" segments) is left as is in phase 1 (owner decision 2026-10-06, Q1).

## 4. Navigation

### 4.1 Tab bar

- `apps/mobile/app/(app)/(tabs)/_layout.tsx` registers five `Tabs.Screen`s in order: `(home)` Home, `arena` Arena, `matches` Matches, `leaderboard` Rankings, `profile` Profile. The `matches` Screen and the `matches/` route directory land in the same commit.
- `components/layout/elo-tab-bar.tsx` needs no structural change (flex-1 columns read off the navigator), but at 375 pt width each column is 75 pt; labels must render on one line without truncation at 375 pt and 390 pt (AC 1.3). If "Rankings" does not fit at the current label size, the fix is a label letter-spacing or size token change applied to all five labels, never a per-tab exception.
- The layout's doc comment ("The bar is the target 4-up") is updated to record the five-tab decision and the date.
- The header on the Matches tab root is the shared `TabHeader` (`title="Matches"`) so it carries the Live Chip and the single bell exactly like the other tab roots (spec `specs/arena-live-chip/spec.md` section 4).
- The upload strip already sits on the tab bar for every tab (`TabsUploadStrip`, jits-n2im.2), so the Matches tab gets it with no work. AC 2.14 verifies it.

### 4.2 Film Room retirement

Every path into the Film Room is retargeted:

| Today | After |
|---|---|
| Profile `FilmRoomPreview` pushes `FILM_ROOM_HREF` | Component deleted (section 9). |
| `components/match-detail/match-hero.tsx` back-button fallback `"/(app)/film-room"` | Fallback `MATCHES_TAB_HREF`. |
| `app/(app)/film-room.tsx` (the screen) | Redirect to `MATCHES_TAB_HREF` (PM3). Its list logic moves into the Matches tab screen. Deleted after two OTAs (Q5 resolved, `jits-766g`). |
| `app/(app)/_layout.tsx` `<Stack.Screen name="film-room" />` | Kept while the redirect file exists, comment updated. |
| `settings/help.tsx` footage answer "...in the Film Room on your profile..." | "...in the Matches tab, where you can watch them back..." (copy C-H1). |
| Doc comments that say "Film Room" for the history screen | Updated where they describe navigation; component internals may keep the name. |

The owner brief lists `video/[id]` and `verdict-hero` as Film Room link sites. On `origin/development` neither navigates to the Film Room route (they only import Film Room components or `videoHref`); the retirement task re-greps `FILM_ROOM_HREF`, `film-room"` and `/film-room` and must leave zero navigation references except the redirect file (AC 7.2).

## 5. The reusable reel carousel

New components in `apps/mobile/components/reels/`:

- `ReelCarousel`: a horizontal `FlatList` of tiles with a title row (MetaTag left, optional "See all" text button right), snap to tile, 16 px side gutter, 8 px gap. Props: `title` (string), `laneKey: ReelLaneKey` (`"home" | "matches"`, from `reel-types.ts`; also the `testID` suffix and the viewer lane token), `tiles: ReelTileModel[]`, `loading`, `onTilePress(tile, index)`, `onSeeAll?`, `onEndReached?`, `size: "home" | "matches"`. It renders nothing when `tiles` is empty and not loading (callers always supply ghost tiles when they want a row; see section 10), so "an empty row" is structurally impossible. One carousel holds items from any number of sources (R2-1); a future source is merged into the tile list by the host's hook, never added as a second carousel.
- `ReelTile`: one 9:16 tile. Sizes: `home` 104 x 185 pt, `matches` 96 x 171 pt. Kinds (`ReelTileModel.kind`):
  - `ready`: carries a `ReelItem` (`apps/mobile/lib/highlight/reel-types.ts`; phase 1 builds every item with `ownReelItem`). Signed poster (`expo-image`, `contentFit="cover"`, centred), duration chip bottom-left in mono (`28s`), caption line under the tile, one line: `vs {opp}` when `item.isOwn` (`vs D. Okafor`), else the subject athlete's short name. **Source chip** when `item.source !== "own"`: a small mono caps chip in the tile's top-left corner, 6 pt inset, `surface-3` at 85% opacity with `ink-2` text, 2 pt radius, never Signal Red and never the gain or loss colour: `FRIEND` (C-S1) for `friend`, `NEARBY` (C-S2) for `local`, `ELO RATED` (C-S3) for `elo`. Own tiles never show a chip. The chip is read in the tile's accessibility label (`, from a friend` / `, nearby` / `, from ELO RATED`). Phase 1 never produces a non-own item, but the chip is implemented and unit tested with fixture items so a future source needs no tile change. `unseen: true` adds the unseen ring: a 2 px stroke on the tile edge in the semantic token `unseen-ring` (an alias of `ink`, #E8EDF2 dark), separated from the poster by a 2 px surface gap. The alias is added to `apps/mobile/lib/tokens.ts` and to the design system ("ELO RATED Design System" artifact and its jits_web mirror `design/system/project/`) so the colour guard can assert it (AC 3.5). The ring is never Signal Red (Home's one red CTA rule, carried from `NewHighlightCard`). Design review ruling, 2026-10-06.
  - `building`: the anticipation tile (section 10.5).
  - `ghost`: dashed hairline outline, a placeholder silhouette, and a line of copy (section 10). Never pressable unless it carries a CTA.
  - `cta`: a ghost tile whose whole surface is a button (secondary style, not red) with a label and an icon.
  - `see_all`: last tile on a lane that has more items than shown, label "See all", routes to the Matches tab (Home only).
  - `skeleton`: the shared skeleton shimmer.
- Every tile is at least 44 pt in both dimensions (deck convention 10), has an accessibility label (copy table), and `ready` tiles announce "unwatched" when unseen.
- Poster crop rule for tiles: reels are rendered 9:16 by the pipeline, so `cover` centred is correct. A legacy landscape poster is also `cover` centred (acceptable crop on a thumbnail).

Data hook `useReelLane(athleteId, { surface })` in `apps/mobile/lib/reels/`:

- Reads `get_my_highlights` through the existing deduped `readMyHighlights` store (`lib/highlight/highlight-store.ts`), first page `limit 10`, and later pages with the B1 cursor.
- Maps each row to a `ReelItem` with `ownReelItem` (source `own`, `isOwn: true`), so the carousel, the tiles and the viewer only ever see the shared contract.
- Produces the ordered tile list: building tiles (from B2 `in_flight`, or on the Matches tab from library phases when B2 is absent; section 12.3), then unseen ready reels newest first, then seen ready reels newest first.
- Signs posters with the existing `signPosterKey` (batch where possible) with the 50 minute re-sign rule from `use-new-highlight.ts`.
- Exposes `clipsEnabled`; when false the lane returns no tiles at all, and callers hide the lane (section 10.7).
- Re-reads on focus, on a real foreground, on match exit, on `notifyHighlightsChanged`, and on the host screen's pull to refresh, exactly as `useNewHighlight` does today (that hook's behaviour moves here; the hook and `useMyHighlights` are deleted once nothing imports them).
- `markSeenLocally(highlightId)` clears the ring locally. Opening a reel never calls it (amended 2026-12-09, S32 and 8.9: a reel the athlete never saw keeps its ring); the viewer's watched path clears the ring once the reel counts as watched (`lib/highlight/reel-seen.ts`).

## 6. Matches tab

### 6.1 Layout, top to bottom

1. `TabHeader` "Matches" (Live Chip, bell).
2. Record strip (moved from the Film Room): `recordStrip(recordOf(history), current_elo)` in mono caps, which is exactly what the shipped `recordStrip` in `lib/film-room/format.ts` returns, e.g. `21 MATCHES · 14W 6L 1D · 1487` (rating omitted when unknown).
3. **Your highlights** carousel (`ReelCarousel size="matches"`, lane title C-M2). Hidden when clips are off. Horizontal pagination via `onEndReached` with the B1 cursor.
4. Filter chips (`components/film-room/filter-chips.tsx`, unchanged) and the Opponent picker sheet (`opponent-picker.tsx`, unchanged). Filters apply to the feed only, never to the carousel.
5. The match feed: month section headers (`MonthHeader`, carried) and one full-width `MatchFeedCard` per match, newest first.
6. List footer (`ListFooter`, carried): loading more spinner, or "Couldn't load more" with Try again.

The whole screen is one vertical `FlatList` (carousel, chips and record strip live in `ListHeaderComponent`), `onEndReachedThreshold 0.6`, pull to refresh refreshes library, phases and the reel lane together.

### 6.2 MatchFeedCard

New component `components/matches/match-feed-card.tsx`. Full width (screen width minus 32 pt gutters), stacked:

**Media area, 16:9.**
- Poster: chosen by `pickCardMedia(item, viewerId)` (section 6.3). Signed poster URLs come from the library page (`poster_url`, already batch-signed by `getMyMatchLibrary`).
- No poster: the existing two-athlete fallback (viewer and opponent photo or monogram, `OpeningStill` / `PosterCard` fallback art), so a match with no film still looks like a card, not a hole.
- Duration chip bottom-right, mono, `m:ss` (e.g. `4:12`; `h:mm:ss` past an hour), from the selected video's `duration_seconds`, formatted by a new `formatDuration(seconds)` added to `lib/film-room/format.ts` (or `formatCountdown(seconds * 1000)` from `lib/video/video-status-copy.ts` if its output matches exactly). Not `formatClock`, which zero-pads minutes (`04:12`) for the match clock. Shown only when the selected video is `playable` (deck rule 9.4 and 9.9: never a duration for an angle that is not ready, never the match clock).
- One status badge top-left: `deriveCardStatus` (`lib/film-room/card-status.ts`) and `statusBadgeLabel`, which already implement the deck's badge priority (`COPY-DECK.md` section 9): local `Didn't upload` > local `Upload paused` > local uploading overlay (`Uploading {pct}%` with track) > `Waiting {mm:ss}` > `Building highlight` > `Uploading` (collecting) > `New` > `Breakdown ready` > `No film` > none. `Processing` is never a card badge. The badge component is the existing `status-badge.tsx`. Retry affordances (`cardOffersRetry`) stay as on the Film Room card.
- A play glyph centred over the poster only when the selected video is playable.

**Meta row** (under the media, 12 pt top padding): opponent avatar (24 pt), then `vs {opp}` in heading type, then a mono line: outcome letter (`W` / `L` / `D`), Elo delta from the shipped `deltaLabel` (`▲ +12` / `▼ −8` / `± 0`; `Pending` while `elo_delta` is null on a disputed match), and the shipped `shortDate` (`OCT 04`). Colours: `W` and a positive delta use the gain token, `L` and a negative delta the loss token; **a draw and a zero delta are neutral (`ink-2`)**: amber is not used for D in lists (design review ruling 2026-10-06; amber stays reserved for the verdict and the video waiting states). Reuse `outcomeLetter`, `deltaLabel`, `shortDate`, `shortName` from `lib/film-room/format.ts` so the strings match what shipped. A disputed match adds a mono `DISPUTED` tag at the end of the line. A trailing chevron at the right end of the meta row is decoration inside the meta `Pressable` (`accessibilityElementsHidden`, no hit target of its own), not a separate control.

**Tap targets.**
- Tap on the media area when the selected video is playable: `router.push(videoHref(selectedVideoId))` (the player, primary angle).
- Tap on the media area when nothing is playable, and tap anywhere on the meta row: `router.push(matchDetailHref(matchId))`.
- Each target is a separate `Pressable` with its own accessibility label (copy table C-M10, C-M11). Long press does nothing in phase 1.
- Opening either target calls `markMatchSeen(matchId)` (clears NEW) exactly as match detail does today.

### 6.3 Media selection and crop rule

`pickCardMedia(item: MatchLibraryItem, viewerId: string)` in `lib/matches/card-media.ts`, pure and unit tested:

- **Play target** (first match wins): the video with `is_primary === true` and `playability === "playable"` (B3; absent key means false); else the viewer's own video (`uploaded_by === viewerId`) that is playable; else the first playable video in server order (`created_at, id`). None playable: no play target.
- **Poster**: the play target's `poster_url` if present; else, by the same order ignoring playability, the first video with a `poster_url`; else none (fallback art).
- Deterministic: the same input always yields the same choice, so the card does not flicker between angles across refetches.

**Crop rule** (`cropFor(width, height)` in the same file), for the 16:9 media area:

- Known dimensions and `width / height >= 1.0` (landscape or square): `contentFit="cover"`, centred.
- Known dimensions and `width / height < 1.0` (portrait phone footage): a **pillarbox**. Behind, the same image with `contentFit="cover"`, `blurRadius` 24 and a 40% `void` scrim; in front, the image with `contentFit="contain"`. The athlete's full frame is visible and the card keeps its 16:9 shape.
- Unknown dimensions (`thumbnail_width` or `thumbnail_height` null): read the intrinsic size from `expo-image`'s `onLoad` event and apply the rule; until it loads, render `cover`. A legacy row therefore never shows a stretched or awkwardly cropped portrait.

### 6.4 States

- Loading (no cached page): record strip placeholder, carousel skeleton (4 tiles), feed skeleton of 3 cards (16:9 block plus two meta lines). Shared skeleton shimmer.
- Refreshing: pull spinner only; stale content stays (SWR).
- Error with nothing cached: the existing error panel (C-E1, Try again). Error with cached content: content stays, a toast says C-E2.
- Load more failed: list footer C-E3; the whole footer row is the tap target that retries.
- Filter with no results: carried Film Room copy (C-F1 / C-F2 with its "Search older matches" or "Show all" action).
- Zero matches and low data: section 10.

### 6.5 Freshness

Carried from the Film Room screen: `useRefetchOnUploadSettled(ids, library.revalidate)`, `useRefetchOnRefocus(library.revalidate, useMatchExitCount())`, and `useFilmRoomPhases` for the newest six matches within 48 h (its shared cache already backs both the old screen and the old Profile preview). The library cache key `match-library:<id>` keeps its name; after Profile cleanup the Matches tab is its only reader, and `useMatchLibraryFirstPage` is deleted if nothing else imports it.

## 7. Home

### 7.1 Layout

1. `BrandHeader` (unchanged).
2. `ResumeMatchCard` when a lost match exists (PM7).
3. **Highlights** carousel (`ReelCarousel size="home" laneKey="home"`, title C-HM3 `Highlights`). It replaces `NewHighlightCard`, which is deleted along with its call site. There is no "Your reels" label anywhere (C-HM1 retired, R2-1).
4. Welcome / name, Elo tile, practice offer, invite card (`InviteHomeCard`, unchanged: it still shows only when Home has no practice offer and no active match, and invites are on), `RecentActivitySection`, in today's order.

### 7.2 Highlights carousel, phase 1

- One mixed carousel. In phase 1 its only source is the athlete's own reels: tiles from `useReelLane(athleteId, { surface: "home" })`: building tiles, then unseen reels with the ring, then seen reels; at most 10, then a `see_all` tile that switches to the Matches tab when more exist (the Matches tab holds the athlete's full own history).
- The unseen treatment of the old card moves to the tile ring. The first unseen tile pulses once (scale 1.0 to 1.04 and back over the new motion token `moment.reelRingPulse = 600`, registered in the `moment` registry of `lib/motion/tokens.ts`; Reanimated; skipped under Reduce Motion) the first time it appears in a session.
- There is no dismiss control. Watching a reel marks it seen (as today in the viewer), which clears the ring and the bell's unread dot (`notifyHighlightsChanged`). Removing dismiss is deliberate: the carousel is a persistent shelf, not a notification.
- Tap on a tile opens the full-screen viewer at that reel with `source=home` (section 8), zooming out of the tile, and the athlete moves through the carousel's ready items as stories (Flat Stories, amended 2026-12-09); on close the row has scrolled to the last reel watched.
- The carousel never shows an empty row: section 10 defines its ghost and CTA tiles; when clips are off it is hidden.

### 7.3 Future sources (same carousel)

Friend, Local (nearby) and Elo highlights are **sources in the one Highlights carousel**, not separate titled lanes (R2-1). When a source's gate clears (section 18):

- Home's carousel hook (a thin `useHomeHighlights` that composes `useReelLane` with each enabled source hook) merges the source's `ReelItem`s into the same tile list. Each source hook is gated by its own feature flag and returns `[]` when off, so phase 1 is simply "own only".
- Default merge order (the source's epic may refine it, recorded in this spec): own building tiles, then own unseen reels, then every other ready item from all sources (own seen, friend, local, elo) newest first by `readyAt`, de-duplicated by `highlightId` (an own reel always wins a duplicate, so a reel of the athlete's match never shows as `FRIEND`).
- Non-own tiles show the source chip (section 5: `FRIEND`, `NEARBY`, `ELO RATED`) and the subject athlete's name as the caption. The viewer applies the "not yours" rule (8.6).
- The title stays `Highlights`. The `see_all` tile keeps routing to the Matches tab and counts own reels only; a future "see all" for other sources is that source's epic's decision.
- Athletes you might follow is a different object (people, not reels) and is not part of this carousel; its placement is decided in `jr_be-293`.

## 8. Full-screen highlights viewer ("Flat Stories")

> **Amendment, 2026-12-09 (owner decision, Mattie): the viewer is "Option B: Flat Stories".** The vertical, looping, Reels-style pager of round 2 (R2-2, the old 8.3) is replaced everywhere the viewer opens (Home, the Film tab, push, bell, match detail, summary, deep links). Each reel is one story; the athlete moves between reels with a horizontal, interactive 3D cube swipe, right and left tap zones, and auto-advance when a reel ends; press and hold pauses; segmented progress bars sit at the top; a swipe down closes the viewer back into the tile it came from. Decisions and defaults are in 2.4. Interactive prototype: https://claude.ai/artifact/QuHauXrqUXLHNU7M1dcdwz (Option B; the local copy used for this spec is the same page). The text this amendment replaced (vertical `FlatList` pager, looping, swipe-up hint C-V1, caught-up caption C-V2, "a swipe never closes", bottom progress bar) is kept in git history at `development` `018feb77`; nothing in it applies any more except where this section repeats it. Epic `jits-19w7`; backend `jr_be-iirf`.

Owner decision R2-2 (2026-10-06) still stands for the page itself: every reel is full-screen, edge-to-edge 9:16 video with actions overlaid, never the old inset `ViewerScreen` layout.

### 8.1 Route, entry points and presentation

- The route stays `app/(app)/highlight/[id].tsx` with the same params (`source`, `lane`, `session`, `arrival`). A carousel opens `/highlight/<id>?source=home|matches&lane=<lane>&session=<token>` through the one seam `openReelFromLane` (`components/reels/open-reel.ts`), which parks the lane's ready `ReelItem[]`, its `loadMore` and (new) the tapped tile's measured window rect in the in-memory session store (`lib/highlight/reel-viewer-session.ts`). Building, ghost, CTA, see-all and skeleton tiles are never stories.
- **Lane mode** (a lane token the store still holds): the stories viewer over the lane, opened at the tapped reel.
- **Single-reel mode** (no lane token, or a token the store no longer holds: push, bell, match detail, summary, a deep link, a cold start that restored the route): the same stories page for one reel, with one progress segment, no cube and no paging. Every entry point keeps its route, params, `source` value and telemetry.
- **Presentation.** The highlight screen is presented as a `transparentModal` with `animation: "none"` and the native swipe-back gesture off (`gestureEnabled: false`), declared on the `highlight/[id]` `Stack.Screen` in `app/(app)/_layout.tsx`, so the opening surface stays mounted and visible behind the zoom and the viewer runs its own open, close and dismiss transitions (8.4). Android system back and the iOS accessibility escape run the same close transition as the close button.

### 8.2 Page layout

One page per reel, at exactly the window size, drawing under the status bar and the home indicator. Unchanged from round 2 unless listed here.

- **Video, poster, scrims, right rail, bottom meta, `@handle`, building / failed / replaced / not-found states, the "not yours" rule (8.6), the public page (`PublicReelPage`: Report only, source tag, no owner calls)**: unchanged. The rail keeps today's actions and order: Share (the red primary, own reels only), Save, Improve on own reels; Report on others' reels. Mute stays.
- **Segmented progress bars (new, replaces the 2 pt bottom bar):** one segment per reel, across the top inside the safe area (8 pt below the top inset, 8 pt side margins, 2 pt tall, 2 pt gaps, square ends). Track `ON_MEDIA` ink at 35% opacity, fill `ON_MEDIA` ink. Reels before the current one are full, reels after are empty, the current one fills with `currentTime / duration` on the UI thread (Reanimated, driven by the player's `timeUpdate` at about 4 Hz and interpolated, as the old bar was). **Sliding window:** at most 10 segments are drawn. With more than 10 loaded reels the window starts at `clamp(active - 4, 0, loaded - 10)`, so the current segment sits fifth from the left until the end of the loaded list. Segments are not tappable and not scrubbable.
- **Top row (below the bars):** right-aligned, a play/pause toggle (amended 2026-12-11, owner request, jits-19w7.5: 44 pt, labels `Play` / `Pause`, fades with the chrome; shown only while the reel's own video is on the page, never on a loading page with no video, a message, a failed player or C-V10; a reel that ended and holds on its last frame, as in single-reel mode, with a screen reader or while the lane waits for its next page, reads `Play` and Play starts it again from 0), the mute toggle and then the close button at the top-right (close moved from top-left to match the Stories convention and the prototype); the left side of the row is empty. Each is a 44 pt target with the shipped accessibility labels (C-V3 `Mute` / `Unmute`, C-V4 `Close`). The subject, its source tag and the `@handle` stay in the bottom meta (8.6), not in the top row. Today's `reel-top-line.tsx` only rendered the swipe hint (C-V1) and the caught-up caption (C-V2), so it is deleted with them (amended 2026-12-09 after the board review).
- **Chrome** means everything drawn over the video except the video, poster and scrims: the bars, the top row, the rail, the bottom meta and any banner. Chrome fades on hold (8.3).
- **Removed:** the swipe hint (C-V1, `use-swipe-hint.ts`, `reels:swipe-hint:v1` is no longer read or written), the caught-up caption (C-V2), `components/highlight-viewer/reel-top-line.tsx` (which rendered only those two), the full-height loading page after the last reel, and the 2 pt bottom bar. **Amended 2026-12-11 (owner request, jits-19w7.5):** while the visible reel is paused (the play/pause toggle, or a pause iOS makes such as headphones unplugged, Siri or Control Center), a static centred play glyph on `ON_MEDIA.badge` shows (never during a hold, and only over the reel's own video) and any tap resumes the reel instead of navigating (a paused page with no playable video navigates as usual); a next page that arrives while the reel is paused lands only when the athlete plays it; while it plays, taps navigate as in 8.3 and hold still pauses.
- **First frame is never blank:** the viewer lays out from `useWindowDimensions` and the safe-area insets on its first render (no wait for an `onLayout` height, today's `reel-pager.tsx:51`), and the reel's poster is drawn in that first render from the memory cache the tile already filled (8.5), so the zoom starts on a picture, never on black.

### 8.3 Stories mechanics

Numbers in this section are the defaults the implementation ships with; they live as named constants (8.11) so device QA can tune them without a spec change.

**Gesture arbitration.** All gestures use `react-native-gesture-handler` 2.28 and Reanimated 4.1 worklets (both already in the binary; PM12's ban on `react-native-pager-view` still holds and is still respected). A touch that moves less than 8 pt is a tap or a hold. Once it moves 8 pt it locks to an axis: horizontal (`|dx| >= |dy|`) drives the cube; vertical downward drives the dismiss (8.4); vertical upward does nothing (no action, no rubber band). A locked drag never also fires a tap or a hold.

**Tap zones.** A tap (released within 220 ms, under 8 pt of movement) on the video area that is not a control:

- on the **right two thirds** of the screen width: go to the next reel (a cut, no cube animation);
- on the **left third**: go to the previous reel (a cut, from its start); on the first reel of the lane, restart the current reel from 0.
- The zones cover the full height between the top row and the bottom meta; taps on the bars, the top row, the rail buttons, the `@handle` and the meta go to those controls, never to a zone.
- Next on the last loaded reel follows the end-of-list rule below.

**Press and hold.** A touch held still for 220 ms pauses the video and the progress fill and fades the chrome to 0 over 150 ms. Release resumes playback and fades the chrome back in over 150 ms. A hold that starts moving (8 pt) ends the hold, restores the chrome at once and becomes the drag. Releasing a hold never counts as a tap. There is no tap-to-pause.

**Horizontal cube (interactive).** During a horizontal drag the current reel and its neighbour in the drag direction rotate as two faces of a cube about their shared vertical edge: progress `q = -dx / width` in [-1, 1]; the current face translates by `-q * width` and rotates `q * 90` degrees about its trailing edge, the incoming face rotates in from `(1 - |q|) * 90` degrees about its leading edge, with a perspective of 1100 and a `void` dimming layer on each face of `0.6 * (share of the turn away from it)`. Playback and the timer pause while the drag is live. On release:

- **Commit** when the finger's travel is past 25% of the width (`|q| > 0.25` away from an edge) or the release velocity is above 450 pt/s in the drag's direction; the cube finishes with a spring (stiffness 200, damping ratio 0.95; about 350 ms) carrying the release velocity, and the incoming reel starts from 0.
- **Otherwise spring back** (stiffness 320, damping 32) and resume the current reel where it was.
- **Edges:** dragging toward a side with no face rubber-bands at 25% of the finger travel, capped at 18% of the width, and always springs back, so the current face never turns away over the void: toward previous on the first reel, and toward next on the last loaded reel or while the next page is on its way (restored 2026-12-09, jits-19w7.3 B1: an earlier review had let the turn follow the finger there, which showed a black screen). The release toward next at that edge still follows the end-of-list rule on the finger's travel: it springs back, then closes when the lane is truly out, or holds on the current reel and moves on to the next reel as soon as it is loaded.
- The cube animation and every gesture update run on the UI thread; no React state is set per frame.

**Auto-advance.** (Own reels get no special pause at their end; the share rail is there while the reel plays, S8.) Players do not loop (`loop = false`, a change to `use-reel-player-pool.ts:12`). When the current reel's player emits `playToEnd`, the viewer goes to the next reel with a cut, exactly as a right tap does. Auto-advance never fires while paused, held, dragging, dismissing, suspended by a sheet, or while VoiceOver or TalkBack is running (8.7).

**End of list.** The viewer closes (8.4, close reason `end_of_list`) only when the lane is truly out: no reel after the current one is loaded and `loadMore` has resolved `[]` (or the lane has no `loadMore`). While more may exist, the next reels are already loaded ahead (preload rules below), so the athlete never waits. If the athlete still outruns the network (the next page is in flight or its last read failed) at the moment a reel ends or a right tap asks for the next one, the viewer holds the current reel on its last frame with its segment full, shows no spinner and no message, and moves on the moment the next reel arrives. A failed page read is retried after 2 s and 5 s (two retries, then a retry on every further next request); if the last attempt has failed and the athlete asks for next again, the viewer closes with reason `end_of_list`. In single-reel mode the reel ends on its last frame with the segment full and does not close on its own; a right tap closes the viewer at any time, a left tap restarts the reel.

**Preload and page-ahead.**

- **Player pool of 3**, as today (`reel-player-pool.ts`, `use-reel-player-pool.ts`): previous, current and next. The **next reel is loaded** into its slot (source replaced, paused at 0, first frame decoded) as soon as the current reel lands, so a right tap, an auto-advance or a cube commit shows a decoded frame at once. The **previous reel stays loaded** in its slot. **Stability rules (2026-12-09, jits-19w7.3, after the rolled-back OTA):** each player runs at most one `replaceAsync` at a time and remembers only the latest source it wants, issued when the running one settles (expo-video's iOS source loader is not thread-safe); each of the three cube faces is bound to one player for the viewer's whole life (faces are keyed by pool slot, a spare face is parked, not unmounted), so its one `VideoView` is created once and never per landing; the poster is the bottom layer of every face, drawn from a held, screen-sized decoded image that is released with the face, and it covers the video until a frame of the current item is up (the view's first-frame event, or playback past the point of a seek or rewind), never on `readyToPlay` or `playingChange` alone; warmed posters are decoded at screen size and released at once. The 3D cube faces sit in one full-screen wrapper (`collapsable={false}`, touches pass through to the gesture layer) and are never direct children of the viewer container: iOS clipped everything behind that container's z = 0 plane, and mid-turn both faces are behind it, so the whole screen went black. A face that is not the visible page keeps its poster until it has played as the visible page; a first frame counts only for the item the player reported loading.
- **The reel after next (`i + 2`) is signed** (`signHighlightPlayback` for own reels, the lane item's 900 s signed render for public reels, both cached as today) and **its poster is warmed** into the same image cache entry the page will render (8.5). Nothing beyond `i + 2` is signed.
- **Page-ahead:** the next `loadMore` page is requested when 5 or fewer loaded reels remain after the current one (today `REEL_LOAD_MORE_THRESHOLD` is 3; it becomes 5), and also immediately at open when the tapped reel already sits within 5 of the end. With the shortest reels (about 10 s) that leaves about 50 s for one read, so crossing into the next page never shows a loading state on a healthy network. Pages that bring nothing new are skipped, as `laneLoadMore` does today, and items are de-duplicated by `highlightId`.
- **Per-page work only for the current page:** the realtime progress subscription and progress read of `packages/shared/src/hooks/use-highlight-progress.ts` run only for the current page; neighbours use the session's cached progress read (90 s) and their offer from the prefetch. A landing re-renders only the faces whose `active` changed (memoised faces, stable callbacks), never the whole viewer.
- Prefetch results that resolve after the athlete has moved past them are dropped, as today.

**Mute.** Unchanged from round 2 and confirmed by the owner (2026-12-09, answer 3): sound on by default; the last mute choice is remembered per device in AsyncStorage `reels:muted:v1`, read before the first reel plays, applied to every pool player; storage failures fall back to sound on.

**Sheets and alerts suspend the viewer.** While the share, pre-share, improve, report or Instagram handle sheet, or any alert, is open: playback and the timer pause, and every viewer gesture (tap zones, hold, cube, swipe-down dismiss) is off. Closing it restores them and resumes the reel where it was.

**App lifecycle.** Going to the background (or an audio interruption such as a call) pauses the current reel; returning to the foreground resumes it from the same position, unless a sheet is open or the athlete is holding. A reel never auto-advances while the app is in the background. A cold start that restores the route opens single-reel mode (the session store is in memory).

**Playback error.** When the current reel fails to play (player `error` status, or its page resolves to failed, replaced or not found), the page shows its poster with C-V10 `Couldn't play this one` for 1.5 s (an on-media badge, `ON_MEDIA.badge` with mono caption text, centred on the video area; it sits outside the tap zones' hit testing, is not tappable, and is announced as a polite live region), then advances as a right tap would (and closes at the true end). A held or sheet-suspended viewer waits. The failed reel is not marked watched. In single-reel mode the existing full-screen error state with its retry stays instead (nothing to skip to).

**Building and generating reels** are never stories: lanes only pass playable items (as today). A lane item whose render is replaced while the viewer is open plays the version it was opened with if still signed, else follows the playback-error rule.

### 8.4 Open, close, swipe-down dismiss and the row

- **Open (zoom out of the tile).** The carousel measures the tapped tile's poster rect in window coordinates (`measureInWindow`) and passes it through the session. The viewer card starts at that rect (scaled from the full-screen card so the 9:16 poster fills the tile, corners at the tile's 4 pt radius), the `void` backdrop at opacity 0, and springs to full screen (stiffness 250, damping 28; about 300 ms) while the backdrop goes to 1. The tile itself is hidden (opacity 0) while the viewer is open, so the reel reads as lifted out of the row. Playback starts when the card lands (the poster covers until the first frame). Taps and gestures are ignored until the open settles. **Chrome during the open:** the chrome (8.2) stays hidden for the whole zoom, so the card flies as a bare poster; when the open settles and playback starts, the chrome fades in over `CHROME_FADE_MS` (150 ms), instantly under Reduce Motion. **An open with no zoom** (single-reel mode, a deep link, a lane open without a measurable tile rect) is a 200 ms fade in of the card and backdrop, after which the chrome fades in the same way.
- **Swipe down to close (interactive, cancellable).** A downward vertical drag moves the card with the finger (x and y), shrinks it (`scale = 1 - 0.34 * d`, `d = clamp(dy / 700, 0, 1)`), rounds its corners up to 8 pt (the brand maximum) and fades the backdrop to `1 - 0.9 * d`; upward movement during the drag is resisted at 15%. Playback and the timer pause during the drag. On release it **commits** when `dy > 130 pt`, or the downward velocity is above 500 pt/s with `dy > 20 pt`; otherwise it springs back to full screen (stiffness 420, damping 36) and resumes the reel. The chrome stays visible during the drag; **at the dismiss commit** (and at the start of every other close) the chrome fades out over `CHROME_FADE_MS` (150 ms, instant under Reduce Motion) so the card lands in the tile as a bare poster.
- **Close (zoom back into the tile).** Every close (swipe down, close button, end of list, Android back, accessibility escape) first tells the opening row which reel is current; the row scrolls, without animation, so that reel's tile is fully visible (unchanged when it already is, otherwise centred, clamped to the row's ends), and reports that tile's rect; the card then flies from where it is into that rect (spring stiffness 320, critically damped; about 300 ms) while the backdrop fades out, then the screen is popped and the tile is shown again. **Row follows:** after closing, the row rests on the reel that was current when the viewer closed (the last one landed on, whether or not it counted as watched), not on the one first tapped (clarified 2026-12-09 after the slice 2 review).
- **No tile to fly into** (single-reel mode, a deep link, the last reel came from a later page and has no tile in the row, or the row unmounted): the card fades out while scaling to 0.92 over 200 ms. When the last reel has no tile, the row still scrolls to its last ready tile.
- **Carousel snapping:** the Home and Film carousels keep their current snapping (`snapToInterval` 112 on Home). Changing the row's scroll feel is out of scope for this epic (the prototype kept snapping out of scope as well); the row follows the reel current at close through a programmatic scroll only.
- **Close and back** return to the surface that opened the viewer with its scroll position intact except for the row-follow scroll; with no back stack (cold-start push) close goes to Home, as `use-viewer-close.ts` does today.

### 8.5 Posters and the image cache

The tile (`components/reels/reel-tile-ready.tsx:80`, `cacheKey: posterPath`) and the viewer (`components/highlight-viewer/reel-poster.tsx`, `cacheKey: "highlight-poster:" + posterPath`) cache the same poster under two different keys today, so the viewer never benefits from the tile's download, and `reel-prefetch.ts:110-114` skips poster prefetch because `Image.prefetch` cannot take a cache key. Fix:

- One helper (`highlightPosterCacheKey(posterPath)`) is used by the tile, the viewer poster and the match-detail highlight card, so all three share one cache entry (the existing `highlight-poster:<path>` value, which the match-detail card already uses).
- Posters for `i + 1` and `i + 2` are warmed under that key with `Image.loadAsync({ uri, cacheKey })` (expo-image 3; it takes an `ImageSource`, cache key included). If device QA shows `loadAsync` does not populate the view cache on a platform, the fallback is an offscreen 1 x 1 `Image` with the same source for each target.

### 8.6 Ownership rule ("not yours", R2-3)

The contract is `apps/mobile/lib/highlight/reel-types.ts`, already committed on `feat/matches-tab`: `ReelItem.isOwn` is true only when the signed-in athlete is the reel's subject, and `canManageReel(item)` returns `item.isOwn === true`. Never derive ownership from `source` alone.

- When `canManageReel(item)` is false, the right rail hides **Share to Instagram** (and "Share reel"), **Save to Photos** and **Improve this reel**, along with every sheet they open (pre-share, share, improve). With all three hidden the rail is empty and is not rendered. Mute and close stay.
- The bottom meta shows the subject athlete's short name for a non-own reel (with the source chip text from section 5 as a mono tag after it), and `vs {opp}` for an own reel.
- **Open match** shows only when the viewer is a participant in the reel's match, and opens `match-detail/[matchId]`. When the viewer is not a participant, the same slot reads `View profile` (C-V5) and opens the subject athlete's profile (the existing route `app/(app)/athlete/[id].tsx`). This needs two additive fields on `ReelItem`, added in `jits-a4fw.5`: `viewerIsParticipant: boolean` and `subjectAthleteId: string | null`; `ownReelItem` sets `viewerIsParticipant: true` and `subjectAthleteId` to the caller's athlete id. Every future source's read RPC must return both (noted on `jr_be-tjx`, `jr_be-o7c`, `jr_be-880`). Note a participant's non-own reel is possible later (a friend's reel of a match against you): it shows Open match but still hides the owner-only actions.
- Phase 1 only ever builds own items, but this rule is implemented now and unit tested with fixture items (`isOwn: false` with and without `viewerIsParticipant`), section 16.
- **Note (2026-10-14 owner decision):** the full-screen reel viewer no longer shows Open match or View profile (C-V5); both were removed (jits-uq3j, jits_web PR #94, OTA `9836f765`). In their place, under the mono date and duration line, the viewer shows the reel subject's Instagram handle as a small tappable `@handle` that opens `https://www.instagram.com/<handle>/`, and nothing when the subject has no handle. The handle comes from `instagram_handle`, now part of `ATHLETE_GUARD_SELECT`, and the URL from the shared `instagramProfileUrl`. `viewerIsParticipant` and `subjectAthleteId` were removed from `ReelItem`; `ReelItem` gained an optional `subjectInstagramHandle` for future non-own sources. The text above is kept as the historical record.

### 8.7 Accessibility

Stories gestures are not discoverable with a screen reader, so every one has an accessible equivalent:

- The video area is one accessibility element with role `adjustable`, label C-V11 `Reel {n} of {total}, {subject line}` (`{total}` is the loaded count, with `+` appended while more may load), and custom actions C-V12 `Next reel`, C-V13 `Previous reel`, C-V14 `Pause` / `Play`, C-V4 `Close`. VoiceOver's swipe up and down on an adjustable element (and TalkBack's equivalent) map to next and previous. The two-finger double tap (magic tap) toggles pause; the two-finger scrub (accessibility escape) closes.
- With VoiceOver or TalkBack running there is **no auto-advance**: a reel ends on its last frame and the viewer announces C-V15 `Reel ended`. Landing on a reel announces C-V11. Hold does not apply (no chrome fade with a screen reader).
- Every control keeps a 44 pt target and its shipped label; the progress bars are hidden from accessibility (the position is in C-V11).
- **Reduce Motion:** the cube is replaced by a cross-fade (an interactive horizontal drag cross-fades the two reels by `|q|` and the same commit rules apply; a commit finishes the fade over 200 ms); the zoom open becomes a 200 ms fade in and the zoom close a 200 ms fade out; the swipe-down drag moves the card vertically only (no scale, no corner change) and a commit fades it out over 200 ms; the chrome fade on hold is instant; the progress fill still moves (it conveys information).

### 8.8 Performance budget

Measured on a release build (not Expo Go) on an iPhone 12-class device and a mid-range Android, with a lane of at least 25 reels:

- The cube drag, cube spring, zoom and dismiss hold 60 fps; no JS-thread task over 16 ms during any of them; no React state set per frame.
- When the next reel was preloaded (the normal case), its first frame is on screen by the time a cut or a cube commit settles, and `first_frame_ms` (settle to first frame) is under 150 ms at p75 in the field. Without preload (first open, or a burst of taps faster than preload) the poster shows at once and the first frame follows within 1 s on Wi-Fi.
- Opening paints the tapped reel's poster in the first frame of the zoom; no frame of the open, of a landing or of the close is blank or black.
- At most three `VideoView`s are mounted and three players exist; memory does not grow across 50 landings. On Android the stories `VideoView`s use `surfaceType="textureView"` (already used by the angle stacks) because a `SurfaceView` does not follow 3D transforms; if QA shows a cost, the faces may show their poster during a cube turn instead.
- Crossing a page boundary (reel 10 to 11 with page size 10) by right taps once per second shows no loading state with an added 2 s read latency.

### 8.9 Seen state ("the ring")

Owner decision 2026-12-09 (answer 2): **every reel watched loses its ring, including other athletes' public reels.** This reverses jr_be spec 025 O7 ("the unseen ring stays own-only") and today's `publicReelItem` (`apps/mobile/lib/highlight/reel-types.ts:123`, hard-coded `unseen: false`).

- **When a reel counts as watched (amended 2026-12-09, review of jits-19w7.1):** the reel the athlete tapped counts once its first frame shows (not at open: a tapped reel that never plays keeps its ring); every reel, the tapped one included, also counts once it has played 1 s cumulatively while current, or reached its end. A reel skipped in under 1 s, or one that failed to play (C-V10), keeps its ring. The version marked is the render on screen (a regeneration that replaced the lane item's version is marked at the new version). Each reel is marked at most once per viewer session and render.
- **Own reels:** `mark_highlight_seen` (unchanged RPC) plus the own lane's local `markSeenLocally`. The own-only marking inside `use-viewer-opened.ts` moves to the shared "watched" path so there is exactly one rule for both kinds. **One re-read per viewer session** (amended 2026-12-09 after the slice 2 review): inside the viewer, own marks do not call `notifyHighlightsChanged()` per reel (that refetched every lane and the bell while the viewer was open); the shell calls it once when the viewer is gone (the close lands, or the route unmounts without a close), after the session's marks have settled, and only if at least one own mark was recorded. Outside the viewer (the match-detail card, `use-mark-highlight-seen.ts`) it still re-reads after the mark, as today.
- **Other athletes' reels:** the new jr_be RPC `mark_public_highlight_seen(p_highlight_id, p_version)` (bead `jr_be-iirf`) plus a local seen set on the public lane (keyed `highlightId:version`, cleared on sign-out like the own one). A public mark never calls `notifyHighlightsChanged()` (amended 2026-12-09): the bell is own-only and the local set already clears the ring. Public items read the new `unseen` key from `get_public_highlights`; `publicReelItem` uses it.
- **Fail-safe without the backend:** a missing `unseen` key reads as `false` (no ring, today's behaviour), and a function-not-found from `mark_public_highlight_seen` is swallowed (the local set still clears the ring for the session). A `highlight_not_found` (`P0001`) from it is expected too (a reel can stop being visible mid-watch: a block, a flag flip, a takedown) and is swallowed the same way: no Sentry event, no toast, no retry. So the client can ship before or after `jr_be-iirf`; public rings only appear once the backend returns `unseen`.
- **A re-render brings the ring back** (the server compares the seen version with the live version) for both kinds.
- **Home order is unchanged:** `homeFeedOrder`'s "own unseen first" grouping stays own-only; a public reel's ring does not move it. Changing the order is a separate product decision.
- The bell's unread dot stays own-only (the owner ledger); public reels never create bell rows.

### 8.10 Telemetry

- `viewer_opened` (existing step, own reels only, unchanged rule that public reels are never logged to the own-only funnel): once per reel per viewer session; `detail.layout = "stories"` (was `"fullscreen"`), `detail.swiped = true` for every reel after the first (kept for query compatibility), and new `detail.method: "open" | "tap" | "swipe" | "auto"`.
- `viewer_swiped` (existing B4 step, no backend change: the step is already accepted and `detail` is free-form): once per landing on an own reel by any means; `source`, `direction: "next" | "previous"`, `index`, `first_frame_ms`, `prefetched`, plus new `method: "tap" | "swipe" | "auto"` and `layout: "stories"`. A landing on a public reel only ends the previous pending record, as today.
- New Sentry funnel event `reels.viewer_closed` (same pattern and scrubbing as `lib/video/playback-telemetry.ts`), once per viewer session: tags `lane: "home" | "matches" | "single"`, `reason: "swipe_down" | "button" | "end_of_list" | "system_back" | "accessibility"`, `transition: "zoom" | "fade"`, and extras `reels_viewed` (distinct reels landed on), `reels_watched` (distinct reels that counted as watched under 8.9: the tapped reel, 1 s of playback or the end), `public_viewed` (distinct other athletes' reels landed on) and `max_index` (the highest lane index landed on). Playback error skips are not an extra here: each one is its own `reels.viewer_error_skip` event below (amended 2026-12-09 after the slice 2 review: `reels_completed` renamed `reels_watched`, `error_skips` dropped). The tags are scrubbed like the other funnels (`reels.` is one of `TELEMETRY_TAG_PREFIXES`), so the event carries the athlete id only. When PostHog lands (jits-r75.10.1) it is mirrored there by that work, not here.
- New Sentry funnel event `reels.viewer_error_skip` once per skipped reel: tags `lane`, `kind: "own" | "public"`, `reason: "player_error" | "failed" | "replaced" | "not_found"`.
- The swipe-hint and caught-up telemetry, if any, is removed with those features.

### 8.11 Constants, motion registry and delivery

- Named constants (no magic numbers in components): `STORIES_TAP_MAX_MS = 220`, `STORIES_HOLD_MS = 220`, `STORIES_AXIS_LOCK_PT = 8`, `STORIES_PREV_ZONE = 1/3`, `CUBE_COMMIT_FRACTION = 0.25`, `CUBE_FLICK_PT_S = 450`, `CUBE_PERSPECTIVE = 1100`, `CUBE_DIM_MAX = 0.6`, `CUBE_EDGE_RESIST = 0.25`, `CUBE_EDGE_MAX = 0.18`, `CHROME_FADE_MS = 150` (hold, open settle, dismiss commit and close; 0 under Reduce Motion), `STORIES_SEGMENT_WINDOW = 10`, `STORIES_SEGMENT_LEAD = 4`, `REEL_LOAD_MORE_THRESHOLD = 5`, `REEL_WATCHED_MS = 1000` (`lib/highlight/reel-seen.ts`), `ERROR_SKIP_MS = 1500`, `LOAD_RETRY_MS = [2000, 5000]`; transitions: `DISMISS_COMMIT_PT = 130`, `DISMISS_FLICK_PT_S = 500`, `DISMISS_FLICK_MIN_PT = 20`, `DISMISS_SCALE_RANGE = 0.34`, `DISMISS_DISTANCE_PT = 700`, `DISMISS_UP_RESIST = 0.15`, `DISMISS_MAX_RADIUS = 8`, `FALLBACK_CLOSE_MS = 200`, `FALLBACK_OPEN_MS = 200`, `FALLBACK_CLOSE_SCALE = 0.92`, `REDUCED_MOTION_FADE_MS = 200`, and the spring configs above.
- **Motion Rule:** the cube (Reactive), the chrome fade on hold (Reactive), the zoom open and close (Moment, on a real navigation) and the swipe-down dismiss (Reactive) are added to the DESIGN.md Motion registry and its design-system mirror, each with its Reduce Motion state from 8.7. No haptics (none of these is a confirmation).
- **Delivery: OTA.** Verified 2026-12-09 in `apps/mobile/package.json`: `react-native-gesture-handler` `~2.28.0` (`GestureHandlerRootView` already wraps the app in `app/_layout.tsx:125`), `react-native-reanimated` `~4.1.1` with `react-native-worklets` 0.5.1 and the Reanimated babel plugin already configured, `expo-video` `~3.0.16` (with `surfaceType` and `playToEnd`), `expo-image` `~3.0.11` (`loadAsync`), `react-native-svg`. `transparentModal` presentation, `measureInWindow`, `BackHandler` and `AccessibilityInfo` are JS APIs over modules already linked. Nothing here adds or bumps a native dependency or touches `app.json`, `babel.config.js` or `metro.config.js`, so this ships as an OTA on runtime 1.1 (and 1.0 if a 1.0 release branch is cut). Re-check with ship-mobile at release: if any slice adds or bumps a dependency, it becomes a TestFlight build.

## 9. Profile cleanup

`app/(app)/(tabs)/profile/index.tsx` loses the Recent Matches block, `HighlightsRow`, `FilmRoomPreview`, `useMatchLibraryFirstPage`, `useMyHighlights` and `useRefetchOnUploadSettled`, and the pull to refresh only re-reads the profile. `ProfileSkeleton` drops its Recent Matches rows. Kept, in order: `ProfileHeader`, Share profile, invite actions, `ProfileQuickStats`, View Detailed Stats, `AccountSection`, the beta and version footer. No "View all matches" link (PM1).

Deleted when unreferenced: `components/profile/film-room-preview.tsx`, `components/profile/highlights-row.tsx`, `components/profile/highlight-tile.tsx` (unless `ReelTile` reuses it), `components/profile/history-row-action.tsx` (if no other importer). The `profile_row_tapped` funnel step stays in the DB enum for history but loses its emitter.

The zero-match Profile reframing in `jits-r75.2` (kill the "0%" win rate) is unaffected; it touches `ProfileQuickStats`, which stays.

## 10. Low-data, empty and celebration states

The owner's rule: a thin history is never a sad screen. Every state below either shows what exists with pride or shows what is coming with a single clear next action. All copy follows the deck conventions: sentence case source strings, no em dashes, no exclamation marks, no emoji.

### 10.1 State definitions (and what data they need)

| State | Definition | Data | Client-only? |
|---|---|---|---|
| Zero | Library first page loaded, `items.length === 0`, no error, no filter. | Library | Yes |
| Low data | 1 to 3 matches total (`!hasMore` and `items.length <= 3`). | Library | Yes |
| No reels yet | Clips on, `get_my_highlights` returned no items and no `in_flight`. | Highlights | Yes |
| No film on a match | `pickCardMedia` finds no poster. | Library | Yes |
| Reel building | B2 `in_flight` entry (Home and Matches), or library phase `building` / `waiting_for_angle` for a recent match (Matches fallback). | B2 or phases | B2 is backend; fallback is client-only |
| Milestone | First match, first win, first highlight (10.6). | Stats, library, highlights | Yes (device-local seen store) |
| Clips off | `clips_enabled === false`. | Highlights | Yes |
| Offline / error | Read failed. | n/a | Yes |

### 10.2 Zero matches (brand new athlete)

**Matches tab.** The feed area is replaced by a "first match" hero:
- A **ghost match card**: the MatchFeedCard silhouette (16:9 dashed outline, the viewer's own photo or monogram on the left half and a dashed "?" opponent slot on the right), caption C-Z1.
- Above it, in the carousel slot, a **ghost 9:16 reel tile** with C-Z2 ("Your first highlight lands here") plus two more faint ghost tiles fading to the right, so the row reads as a shelf waiting to be filled.
- A progress line C-Z3 ("0 of 1 matches to your first highlight") with a 1-step progress bar at 0.
- Primary CTA C-Z4 ("Find a match in the Arena"), Signal Red, the screen's one red CTA. It switches to the Arena tab. When the athlete is offline in the Arena, the Arena's own one-tap go-live is right there; this CTA does not go live on their behalf.
- **Secondary action: challenge invite** (owner R2-5, PM13). A secondary text button C-Z7 (`Challenge a friend`, icon `QrCode` or `UserPlus`, never red) under the red CTA. It pushes `/invite?from=matches`, the shipped challenge invite screen `app/(app)/invite/index.tsx` (jr_be spec 016 M2): it creates one single-use challenge invite and shows its QR, the short code, the Share row, the live waiting state, Withdraw, and the open challenges list. This is the same screen Home's `InviteHomeCard` opens with `from=home`; it is not `/invite/join` (the training-partner join invite behind Profile's "Invite a training partner" row). The `matches` entry point needs B5 (`jr_be-gpz`): add `"matches"` to `InviteEntryPoint` (`packages/shared/src/api/invites.ts`) and to `ENTRY_POINTS` in `invite/index.tsx` in the same OTA, after B5 is on prod (an unknown entry point makes `create_invite` raise `invalid_entry_point`).
- **Flag gate and fallback.** C-Z7 shows only when `invites_enabled` is true. When it is false, the secondary action is the practice link C-Z5 (`Try a practice match`), which opens the practice route exactly as the Home practice offer does, shown whenever `shouldOfferPracticeMatch` is true. So the zero state always has a secondary action when either path is available, and never shows both. `useInvitesEnabled` (`lib/invites/use-invites-enabled.ts`) is fail-closed (false until a read succeeds) and does not say whether the flag is known, so `jits-a4fw.9` adds an additive sibling hook `useInvitesFlagState(): { enabled: boolean; known: boolean }` over the same cache; while `known` is false the secondary slot renders nothing (no practice-to-invite flash). Note: the round-2 brief describes `invites_enabled` as false on prod, while jits_web `CLAUDE.md` records it as turned on since 2026-10-05. Either way the flag is server-tunable, so both branches ship and are tested.
- The same rule applies to the clips-off zero state (board `P-MT-16`): C-Z7 when invites are on, else C-Z5.
- Helper C-Z6 explains recording in one line.

**Home.** Home's existing practice offer card and `InviteHomeCard` are unchanged (the invite card already appears when there is no practice offer and no active match, so Home needs no new invite entry). The Highlights carousel shows: one `cta` tile (C-HZ1 "Get your first highlight", icon `Swords`, secondary style) that switches to the Arena tab, followed by one `ghost` tile (C-Z2). Never red: Home's red CTA stays with the practice offer or Resume.

### 10.3 Low data (1 to 3 matches)

**Matches tab.**
- The existing cards render normally.
- Under the last card, a **"next match" ghost card** (dashed 16:9 outline, caption C-L1 "Your next match goes here", text button C-L2 "Find a match" to the Arena tab). Shown only while `!hasMore` and `items.length <= 3`, and only with no filter applied.
- The oldest match ever (`!hasMore`, last item) carries a mono `FIRST MATCH` tag in its meta row (C-L3), and the athlete's first win (oldest `win` when `!hasMore`) carries `FIRST WIN` (C-L4). Celebrating what exists is cheap and permanent.
- Carousel with no reels: one `ghost` tile with C-L5 ("Record your next match to get a highlight") and C-L6 helper ("Turn on Record from my phone at face-off"), then two faint ghosts.
- Carousel with 1 to 2 ready reels (owner confirmed, Q7, 2026-10-06): the carousel appends one C-L5 ghost tile after the last reel, so a short shelf still points at the next action. With 3 or more reels no ghost is appended.

**Matches without film** (any history size): a card whose match has **no video rows at all** (`videos.length === 0`) shows a small caption under the monogram pair, C-L7 ("No film for this one"). A card that has video rows but reads the deck's `No film` phase shows the deck badge string (`CARD_BADGE.noFilm`) and no C-L7, so the two never stack. The first C-L7 card in the loaded list (and only that one) adds the helper C-L6 so the tip is taught once, not on every card; that card helper is suppressed entirely while the carousel on the same screen is showing C-L6 (no reels yet), so the tip never appears twice on one screen.

**Home** with matches but no reels: the Highlights carousel shows a `cta` tile C-L2 ("Find a match") to the Arena tab, then a `ghost` tile C-L5 (CTA first, as in 10.2).

### 10.4 Filter with no results, offline and error, loading

- Filter with no results: carried Film Room panels (C-F1, C-F2). The carousel stays visible above (filters never touch it).
- Offline or error with nothing cached: Matches shows the error panel C-E1 with Try again; Home hides the carousel (a failed quiet discovery read never shows an error on Home, as today).
- Error with cached content: content stays; Matches toasts C-E2; Home stays quiet.
- Loading: skeletons as in 6.4; the Home carousel shows 3 skeleton tiles while the first read is in flight, never a blank gap that pops.

### 10.5 In-flight as anticipation

A `building` tile replaces the dead wait with a reveal:
- The tile shows the match's poster (or the monogram pair) under a dark scrim, an animated shimmer sweep, and a two-step line taken from the deck's reel copy (section 5): step 1 C-B1 ("Finding your best moments") while the reel is `planning` or `waiting`, step 2 C-B2 ("Cutting your highlight") while `rendering`, each with the step counter C-B5 (`Step 1 of 2` / `Step 2 of 2`). The tile's accessibility label is C-B6. A `waiting` reel with a known deadline shows C-B3 (`Waiting {mm:ss}`, the deck's countdown, server-clock based).
- Under the tile: C-B4 ("Usually 1 to 3 minutes").
- Tapping a building tile opens match detail on its Film status plate (the one source of truth, deck convention 9), never the viewer.
- When the reel lands while the screen is visible (the next read returns it as ready), the tile cross-fades from building to ready with the unseen ring, a single ring pulse (`moment.reelRingPulse`) and a success haptic (`Haptics.notificationAsync(Success)`). This is the reveal.

### 10.6 Milestones and celebration

Milestones, phase 1 (PM8):

| Milestone | Trigger (client-derived) | Where it shows | Copy |
|---|---|---|---|
| `first_match` | Total matches becomes 1: stats `wins + losses + draws === 1`, and the newest library item completed within the last 7 days. | Matches tab, on the first card | C-C1 |
| `first_win` | Stats `wins === 1`, and the newest win in the library completed within the last 7 days. | Matches tab, on that card | C-C2 |
| `first_highlight` | `get_my_highlights` first page returns exactly one item (limit 10, so the athlete has exactly one reel), and it is unseen. | Home Highlights carousel, else Matches carousel, whichever the athlete opens first | C-C3 |

Celebration, once per milestone:
- A light burst: 12 to 16 Reanimated confetti particles in brand colours from the celebrated card or tile, under 1.2 s, no sound; a success haptic; a one-line banner above the card or lane with the copy, which fades after 4 s or on tap.
- **Loss exception** (design review ruling 2026-10-06): when the celebrated match is a loss (only possible for `first_match`), there is **no haptic**, and the confetti uses ink-only pieces (`ink`, `ink-2`, `ink-3`; no red, no gain green). The banner copy is unchanged.
- **First match that is also the first win:** show only the First win banner (C-C2) and burst, and mark both `first_match` and `first_win` seen in `milestones:v1:<athleteId>` in the same write. The permanent `FIRST MATCH` and `FIRST WIN` meta tags (10.3) both still show on that card.
- Under Reduce Motion: no particles and no pulse; the banner and haptic still show (except the loss exception: no haptic).
- **Fires once** per athlete per device, recorded in a new AsyncStorage store `milestones:v1:<athleteId>` (same module pattern as `lib/film-room/seen-store.ts`), written the moment the celebration starts so a crash mid-animation does not repeat it. The 7 day freshness guard stops a reinstall, a new phone or a returning athlete from celebrating an old first win. A milestone that fires on Home is marked and does not also fire on Matches.
- Never fires during an active Arena match or over a modal; it waits for the next time the surface is focused.

### 10.7 Clips off (and future sources off)

- `clips_enabled === false`: the Home Highlights carousel and the Matches carousel are hidden entirely (not shown empty, and no ghost promising a highlight that cannot be made). Home still looks alive through its other blocks; the Matches tab still has its feed or its zero / low-data hero, with the highlight copy swapped for the film copy: C-Z2b "Your first match lands here" replaces C-Z2, C-Z3 is omitted, and the zero-state helper C-Z6 (which promises a highlight) is replaced by C-L6.
- With clips on and every future source off (phase 1 always), the Home carousel holds only the athlete's own items, which by 10.2 to 10.5 always has at least one real, building, ghost or CTA tile. Home never renders an empty row.

### 10.8 Analytics for empty-state CTAs

See section 13: every CTA in this section and every milestone shown emits one funnel event.

## 11. Copy strings

All strings are final source strings (sentence case; tags render in mono caps by style). No em dashes, no exclamation marks, no emoji. `{opp}` is the opponent short name, `{pct}` a whole percent, `{mm:ss}` the deck countdown. The term in-app is "highlight" (`TERM_APP`).

| Id | Where | String |
|---|---|---|
| C-T1 | Tab label | `Matches` |
| C-M1 | Matches header | `Matches` |
| C-M2 | Matches carousel lane title | `Your highlights` |
| C-HM1 | RETIRED (round 2, R2-1) | ~~`Your reels`~~: must not appear anywhere in the app |
| C-HM3 | Home carousel title | `Highlights` |
| C-HM2 | See all tile | `See all` |
| C-M10 | a11y, media tap (playable) | `Play match vs {opp}` |
| C-M11 | a11y, meta tap | `Open match vs {opp}` |
| C-M12 | a11y, ready tile | `Watch your highlight vs {opp}` (`, unwatched` appended when unseen) |
| C-M13 | Meta, disputed | `DISPUTED` |
| C-M14 | Meta, delta unknown | `Pending` |
| C-Z1 | Zero, ghost match card | `Your first match will show up here` |
| C-Z2 | Ghost reel tile | `Your first highlight lands here` |
| C-Z2b | Ghost card, clips off | `Your first match lands here` |
| C-Z3 | Zero, progress | `0 of 1 matches to your first highlight` |
| C-Z4 | Zero, primary CTA | `Find a match in the Arena` |
| C-Z5 | Zero, secondary, only when `invites_enabled` is false (10.2) | `Try a practice match` |
| C-Z7 | Zero, secondary, when `invites_enabled` is true (10.2, PM13) | `Challenge a friend` (a11y: `Challenge a friend to a match. Opens an invite with a QR code and link.`) |
| C-Z6 | Zero, helper (clips on) | `Turn on Record from my phone at face-off and we cut your best moments into a highlight.` With clips off, C-L6 is shown instead (10.7). |
| C-HZ1 | Home zero, CTA tile | `Get your first highlight` |
| C-L1 | Low data, next match ghost | `Your next match goes here` |
| C-L2 | Low data, CTA | `Find a match` |
| C-L3 | Meta tag | `FIRST MATCH` |
| C-L4 | Meta tag | `FIRST WIN` |
| C-L5 | No reels ghost tile | `Record your next match to get a highlight` |
| C-L6 | Recording helper | `Turn on Record from my phone at face-off.` |
| C-L7 | No film caption (cards with no video rows only) | `No film for this one` |
| C-B1 | Building step 1 | `Finding your best moments` |
| C-B2 | Building step 2 | `Cutting your highlight` |
| C-B3 | Building, waiting | `Waiting {mm:ss}` (at 0:00: `Any second now`) |
| C-B4 | Building helper | `Usually 1 to 3 minutes` |
| C-B5 | Building step counter | `Step {n} of 2` (`Step 1 of 2` while C-B1, `Step 2 of 2` while C-B2) |
| C-B6 | a11y, building tile | `Your highlight vs {opp} is being made. {step line}. Opens the match.` (`{step line}` is C-B1, C-B2 or C-B3 as shown) |
| C-V1 | Viewer swipe hint | `Swipe up for the next one` (retired 2026-12-09, Flat Stories has no hint) |
| C-V2 | Viewer, swipe past the last reel | `You're all caught up` (retired 2026-12-09, the viewer closes at the true end) |
| C-V3 | a11y, mute toggle | `Mute` / `Unmute` |
| C-V4 | a11y, close | `Close` |
| C-V5 | Viewer, non-participant on a non-own reel (8.6) | `View profile` (removed 2026-10-14, replaced by the tappable `@handle`; see the 8.6 note) |
| C-V6 | Viewer rail label under the share plate (8.2) | `Share` |
| C-V7 | Viewer rail label under the save plate (8.2) | `Save` |
| C-V8 | Viewer rail label under the improve plate (8.2) | `Improve` |
| C-V9 | Viewer rail label for the permission-denied Open Settings fallback (8.2) | `Settings` |
| C-V10 | Viewer, a reel that cannot play, shown 1.5 s before skipping (8.3) | `Couldn't play this one` |
| C-V11 | a11y, the video area (8.7) | `Reel {n} of {total}, {subject line}` (`{total}` gets `+` while more may load) |
| C-V12 | a11y action (8.7) | `Next reel` |
| C-V13 | a11y action (8.7) | `Previous reel` |
| C-V14 | a11y action (8.7) | `Pause` / `Play` |
| C-V15 | a11y announcement, a reel ended with a screen reader on (8.7) | `Reel ended` |
| C-S1 | Source chip, `friend` (future; built and tested now) | `FRIEND` (a11y `, from a friend`) |
| C-S2 | Source chip, `local` (future; built and tested now) | `NEARBY` (a11y `, nearby`) |
| C-S3 | Source chip, `elo` (future; built and tested now) | `ELO RATED` (a11y `, from ELO RATED`) |
| C-C1 | Milestone first match | `First match in the books` |
| C-C2 | Milestone first win | `First win. That one counts.` |
| C-C3 | Milestone first highlight | `Your first highlight is ready` |
| C-E1 | Error panel | title `COULDN'T LOAD YOUR MATCHES`, body `Check your connection and try again.`, action `Try again` (carried) |
| C-E2 | Error toast, cached | `Couldn't refresh your matches` |
| C-E3 | Load more failed | carried `ListFooter` string `COULDN'T LOAD MORE. TAP TO RETRY`; the whole row is tappable and retries (no separate button) |
| C-F1 | Filter empty, more pages | carried: `NO MATCHES FOR THIS FILTER YET` / `Older matches have not loaded yet.` / `Search older matches` |
| C-F2 | Filter empty | carried: `NO MATCHES FOR THIS FILTER` / `Try another result or opponent.` / `Show all` |
| C-H1 | Help, footage answer | `You own your match footage. Your recorded matches are in the Matches tab, where you can watch them back. Server-side retention on the free tier may be limited; access to your own data is not.` |

Badge strings (`New`, `Breakdown ready`, `Building highlight`, `Waiting {mm:ss}`, `Uploading`, `No film`, `Upload paused`, `Didn't upload`, `Uploading {pct}%`) are not redefined here: they come from `lib/video/video-status-copy.ts` (`CARD_BADGE`, `PHASE_TAG`) per the Oct 4 deck so every surface says the same thing (deck contradiction rule 2).

## 12. Data contracts

### 12.1 Client reads (unchanged RPCs)

| Surface | RPC / call | Notes |
|---|---|---|
| Matches feed | `get_my_match_library(p_limit, p_before, p_before_id)` via `getMyMatchLibrary` / `useMatchLibrary` | Keyset `(completed_at, match_id)`, already tie-safe. Includes completed and disputed matches, with or without video. |
| Card badges | `get_match_video_status` via `useFilmRoomPhases` | Newest 6 matches in 48 h, backoff polling, shared cache. |
| Record strip | `useProfileData` history + `athletes.current_elo` | As the Film Room. |
| Reels (both surfaces) | `get_my_highlights` via `readMyHighlights` | Participant-scoped, clips-flag gated, one item per match while the multi-angle gate is on (jr_be-1qz.15, `20261006200400`). |
| Viewer | `get_highlight_detail`, `mark_highlight_seen` | Unchanged. |
| Milestones | `get_athlete_stats` (via `useProfileData` / dashboard summary), library, highlights | No new read. |

### 12.2 Backend changes (jr_be)

All five are additive, keep participant scope, keep `SECURITY DEFINER` + `auth_athlete_id()`, and ship as migrations applied to prod by hand before the OTA that depends on them (jr_be CLAUDE.md "Prod migrations are applied by hand").

**B1 (required, P1). `get_my_highlights` keyset tiebreak.**

```sql
public.get_my_highlights(
  p_limit       INTEGER     DEFAULT 20,
  p_before      TIMESTAMPTZ DEFAULT NULL,
  p_unseen_only BOOLEAN     DEFAULT false,
  p_before_id   UUID        DEFAULT NULL   -- new
) RETURNS JSONB
```

- When `p_before_id` is not null: keyset `(d.live_ready_at, d.id) < (p_before, p_before_id)`. When null: today's `d.live_ready_at < p_before` (back compatible). The final `ORDER BY d.live_ready_at DESC, d.id DESC` already exists.
- New additive top-level keys `next_before` (the last item's `live_ready_at`) and `next_before_id` (its id), both null when fewer than `v_limit` items were returned. Note the item key `ready_at` must equal `live_ready_at` for the cursor to be usable client side; if it is not, the client must use `next_before` only.
- Drop the 3-argument function before creating the 4-argument one (a second overload makes PostgREST named-argument calls ambiguous), re-apply the `REVOKE ... FROM PUBLIC, anon` / `GRANT ... TO authenticated`, and update the function COMMENT.
- pgTAP: three reels sharing one `live_ready_at`, page size 2: page 1 plus page 2 equals all three with no duplicate and no gap; legacy 3-argument named call still works; `p_unseen_only` combined with the cursor; cursor keys null on the last page; clips off still returns `items: []`.

**B2 (recommended, P2). In-flight reels on the first page.**

- Additive top-level key `in_flight` on `get_my_highlights`, filled only when `p_before IS NULL` and `p_unseen_only` is false, else `[]`; `[]` when clips are off.
- At most 3 entries, newest first, for the caller's matches completed in the last 48 h whose caller reel state (the same derivation `get_highlight_progress` returns as `reel_state`, factored into a shared helper if needed) is `waiting`, `planning` or `rendering`. Each entry: `match_id`, `match_video_id` (any visible angle of the match, for match detail's Film status), `reel_state`, `wait_deadline_at` (null unless waiting), `server_now`, `opponent_name`, `played_at`, `poster_path` (storage key of the elected primary or first poster, nullable).
- Why: it lets Home draw the anticipation tile from the call it already makes, instead of a library page plus up to six status reads. If B2 slips, Home shows no building tiles and the Matches tab derives them from library phases (12.3); nothing else changes.
- pgTAP: an athlete with a rendering reel sees one entry; a ready reel never appears in `in_flight`; another athlete's match never appears; non-first pages and `p_unseen_only` return `[]`; a match older than 48 h is excluded.

**B3 (recommended, P2). Elected primary angle in the library.**

- `get_my_match_library` adds a per-video key `is_primary` (boolean): true only when the match has an elected primary and this row is it (per `20261005100000`, `match_videos.primary_video_id = match_videos.id`), else false. Nothing else changes.
- Works before the election is switched on (jr_be-1qz.10 is built dark): every row reads false and the client falls back deterministically (6.3). When the election runs, cards start using the elected angle and poster with no client release.
- pgTAP: a match with an elected primary marks exactly one video; a match with no election marks none; the key is present on every video object.
- Related: `jr_be-ou8` (Film Room `highlight_count` should follow the playable-version model) touches the same RPC; whoever lands second rebases. The Matches card does not display `highlight_count` in phase 1.

**B4 (recommended, P3). Two new funnel steps.**

- Add `matches_reel_tapped` and `viewer_swiped` to the `video_highlight_share_events.step` CHECK and to `log_highlight_share_event`'s accepted set; mirror them in `HIGHLIGHT_SHARE_STEPS` (`packages/shared/src/constants/highlights.ts`) in the same client release. `docs/highlight-reels-alpha-metrics.sql` gains the carousel and swipe funnel queries.
- Until B4 is in prod, the client's events for these steps are rejected server side and swallowed by the fire-and-forget wrapper: harmless, but the data is lost, so apply B4 before the OTA.
- pgTAP: both steps accepted; an unknown step still rejected; the 300 per hour limit unchanged.

**B5 (required for C-Z7, P2; round 2). Invite entry point `matches`.** Bead `jr_be-gpz`.

- Add `'matches'` to the `invites.entry_point` CHECK (`20261001100000_invites_schema.sql`) and to `create_invite`'s `p_entry_point` allowlist (`20261001100100_invites_rpcs.sql`, which raises `invalid_entry_point` for anything else). Nothing else changes.
- Required, not merely recommended: the client sends `p_entry_point = 'matches'` from the zero-state CTA, and without B5 the invite screen cannot create the challenge. Apply before the OTA (backend first, section 15). The release gate (`jits-a4fw.10`) checks it on prod.
- pgTAP: `matches` accepted and stored; an unknown entry point still rejected; existing entry points unchanged.

### 12.3 Client contract changes (`packages/shared`)

- `getMyHighlights(supabase, { limit, before, beforeId, unseenOnly })`: sends `p_before_id` only when `beforeId` is set, and on a PostgREST "function not found" error for a call that sent it, retries once without it (a backend without B1). Returns `nextBefore`, `nextBeforeId` (null when absent) and `inFlight: InFlightReel[]` (`[]` when the key is absent, i.e. a backend without B2).
- `MatchLibraryVideo` gains `is_primary: boolean` (false when the key is absent).
- `InviteEntryPoint` gains `"matches"` (B5), and `app/(app)/invite/index.tsx` `ENTRY_POINTS` with it.
- `ReelItem` (`apps/mobile/lib/highlight/reel-types.ts`) gains `viewerIsParticipant: boolean` and `subjectAthleteId: string | null` (8.6); `ownReelItem` fills them (`true`, the caller's athlete id). The client file is the contract; future source RPCs must supply both.
- `HIGHLIGHT_SHARE_SOURCES` gains `"matches"`; `lib/highlight/discovery.ts` `SOURCES` gains `"matches"` so `parseHighlightSource` accepts it.
- Matches-tab fallback for building tiles without B2: for each of the newest six library items whose `useFilmRoomPhases` phase is `building` or `waiting_for_angle` and whose viewer reel state is not final, a `building` tile (reel state mapped: `waiting_for_angle` to `waiting`, `building` to `rendering` unless the viewer's reel reads `planning`).

## 13. Analytics

The repo has two telemetry channels and no general analytics sink:

1. **Highlight funnel** (`log_highlight_share_event`, server table `video_highlight_share_events`, spec 015 16.3.6), keyed by highlight id, via `logHighlightEvent` (`lib/highlight/highlight-event.ts`), which adds device keys.
2. **Sentry funnel telemetry** (`captureMessage` events with tags, scrubbed by `scrubTelemetryUser`, the pattern in `lib/video/playback-telemetry.ts` and `upload-telemetry.ts`) for anything not keyed by a highlight.

Events:

| Event | Channel | When | Detail / tags |
|---|---|---|---|
| `home_card_tapped` (existing step) | Highlight funnel | Home Highlights carousel `ready` tile tapped | `source: "home"`, `surface: "carousel"`, `position`, `unseen`, `reel_source` (`own` in phase 1) |
| `matches_reel_tapped` (B4) | Highlight funnel | Matches carousel `ready` tile tapped | `source: "matches"`, `position`, `unseen` |
| `viewer_opened` (existing) | Highlight funnel | Each own reel shown (once per reel per viewer session), both modes | `source`, `swiped: true` for every reel after the first, `layout: "stories"` (was `"fullscreen"` before 2026-12-09), `method: "open" | "tap" | "swipe" | "auto"` |
| `viewer_swiped` (B4) | Highlight funnel | Each landing on a new own reel, by tap, cube swipe or auto-advance | `source`, `direction: "next" | "previous"`, `index`, `first_frame_ms` (nullable), `prefetched`, `method: "tap" | "swipe" | "auto"`, `layout: "stories"` |
| `reels.viewer_closed` (2026-12-09) | Sentry funnel | Once per viewer session | tags `lane`, `reason`, `transition`; extras `reels_viewed`, `reels_watched`, `public_viewed`, `max_index` (8.10) |
| `reels.viewer_error_skip` (2026-12-09) | Sentry funnel | A reel skipped because it could not play | tags `lane`, `kind`, `reason` (8.10) |
| `matches.empty_cta` | Sentry funnel | Any CTA in section 10 tapped | tags `surface: "matches" | "home"`, `state: "zero" | "low_data" | "no_reels"`, `cta: "arena" | "practice" | "invite"` (`invite` is C-Z7; the invite itself is also attributed server side by `invites.entry_point = 'matches'`, B5) |
| `matches.milestone_shown` | Sentry funnel | A celebration starts | tag `milestone: "first_match" | "first_win" | "first_highlight"` |
| `matches.tab_opened` | Sentry breadcrumb only | Matches tab focused | tag `entry: "tab" | "redirect" | "see_all"` (a breadcrumb, not an event, to keep volume low) |

`home_card_dismissed` and `profile_row_tapped` lose their emitters (the card and the row are removed); both stay in the DB enum for historical queries.

## 14. Performance and accessibility

- The viewer keeps a pool of exactly three `expo-video` players (previous, current, next) and only the current one plays (8.3); performance budget in 8.8; accessibility of the stories gestures in 8.7. The feed has no inline autoplay in phase 1 (posters only).
- Posters are signed in one batch per library page (existing) and per highlights page (new batch call); never one signing call per tile.
- `MatchFeedCard` and `ReelTile` are memoised with stable props (as `LibraryPoster` is today); the feed `FlatList` uses `getItemLayout` for fixed-height cards where possible and `removeClippedSubviews` on Android.
- Every control is at least 44 pt (deck 10). VoiceOver reads the badge, then `vs {opp}`, outcome word, delta, date for the meta target. The carousel is an `accessibilityRole="list"` with each tile a button. Reduce Motion disables pulses, shimmer sweeps and confetti.
- Dark mode first, light mode supported, real tokens from `apps/mobile/lib/tokens.ts`, NativeWind rem = 14 px on native.

## 15. Rollout

- **Client: OTA.** Everything here is JS/TS under `apps/mobile` and `packages/shared`. Every native module it uses (`expo-video`, `expo-image` including `blurRadius`, `react-native-reanimated`, `react-native-gesture-handler`, `expo-haptics`, `@react-native-async-storage/async-storage`, `lucide-react-native` over the linked `react-native-svg`) is already in build 25 / runtime 0.5.0 (the current TestFlight build; OTAs published from `main` reach 0.5.0 installs only, so 0.4.0 installs never receive this release). No `app.json` / `app.config` change, no native dependency added, no version bump. Ship with the `ship-mobile` skill on the OTA path. If an implementer finds they need a native dependency, stop and escalate: that changes the release to a TestFlight build (jits_web CLAUDE.md "Mobile deploy").
- **Backend first.** Apply B1, then B2, B3, B4, B5 to prod by hand (`supabase migration list --linked`, `supabase db push --linked --dry-run` listing only the intended files, `supabase db push --linked`) before publishing the OTA. The client tolerates the absence of B1 to B4 (12.3), so a backend slip degrades gracefully rather than breaking. B5 is the exception: without it C-Z7 fails, so it is a hard precondition of the OTA.
- **No feature flag.** The tab change is structural and the owner approved it; a flag would mean keeping both the Film Room and the tab alive. The existing `highlight_clips_enabled` flag still gates every reel surface (10.7).
- **Order inside the OTA:** the tab, feed, Profile cleanup and Film Room redirect ship together, so there is never a build where history has no entry point.
- **After release:** `/canvas-sync` (section 19).

## 16. Test plan

jits_web (`npm run typecheck` and `npm run test` across workspaces; the husky pre-commit runs both; the mobile quality gate also needs `npx expo export` to bundle cleanly):

- `lib/matches/card-media.test.ts`: primary wins when playable; viewer's own when no primary; server order otherwise; nothing playable gives no play target but a poster; deterministic across calls; crop rule landscape, square, portrait, unknown.
- `components/matches/match-feed-card.test.tsx`: renders badge from each `CardStatus` kind with the deck string; no duration and no play glyph when nothing is playable; media tap pushes `videoHref`, meta tap pushes `matchDetailHref`; disputed and pending delta strings; fallback art with C-L7; `FIRST MATCH` / `FIRST WIN` tags; draw and zero delta render neutral (`ink-2`), never amber; duration via `formatDuration` (`252` -> `4:12`); the meta chevron is not a separate accessible control; C-L7 only with no video rows.
- `components/reels/reel-carousel.test.tsx` and `reel-tile.test.tsx`: every tile kind renders and labels; a `ready` tile with an own item shows no source chip and the `vs {opp}` caption; fixture items with `source` `friend`, `local` and `elo` (and `isOwn: false`) show `FRIEND`, `NEARBY`, `ELO RATED` with the subject caption and the chip text in the a11y label; the chip never uses Signal Red or gain/loss tokens; unseen ring present only when unseen; renders nothing with no tiles; `see_all` routes to the Matches tab; ring never uses the Signal Red token (extend `color-semantics-guard.test.ts`).
- `lib/reels/use-reel-lane.test.tsx`: ordering (building, unseen, seen); clips off yields no tiles; B2 absent falls back; B1 cursor pagination; `markSeenLocally`; poster re-sign rule.
- `packages/shared` `highlight-share` tests: `beforeId` sent only when set; retry without `p_before_id` on function-not-found; `inFlight` and cursor parsing with keys present and absent; `is_primary` default false in the library parser.
- `screens/matches.test.tsx`: zero state secondary action: invites on shows C-Z7 and pushes `/invite?from=matches`, invites off shows C-Z5 (when `shouldOfferPracticeMatch`), flag unknown shows neither, never both; the same on the clips-off zero state; C-Z7 emits `matches.empty_cta` with `cta: "invite"`; zero, low-data, filter-empty, error, error-with-cache, loading skeleton, load-more failure, pull to refresh refreshes all three sources.
- `screens/home.test.tsx`: the Highlights carousel (title `Highlights`) replaces `NewHighlightCard`; the string `Your reels` is never rendered; Resume above the carousel; zero and no-reels tiles; clips off hides the carousel; never an empty row; `InviteHomeCard` behaviour unchanged.
- `screens/profile.test.tsx`: no Recent Matches, no highlights row, no Film Room preview, no matches link.
- `components/highlight-viewer/stories/*.test.tsx` and `lib/highlight/stories-math.test.ts` (replace `reel-pager.test.tsx` and the swipe-hint tests, 2026-12-09): opens at the tapped index; tap zones (right two thirds next, left third previous, restart on the first, controls never trigger a zone); 220 ms hold pauses and fades chrome, release resumes, a hold is never a tap; cube commit at 25% or 450 pt/s, spring back otherwise, rubber band on the first reel and toward next with no next face, upward drag ignored; `playToEnd` advances, players never loop; segment window math (10 segments, current fifth); three players re-used, next loaded, previous kept, `i + 2` signed and poster warmed, nothing further; load-more at 5 remaining and at open; the 25-reel, 2 s latency boundary run shows no loading state; end-of-list hold, retries and close; single-reel mode; mute persistence; sheets and background suspend; error skip with C-V10; watched rule (first frame of the tapped reel, 1 s, end, not under 1 s, not on error, once per session and render); `viewer_opened` and `viewer_swiped` details; screen reader actions, announcements and no auto-advance; Reduce Motion cross-fade.
- `components/highlight-viewer/transition/*.test.tsx`, `lib/highlight/viewer-transition-math.test.ts`, `reel-row-registry.test.ts`, `reel-seen.test.ts` (2026-12-09): zoom from the session rect; dismiss formula, commit and spring back; close scrolls the row to the current reel and flies into its rect; fade fallback without a tile; Android back; `reels.viewer_closed`; own and public marking, local sets, fail-safe on a missing RPC or key; Reduce Motion fades; the route renders the shell in lane and single-reel modes.
- `components/highlight-viewer/reel-page.test.tsx`: full-screen layout (video `cover`, close, mute, right rail, bottom meta, progress bar); a non-9:16 asset uses `contain` over the blurred poster; single-reel mode (no lane token, or an unknown token) renders the same full-screen page with no paging and no hint; the building, failed, replaced and not-found states render full-screen. Existing `highlight-route.test.tsx` and `single-reel-viewer.test.tsx` (formerly `viewer-screen.test.tsx`) are updated only where they assert the old inset layout; their entry-point, source and telemetry assertions stay as they are.
- `lib/highlight/reel-types.test.ts` and `components/highlight-viewer/viewer-actions.test.tsx` (ownership, 8.6): `canManageReel` is true only for `isOwn: true` (and false for a `source: "own"` fixture with `isOwn: false`, proving source is not used); with `isOwn: false` the rail renders no Share to Instagram, Share reel, Save to Photos or Improve this reel and no sheet can open; `viewerIsParticipant: true` shows Open match to match detail; `viewerIsParticipant: false` shows View profile (C-V5) to `athlete/[id]`; `ownReelItem` sets `viewerIsParticipant: true` and `subjectAthleteId`.
- `lib/milestones/milestone-store.test.ts`: fires once per athlete; freshness guard; a Home fire suppresses the Matches fire; Reduce Motion path; first match that is a loss: no haptic and ink-only confetti; first match that is also first win: only the First win banner, both keys written.
- `app/film-room-redirect.test.tsx`: the old route redirects to the Matches tab; a repo grep test (or lint) finds no remaining navigation to `/film-room` outside the redirect.
- `layout/tab-bar.test.tsx`: five tabs in order with the right labels and icons; labels fit at 375 pt (snapshot of computed widths or `numberOfLines` without truncation in the test renderer).

jr_be (`supabase test db`): new pgTAP files for B1 to B4 as listed in 12.2, plus the existing `063_get_my_match_library_test.sql` and highlight tests staying green, and pgTAP 073 (no direct `current_setting('app.settings.*')`).

Device QA (iOS simulator plus one physical iPhone against a local stack): portrait and landscape footage cards, the Flat Stories viewer with 25+ reels in a release build on an iPhone and a mid-range Android (60 fps cube, zoom and dismiss, first frame on screen when a transition settles, a page boundary crossed by taps with no loading state, no black frame, mute persisting across a restart, VoiceOver actions, Reduce Motion, background and foreground, a sheet suspending gestures), a single-reel open from a push, a reel landing while Home is visible (reveal), zero-match account, 2-match account, clips off, airplane mode.

## 17. Acceptance criteria

### 17.1 Navigation
1.1 The tab bar shows five tabs in this order with these labels: Home, Arena, Matches, Rankings, Profile; Matches uses the lucide `Film` icon.
1.2 Tapping Matches shows the Matches tab root with the shared `TabHeader` (Live Chip and bell present).
1.3 At 375 pt and 390 pt screen widths no tab label is truncated.
1.4 The Arena tab badge and live marks behave exactly as before.

### 17.2 Matches tab
2.1 The feed lists every completed and disputed match of the athlete, newest first, including matches with no film.
2.2 Scrolling to the end loads the next page with the `(completed_at, match_id)` cursor; no match is duplicated or skipped across pages.
2.3 Pull to refresh re-reads the library, the card phases and the reel lane.
2.4 Each card shows a 16:9 media area, at most one status badge, and a meta row with opponent, outcome letter, `deltaLabel` delta and `shortDate` date (`OCT 04`); a draw and a zero delta render neutral, never amber; the duration chip reads `m:ss` (`4:12`).
2.5 Badge choice follows the deck priority exactly; `Processing` never appears as a card badge.
2.6 Tapping the media of a card with a playable video opens `video/[id]` for the selected video; tapping the meta row, or the media of a card with nothing playable, opens `match-detail/[matchId]`.
2.7 The selected video is the elected primary when B3 marks one and it is playable, else the viewer's own playable video, else the first playable video in server order.
2.8 A portrait poster renders pillarboxed (contain over a blurred cover); a landscape poster renders cover; an unknown-size poster applies the rule after load.
2.9 No duration chip and no play glyph appear for a card whose selected video is not playable.
2.10 Filter chips and the Opponent picker filter the feed only; the carousel is unaffected.
2.11 The record strip renders the shipped `recordStrip` output, e.g. `21 MATCHES · 14W 6L 1D · 1487`.
2.12 Loading with no cache shows skeletons for the carousel and three feed cards.
2.13 With clips on and at least one reel, the Your highlights carousel shows the athlete's own reels; tapping one opens the swipe viewer at that reel.
2.14 The upload strip shows above the tab bar on the Matches tab during an upload, as on other tabs.
2.15 Opening a card (either target) clears its NEW badge.

### 17.3 Home
3.1 `NewHighlightCard` no longer renders anywhere; one carousel titled `Highlights` (C-HM3) renders at the top of Home's scroll content, below `ResumeMatchCard` when one is shown. The string `Your reels` appears nowhere in the app.
3.1a In phase 1 every tile in the Home carousel is the athlete's own (`source: "own"`) and shows no source chip; a non-own item (fixture) shows the `FRIEND` / `NEARBY` / `ELO RATED` chip in the same carousel, never in a second carousel.
3.2 Unseen reels show the ring, come before seen reels, and the first unseen tile pulses once per session for `moment.reelRingPulse` (600 ms) (not under Reduce Motion).
3.3 Watching a reel clears its ring on return and clears the bell's unread dot.
3.4 With more than 10 reels the carousel ends in a See all tile that switches to the Matches tab.
3.5 The unseen ring is a 2 px edge stroke in the `unseen-ring` token (alias of `ink`) with a 2 px gap; the colour guard asserts the ring resolves to `unseen-ring`, and neither the ring nor the CTA tiles ever use Signal Red.

### 17.4 Highlights viewer (Flat Stories, amended 2026-12-09)

The round-2 criteria 4.1 to 4.12 (vertical pager, swipe hint, caught-up caption, looping) are superseded by S1 to S41 below (git history at `018feb77` keeps them). The tag after each criterion names the slice that delivers it (20.5): `[1]` viewer core `jits-19w7.1`, `[2]` transitions, row and seen state `jits-19w7.2`, `[1+2]` both.

Navigation and gestures:

- S1 `[1]` Opening from a Home or Film carousel lands on the tapped reel; the lane's building, ghost, CTA, see-all and skeleton tiles are never stories.
- S2 `[1]` A tap (released within 220 ms, under 8 pt of movement) on the right two thirds goes to the next reel with a cut; on the left third it goes to the previous reel from its start; on the first reel it restarts the current reel. Taps on the bars, the top row, the rail, the `@handle` and the meta never trigger a zone.
- S3 `[1]` A touch held still for 220 ms pauses the video and the progress fill and fades all chrome to 0 over 150 ms; release resumes playback and fades the chrome back in over 150 ms; releasing a hold never counts as a tap. There is no tap-to-pause.
- S4 `[1]` A hold that moves 8 pt restores the chrome at once and becomes a drag on the locked axis.
- S5 `[1]` A horizontal drag turns the 3D cube with the finger (current and incoming faces about their shared edge, perspective 1100, dimming up to 60%), computed on the UI thread; playback and the timer pause during the drag.
- S6 `[1]` On release the cube commits when the finger's travel is past 25% of the width or the release velocity is above 450 pt/s in the drag direction (the incoming reel starts at 0), and otherwise springs back and resumes the current reel at the same position.
- S7 `[1]` Dragging toward a side with no face rubber-bands (25% of travel, at most 18% of the width) and always springs back: toward previous on the first reel, and toward next on the last loaded reel or while the next page is on its way (amended 2026-12-09, jits-19w7.3 B1), where the release then follows the end-of-list rule (close when truly out, otherwise hold and move on when the next reel lands). The current face never turns away over an empty void. An upward vertical drag does nothing.
- S8 `[1]` Players never loop; when a reel ends the viewer goes to the next reel with a cut. Auto-advance never fires while paused, held, dragging, dismissing, suspended by a sheet, backgrounded, or while a screen reader runs. It follows that auto-advance does not pause after the athlete's own reel: an own reel advances like any other (no special stop to share).

Layout:

- S9 `[1]` Segmented bars sit at the top inside the safe area, one per reel: earlier reels full, later reels empty, the current one filling smoothly with playback. With more than 10 loaded reels at most 10 segments show and the current one sits fifth from the left until the end of the list. The bars are hidden from accessibility.
- S10 `[1]` The top row is right-aligned: play/pause (amended 2026-12-11), mute, then Close at the top-right (44 pt each, labels `Play`/`Pause`, C-V3 and C-V4), and its left side is empty; the subject and source tag stay in the bottom meta; `reel-top-line.tsx` is deleted. The right rail, the meta, the `@handle`, the source tag and the "not yours" rule are unchanged. The swipe hint (C-V1), the caught-up caption (C-V2), the bottom progress bar, and the loading page are gone (the pause glyph returned for paused reels on 2026-12-11, see 8.2), and `reels:swipe-hint:v1` is never read or written.

Loading and preload:

- S11 `[1]` When a reel lands, the next reel is loaded into its pool slot (paused at 0, first frame decoded) and the previous one stays loaded; the reel after next is signed and its poster warmed; nothing beyond that is signed. At most three players and three `VideoView`s exist.
- S12 `[1]` The next lane page is requested when 5 or fewer loaded reels remain after the current one, and at open when the tapped reel is already within 5 of the end; pages are appended without duplicates and empty pages are skipped.
- S13 `[1]` With a 25-reel lane, page size 10 and an added 2 s read latency, tapping next once per second from reel 1 to reel 25 never shows a spinner or a loading state.
- S14 `[1]` The viewer closes at the end only when the lane is truly out (no next reel loaded and `loadMore` resolved `[]`, or no `loadMore`). If the next page is still in flight when a reel ends or a right tap asks for it, the current reel holds on its last frame with its segment full, with no spinner and no message, and moves on when the next reel arrives. A failed read is retried after 2 s and 5 s; a next request after the last retry failed closes the viewer.
- S15 `[1]` Single-reel mode (push, bell, match detail, summary, deep link, cold start) shows the same page with one segment and no cube; at the end it holds on the last frame; a right tap closes at any time and a left tap restarts. Its route, `source` and telemetry are unchanged.
- S16 `[1]` Sound is on by default; the mute choice persists in `reels:muted:v1` across reels, viewer sessions and restarts and applies to every pool player.
- S17 `[1]` Posters use one cache key helper in the tile, the viewer and the match-detail card, and the next two posters are warmed under that key, so the viewer never downloads a poster the tile already showed.
- S18 `[1]` The first render of the viewer and of every landing has its size and the poster; no frame of opening, landing or closing is blank or black.
- S19 `[1]` Only the current page runs the progress read and realtime subscription; neighbours use the cached read. A landing re-renders only the faces whose active state changed.

Suspension and errors:

- S20 `[1+2]` While any sheet or alert is open, playback and the timer pause and every viewer gesture is off, including the swipe-down dismiss (the viewer reports it through `onGesturesBlockedChange`); closing the sheet restores them and resumes the reel.
- S21 `[1]` Backgrounding pauses the reel; foregrounding resumes it at the same position (unless a sheet is open or the athlete is holding). No reel advances in the background.
- S22 `[1]` A reel that fails to play shows its poster with C-V10 `Couldn't play this one` for 1.5 s as a non-tappable on-media badge centred on the video area, outside the tap zones, announced as a polite live region, then advances (or closes at the true end); it is not marked watched; `reels.viewer_error_skip` is logged. In single-reel mode the existing full-screen error state with retry shows instead.

Telemetry:

- S23 `[1]` `viewer_opened` (own reels only) carries `layout: "stories"`, `swiped` and `method`; `viewer_swiped` is logged once per landing on an own reel by any means with `source`, `direction`, `index`, `first_frame_ms`, `prefetched`, `method` (`tap`, `swipe`, `auto`) and `layout`. Public reels are never logged to the own-only funnel. No backend change is needed for these.
- S24 `[2]` `reels.viewer_closed` is logged once per viewer session with `lane`, `reason`, `transition` and the counts in 8.10.

Open, close and the row:

- S25 `[2]` The highlight screen is a `transparentModal` with no native animation and no native swipe-back; the opening surface stays visible behind the zoom; Android back runs the viewer's close transition.
- S26 `[2]` Opening zooms the card out of the tapped tile's measured rect to full screen in about 300 ms while the backdrop fades in; the tile is hidden while the viewer is open; gestures are ignored and playback waits until the open settles; the chrome is hidden during the zoom and fades in over 150 ms when the open settles (instant under Reduce Motion); an open with no tile is a 200 ms fade in.
- S27 `[2]` A downward drag moves the card with the finger, scaling it to `1 - 0.34 * min(dy / 700, 1)`, rounding its corners up to 8 pt and fading the backdrop; upward movement is resisted at 15%; playback pauses during the drag.
- S28 `[2]` The dismiss commits when the drag passes 130 pt, or 500 pt/s downward with at least 20 pt; otherwise the card springs back and the reel resumes where it was. At the commit (and at the start of every close) the chrome fades out over 150 ms, so the card lands as a bare poster.
- S29 `[2]` Every close (swipe down, close button, end of list, Android back, accessibility escape) scrolls the opening row, without animation, so the current reel's tile is fully visible, then flies the card into that tile in about 300 ms; after closing, the row rests on the reel current at close and that tile is visible again. While a sheet or alert is open, Android back belongs to it and does not close the viewer.
- S30 `[2]` With no tile to return to (single-reel mode, deep link, a reel paged in beyond the row's tiles, an unmounted row) the card fades out while scaling to 0.92 over 200 ms; a cold-start close goes to Home.
- S31 `[2]` The carousels' snapping is unchanged (`snapToInterval` 112 on Home).

Seen state:

- S32 `[1+2]` The tapped reel counts as watched once its first frame shows (amended 2026-12-09; not at open); any reel counts after 1 s of cumulative playback while current, or at its end; a reel skipped in under 1 s or one that failed keeps its ring; each reel is marked at most once per viewer session and render (a regeneration landing while open is marked at its new version; the viewer emits `onReelWatched` `[1]`, the shell marks it `[2]`).
- S33 `[2]` An own reel is marked with `mark_highlight_seen` and the own lane's local set; another athlete's reel with `mark_public_highlight_seen` and the public lane's local set; in both cases the ring is gone when the athlete returns to the row, and the bell's unread dot stays own-only; the lanes and the bell re-read once per viewer session (after the close, only if an own mark was recorded), never per reel.
- S34 `[2]` Public items read `unseen` from the feed (a missing key reads as `false`); a function-not-found or a `highlight_not_found` (`P0001`) from `mark_public_highlight_seen` is swallowed silently (no Sentry, no toast) and the ring still clears for the session; a re-rendered reel shows its ring again (server). Home's ordering is unchanged.
- S35 `[2]` (jr_be, `jr_be-iirf`) `mark_public_highlight_seen` accepts only reels visible to the caller under the home feed rules, raises `highlight_not_found` otherwise (own reels included), is idempotent, keeps the higher version, and `get_public_highlights` / `get_public_highlight_detail` return `unseen` per caller; pgTAP green; applied on prod before the OTA that relies on it.

Accessibility and Reduce Motion:

- S36 `[1+2]` With VoiceOver the video area is one adjustable element labelled C-V11 (`Reel {n} of {total}, {subject line}`); swipe up and down go to the next and previous reel; custom actions C-V12 `Next reel`, C-V13 `Previous reel`, C-V14 `Pause` / `Play` and C-V4 `Close` work; the magic tap toggles pause `[1]`; the accessibility escape and the Close action run the close transition `[2]`. TalkBack has the same actions.
- S37 `[1]` With a screen reader running there is no auto-advance; a reel that ends announces C-V15 `Reel ended`; each landing announces C-V11; hold does not fade the chrome.
- S38 `[1+2]` Under Reduce Motion the cube becomes a cross-fade with the same commit rules and the chrome fade is instant `[1]`; the zoom open and close become 200 ms fades and the swipe-down drag moves vertically only and fades out on commit `[2]`; the progress fill still moves.

Performance and delivery:

- S39 `[1+2]` On a release build (iPhone 12-class and a mid-range Android) the cube, zoom and dismiss hold 60 fps with no JS task over 16 ms; a preloaded next reel's first frame is on screen when the transition settles (`first_frame_ms` under 150 ms at p75); memory does not grow across 50 landings; Android stories `VideoView`s use `surfaceType="textureView"`. Verified in `jits-19w7.3`.
- S40 `[1+2]` No native dependency is added or bumped and `app.json`, `babel.config.js`, `metro.config.js` and `eas.json` are untouched (the release is an OTA); the four motions are in the DESIGN.md Motion registry and its mirror `[2]`; `npm run typecheck`, `npm run test` and `npx expo export --platform ios --no-bytecode` pass on each slice before merge.
- S41 `[1]` The ownership rule (8.6) still holds on every page: a reel with `isOwn: false` shows Report only, never Share, Save or Improve, and none of their sheets can open.

### 17.5 Profile
5.1 Profile shows no Recent Matches list, no highlights row and no Film Room preview.
5.2 Profile keeps header, Share profile, invite actions, quick stats, View Detailed Stats, account section and the version footer.
5.3 Profile has no "View all matches" link.

### 17.6 Low-data, empty and celebration
6.1 Zero matches: the Matches tab shows the ghost match card (C-Z1), the ghost reel tile (C-Z2), the progress line (C-Z3) and the red primary CTA (C-Z4) that switches to the Arena tab.
6.2 Zero matches with `invites_enabled` on: the secondary action is C-Z7 `Challenge a friend` (not red), which opens the challenge invite screen `/invite?from=matches` and the created invite is stored with `entry_point = 'matches'`. With `invites_enabled` off: the secondary action is C-Z5 and opens the practice match (when `shouldOfferPracticeMatch`). Never both; neither while the flag is unknown. The clips-off zero state follows the same rule. The red primary C-Z4 is unchanged.
6.3 Zero matches: Home's Highlights carousel shows the C-HZ1 CTA tile (not red) and the C-Z2 ghost tile.
6.4 One to three matches with no more pages and no filter: a "Your next match goes here" ghost card with "Find a match" follows the last card.
6.5 The oldest match carries `FIRST MATCH` and the oldest win carries `FIRST WIN` once the full history is loaded.
6.6 No reels with clips on: both carousels show the C-L5 ghost with the recording helper; Home adds the C-L2 CTA tile.
6.7 A card with no video rows shows C-L7; a card with video rows in the `No film` phase shows the deck badge and no C-L7; only the first C-L7 card shows the recording helper, and not while the carousel shows C-L6.
6.7a With 1 to 2 ready reels the carousel appends one C-L5 ghost (owner confirmed, Q7); with 3 or more none.
6.8 A reel in flight shows a building tile with C-B1 or C-B2 by reel state (or C-B3 with a live countdown when waiting) and C-B4; tapping it opens match detail.
6.9 When a building reel becomes ready while the surface is visible, the tile turns into a ready tile with the ring, one pulse and a success haptic.
6.10 First match, first win and first highlight each celebrate exactly once per athlete per device, only within 7 days of the event, never during an active match or over a modal, and without particles under Reduce Motion. A first match that is a loss celebrates with no haptic and ink-only confetti. A first match that is also the first win shows only the First win banner and marks both milestones seen; both meta tags still show.
6.11 With clips off, neither carousel renders and no copy promises a highlight; the Matches zero state uses C-Z2b and C-L6 in place of C-Z2 and C-Z6.
6.12 Home never renders an empty carousel row in any state.
6.13 Offline with nothing cached: the Matches tab shows the C-E1 panel with Try again; Home hides the carousel.
6.14 Every CTA in 6.1 to 6.6 emits `matches.empty_cta` with the right tags (C-Z7 with `cta: "invite"`, C-Z5 with `cta: "practice"`); every celebration emits `matches.milestone_shown`.

### 17.7 Retirement and links
7.1 Navigating to `/(app)/film-room` lands on the Matches tab.
7.2 No code path other than the redirect file navigates to the Film Room route; the match-hero back fallback goes to the Matches tab.
7.3 The Help footage answer says "Matches tab" (C-H1).
7.4 `film-room-preview.tsx`, `highlights-row.tsx` and `new-highlight-card.tsx` are deleted, along with any helper left with no importer.

### 17.8 Backend
8.1 B1: paging `get_my_highlights` with the returned cursor never skips or duplicates reels that share `live_ready_at`; the 3-argument named call still works.
8.2 B2: `in_flight` lists only the caller's in-flight reels from the last 48 h, first page only, at most 3, `[]` when clips are off.
8.3 B3: `is_primary` is present on every library video and true for at most one video per match, only when elected.
8.4 B4: `matches_reel_tapped` and `viewer_swiped` are accepted by `log_highlight_share_event`.
8.4a B5: `create_invite` accepts `p_entry_point = 'matches'`; unknown values are still rejected.
8.5 All jr_be pgTAP tests pass; B1 to B5 are applied to prod before the OTA.

### 17.9 Release
9.1 `npm run typecheck`, `npm run test` and `npx expo export` pass; no native dependency is added; the release is an OTA on runtime 0.5.0.
9.2 Changed boards are redrawn by `/canvas-sync` after the OTA (section 19).

## 18. Future gated epics (not scoped for build)

Each is filed as a gated epic so it cannot start without hitting its gate.

**Round 2 rule (owner, 2026-10-06):** the friend, local and Elo items are **sources in Home's one Highlights carousel**, not separate titled lanes (R2-1, section 7.3). Each source maps its rows to `ReelItem` with its own `source` value (`friend`, `local`, `elo`), sets `isOwn` true only when the viewer is the subject, and supplies `viewerIsParticipant` and `subjectAthleteId`. Its tiles carry the source chip (`FRIEND` C-S1, `NEARBY` C-S2, `ELO RATED` C-S3) and its viewer pages obey the ownership rule (8.6), so no tile or viewer change is needed when a source turns on. Each source sits behind its own feature flag; its hook returns `[]` while off.

1. **Elo highlights source** (`jr_be-o7c`, Home carousel, source `elo`). Content program output (jr_be-dd4, spec 016 on branch `spec/016-content-programs`) shown in the app. **Gates:** Terms v2 live (`jr_be-dd4.5`, social-publishing licence for match footage including the opponent, plus takedown), and a spec 016 amendment, because spec 016 G5 says it does "nothing that widens in-app read access" and the Terms v2 licence covers social platforms only. Work: a world-readable read RPC over published program posts, takedown honoured in-app, a source hook merged into the Home carousel.
2. **Friend highlights source** (`jr_be-tjx`, Home carousel, source `friend`). Friends' highlights, using `athlete_friendships` (on jr_be origin/development; invites plan `research/invites-join-and-challenge.md` section 15). **Gate:** consent decision `jr_be-17f`. Open question for that decision: extend the spec 016 approach (ToS licence, no opt-in, takedown path) or add a per-athlete visibility setting. Work: a visibility model, a friends-scoped read RPC with both participants' consent rule, a source hook.
3. **Local highlights source** (`jr_be-880`, new in round 2, Home carousel, source `local`, chip `NEARBY`). Highlights from athletes near the viewer. **Gates** (gate task `jr_be-880.1`): consent decision `jr_be-17f` (what a non-participant may see, covering the opponent too) and a location-consent model: an explicit opt-in to being discoverable by area and to seeing nearby highlights, separate from the match location permission used for go-live and `match_location_required`; coarse area only (city or a geohash cell), never a precise position, never derived from another athlete's live location. The epic is also blocked by `jr_be-tjx`, whose visibility model it reuses. Work: an area-scoped read RPC applying both consents, takedown honoured, a source hook.
4. **Follows and Athletes you might follow** (`jr_be-293`). Needs a follows table (does not exist), RLS, a suggestions RPC, and World visibility. **Gates:** `jr_be-17f` (what a follower may see) and the visibility model from item 2. Suggested athletes are people, not reels, so they are not a source in the Highlights carousel; their placement is that epic's decision.
5. **Matches visibility filter** (`jr_be-7t0`, Me / Friends / Gym / World on the Matches tab). Reuses the same visibility model. **Gates:** item 2's visibility model and `jr_be-17f`. Note: "Gym" may need a new athlete-gym affiliation model, since the Arena replaced gyms and sessions (memory "Arena replaces gyms and sessions"; `athletes.primary_gym_id` exists but gym membership is no longer how matches happen).

## 19. Canvas follow-ups ("ELO RATED Native Screens", https://claude.ai/artifact/PJWm2WeqsG56HS13jHsd5D)

After the OTA ships, `/canvas-sync` redraws from code, with an independent review, reading `project/canvas.json` first:

- `Main` and every tab-root board: the five-tab bar.
- `11-Home-Resume`: the Highlights carousel at the top, Resume above it, no `NewHighlightCard`.
- `17-Profile`: the leaner Profile.
- `31-Film-Room`: becomes the Matches tab board (retitle it; keep its slot), with the feed card and the carousel.
- `34-Highlight-Viewer`: redrawn as the full-screen page (edge-to-edge video, right rail, bottom meta, progress bar) with the swipe hint. **Amended 2026-12-09:** after the Flat Stories OTA (`jits-19w7.3`), `/canvas-sync` redraws it from code as the stories page (segmented bars at the top, close top-right with mute beside it, rail and meta unchanged, no swipe hint), and `P-MT-08-Reel-Viewer` gets a note that it is superseded; the prototype is https://claude.ai/artifact/QuHauXrqUXLHNU7M1dcdwz (Option B).
- New "Current app" boards for the states that ship: Matches zero (with C-Z7), Matches low data, Home carousel no reels, building tile, milestone banner.
- `design/native-screens/board-map.json` regenerated via `build-board-map.py` so the new source files (`components/reels/*`, `components/matches/*`, `app/(app)/(tabs)/matches/*`) map to their boards.

Before build (owner decision 2026-10-06, Q4): the "Proposed (Oct 6 Matches tab)" page with every `P-MT-*` board, plus a clickable prototype, for the owner to react to.

Round 2 changes the following proposed boards (source `design/native-screens/proposals/2026-10-06-matches-tab/`); they are updated on the proposed page, with an independent review, before build starts:

- `P-MT-05-Home-Default`, `P-MT-06-Home-Resume`, `P-MT-11-Zero-Home`, `P-MT-13-Low-Data-Home`, `P-MT-15-Milestones` (Home part): the lane title `Your reels` becomes `Highlights`.
- `P-MT-07-Home-Future-Lanes`: redrawn as one Highlights carousel mixing own tiles with `FRIEND`, `NEARBY` and `ELO RATED` chipped tiles; no stacked titled lanes. Retitle the board (for example `P-MT-07-Home-Future-Sources`).
- `P-MT-08-Reel-Viewer`: redrawn full-screen (edge-to-edge video, close and mute top, right rail, bottom meta with Open match, progress bar, swipe hint), plus a variant for a non-own reel with the rail hidden and View profile.
- `P-MT-10-Zero-Matches` and the zero state on `P-MT-16-Clips-Off`: C-Z5 replaced by C-Z7 `Challenge a friend`; annotate the flag-off fallback to C-Z5.
- `P-MT-12-Low-Data-Matches`: drop the "pending owner confirmation" annotation on the 1 to 2 reel ghost (Q7 confirmed).
- `P-MT-00-Map`: update the board list and the decisions summary.

## 20. Issue map

### 20.1 jits_web (epic `jits-a4fw`, "Matches tab + Home reel carousel (phase 1)")

| Bead | Title | Depends on |
|---|---|---|
| `jits-a4fw.1` | Data + hooks foundation (getMyHighlights cursor and in_flight, is_primary, useReelLane, pickCardMedia + crop rule, milestone store) | none |
| `jits-a4fw.2` | Reusable ReelCarousel + ReelTile | .1 |
| `jits-a4fw.3` | 5th tab + matches route + screen shell | none |
| `jits-a4fw.4` | MatchFeedCard + carousel on the tab | .1, .2, .3 |
| `jits-a4fw.5` | Full-screen shorts-style swipe viewer (ReelPager + ReelPage, player pool of 3, prefetch, ownership rule) | .1 |
| `jits-a4fw.6` | Home: Highlights carousel (one mixed carousel, own only in phase 1) replacing NewHighlightCard | .2 |
| `jits-a4fw.7` | Profile cleanup | .3 |
| `jits-a4fw.8` | Film Room route retirement | .3, .4, .7 |
| `jits-a4fw.9` | Low-data, empty, in-flight and milestone states | .2, .4, .6 |
| `jits-a4fw.10` | Release gate (quality gate, device QA, OTA eligibility, backend-first) | .4, .5, .6, .7, .8, .9 |
| `jits-a4fw.11` | Canvas sync after the OTA | .10 |
| `jits-766g` | Delete the Film Room redirect after two OTAs (Q5) | .10 |

Parallel lanes: `.1` and `.3` start at once (separate worktrees); then `.2`, `.5` and `.7` in parallel; then `.4` and `.6`; then `.8` and `.9`. Every slice gets an independent reviewer before merge (workspace policy section 2).

### 20.2 jr_be

| Bead | Title | Depends on |
|---|---|---|
| `jr_be-405` | B1: get_my_highlights keyset tiebreak (required) | none |
| `jr_be-cl1` | B2: get_my_highlights in_flight array | jr_be-405 (same function, sequenced migrations) |
| `jr_be-pdf` | B3: get_my_match_library is_primary | none |
| `jr_be-62n` | B4: funnel steps matches_reel_tapped, viewer_swiped | none |
| `jr_be-gpz` | B5: invites entry_point `matches` (required for C-Z7) | none |

### 20.3 Future gated epics (jr_be)

| Epic | Gate task (real blocker edge) | Blocked by |
|---|---|---|
| `jr_be-o7c` Elo highlights source (Home carousel) | `jr_be-o7c.1` | `jr_be-dd4.5` (Terms v2) + spec 016 amendment; related `jr_be-dd4` |
| `jr_be-tjx` Friend highlights source (Home carousel) | `jr_be-tjx.1` | `jr_be-17f` |
| `jr_be-880` Local highlights source (Home carousel, round 2) | `jr_be-880.1` | `jr_be-17f` + location-consent model; epic blocked by `jr_be-tjx` |
| `jr_be-293` Follows + suggested athletes | `jr_be-293.1` | `jr_be-17f`; epic blocked by `jr_be-tjx` |
| `jr_be-7t0` Matches visibility filter | `jr_be-7t0.1` | `jr_be-17f` + Gym affiliation decision; epic blocked by `jr_be-tjx` |

(bd refuses a task blocking an epic directly, so each epic carries a gate child task that holds the blocker edge.)

### 20.4 Notes filed

- `jits-tj5n` and `jits-icei`: note recording the reopened tab decision.
- `jr_be-17f` and `jr_be-dd4.5`: notes listing the epics they gate (`jr_be-17f` also gates `jr_be-880`, noted 2026-10-06).
- `jr_be-tjx` and `jr_be-o7c`: round-2 notes that they join the single Home Highlights carousel as sources with chips, and must return `viewer_is_participant` and `subject_athlete_id`.
- jits_web memory `nav-five-tabs-matches`.

### 20.5 Stories viewer (epic `jits-19w7`, "Stories viewer (Option B)", added 2026-12-09)

| Bead | Title | Depends on |
|---|---|---|
| `jits-19w7.1` | Slice 1: viewer core (cube pager, tap zones, hold, auto-advance, bars, preload, a11y, Reduce Motion cross-fade, poster cache fix) | none |
| `jits-19w7.2` | Slice 2: zoom open and close, swipe-down dismiss, row follows, seen state for public reels, route and presentation, motion registry | none (public rings need `jr_be-iirf` on the server; fail-safe without it) |
| `jits-19w7.3` | Integrate, device QA, OTA release, `/canvas-sync` | `.1`, `.2` |
| `jr_be-iirf` | `video_highlight_views`, `mark_public_highlight_seen`, `unseen` on the public feed reads; amends jr_be spec 025 O7 | none |

Slices 1 and 2 are built in parallel by separate implementers in separate git worktrees (`isolation: "worktree"`), each reviewed by an independent agent and green through the gate before merge; `.3` merges them. The full file ownership lists are in each bead; in short, slice 1 owns everything under `components/highlight-viewer/` except `transition/` and `use-viewer-close.ts`, plus the player pool, prefetch, pager math, the deletion of `reel-top-line.tsx`, the poster cache key (including the one cacheKey line in `components/reels/reel-tile-ready.tsx`) and `packages/shared/src/hooks/use-highlight-progress.ts`; slice 2 owns the route `app/(app)/highlight/[id].tsx`, the `highlight/[id]` options in `app/(app)/_layout.tsx`, `components/highlight-viewer/transition/`, `use-viewer-close.ts`, `components/reels/` (except that one line), the session store, the row registry, the seen-state files, `reel-types.ts`, the public lane, `packages/shared/src/api/highlight-share.ts` and the DESIGN.md registry. `CHANGELOG.md` is append-only for both.

**Interface between slices 1 and 2.** Slice 1 creates `apps/mobile/components/highlight-viewer/stories/stories-viewer-types.ts` with exactly this content; slice 2 creates the same file with byte-identical content to compile against it, so the two branches merge without a conflict. Any change to it is agreed in the epic before either side edits it.

```ts
import type { PanGesture } from "react-native-gesture-handler";
import type { HighlightShareSourceTag } from "@jits/shared/api/highlight-share";
import type { ReelItem } from "@/lib/highlight/reel-types";
import type { ReelViewerSession } from "@/lib/highlight/reel-viewer-session";

/** Why the viewer asked to close (also the reels.viewer_closed reason). The shell adds "swipe_down" and "system_back" itself. */
export type StoriesCloseReason = "button" | "end_of_list" | "accessibility";

export type StoriesViewerMode =
  | { kind: "lane"; session: ReelViewerSession }
  | { kind: "single"; highlightId: string; source: HighlightShareSourceTag; arrivalShare?: boolean };

/** Emitted once per reel per viewer session when the reel counts as watched (spec 8.9). */
export interface StoriesWatched {
  highlightId: string;
  /** The render version watched; null when unknown (single-reel mode before the detail loads). */
  version: number | null;
  /** The lane item when there is one (lane mode); null in single-reel mode. */
  item: ReelItem | null;
}

export interface StoriesViewerProps {
  mode: StoriesViewerMode;
  /** Every landing, the first one included: the reel now current and its index in the lane (0 in single-reel mode). */
  onActiveChange: (highlightId: string, index: number) => void;
  /** The viewer wants to close; the shell runs the close transition and pops the route. */
  onRequestClose: (reason: StoriesCloseReason) => void;
  onReelWatched: (watched: StoriesWatched) => void;
  /** True while a sheet or alert is open: the shell must disable its dismiss pan. */
  onGesturesBlockedChange: (blocked: boolean) => void;
  /** The shell's swipe-down pan. The viewer composes it so it races the cube pan and wins over tap and hold. */
  dismissGesture?: PanGesture;
  /** True while the shell is opening, closing or dragging the dismiss: the viewer pauses playback and the timer and ignores its own gestures. */
  suspended: boolean;
  /** True during the zoom open and from the dismiss commit or close start: the viewer fades its chrome out (or keeps it hidden), and fades it back in when this turns false; CHROME_FADE_MS, 0 under Reduce Motion (8.4). */
  chromeHidden: boolean;
}
```

Contract notes: the viewer never pops the route itself and never measures tiles; the shell never touches players, faces or the progress bars. The session store (slice 2) gains `originRect: { x: number; y: number; width: number; height: number } | null` and keeps `items`, `startIndex`, `lane` and `loadMore` unchanged, so slice 1 reads only fields that exist today. While slice 1 is not merged, slice 2 tests mount a stub that implements `StoriesViewerProps`; while slice 2 is not merged, slice 1 tests render `StoriesViewer` directly with jest callbacks.

## 21. Assumptions and open questions

Assumptions:

1. `get_my_highlights` item `ready_at` equals the row's `live_ready_at` (verified in `_highlight_list_item`, `20261006200400`), so a client-built cursor works; B1 adds an explicit `next_before` regardless.
2. RESOLVED (design review, 2026-10-06): the unseen ring is `ink` (#E8EDF2 dark) through a new semantic alias `unseen-ring -> ink`, added to `apps/mobile/lib/tokens.ts` and the design system in `jits-a4fw.1`.
3. `expo-image` `blurRadius` is available in the shipped version (3.0.x); if not, the pillarbox background falls back to a flat `void` fill.
4. Device-local milestone and seen stores are acceptable (no server column), matching the shipped seen-store choice.
5. The tab label size token fits five labels at 375 pt, or a small shared size change is acceptable.

Open questions (each with a recommendation):

- Q1. RESOLVED (owner, 2026-10-06): Home's `RecentActivitySection` keeps its "My matches" segment in phase 1. A follow-up may turn Home's activity social-only ("All activity") with a "My matches" link to the tab.
- Q2. RESOLVED (owner, 2026-10-06): Elo milestones are deferred (PM8); revisit after the first-match / first-highlight funnel numbers exist.
- Q3. RESOLVED (owner, round 2, 2026-10-06): no Matches tab badge in phase 1 (PM9).
- Q4. RESOLVED (owner, 2026-10-06): the full "Proposed (Oct 6 Matches tab)" canvas page (all `P-MT-*` boards, not only the low-data states) plus a clickable prototype are produced and reviewed by the owner before build starts.
- Q5. RESOLVED (owner, round 2, 2026-10-06): keep the Film Room redirect for two OTAs, then delete it (`jits-766g`).
- Q6. RESOLVED (owner, round 2, 2026-10-06): phase 1 pages are full-screen, edge-to-edge 9:16 video with overlaid actions, in pager and single-reel mode alike (section 8).
- Q7. RESOLVED (owner, round 2, 2026-10-06): a carousel with 1 to 2 ready reels appends one C-L5 ghost (10.3, AC 6.7a).

Round 2 assumptions (PM, 2026-10-06):

6. `onFirstFrameRender` on `VideoView` works in the shipped expo-video 3.0.x on iOS and Android; if it does not fire on one platform, the poster drops on `status === "readyToPlay"` instead (8.2).
7. Three concurrent `expo-video` players (one playing, two paused) fit the memory budget of the oldest supported iPhone; if device QA shows otherwise, the pool drops to two (current and next) with no spec change elsewhere.
8. The practice route can be offered again to a zero-match athlete whenever `shouldOfferPracticeMatch` is true; C-Z5 keeps that rule rather than showing practice unconditionally.
9. The full-screen deck rule "starts with sound" (deck section 5) applies to the pager; today's `use-highlight-player.ts` starts every reel muted for the inset player, so the full-screen page changes that default: with sound unless `reels:muted:v1` records that the athlete muted last time.

Round 2 open questions (each with a recommendation):

- Q8. RESOLVED (owner, 2026-12-09, 2.4): yes. Reels auto-advance and never loop (Flat Stories, 8.3).
- Q9. Should Home's practice offer card yield to an invite card for zero-match athletes, mirroring C-Z7? Recommendation: no; Home already shows `InviteHomeCard` whenever there is no practice offer, and changing Home's red-CTA owner is out of scope for round 2.

Flat Stories assumptions (PM, 2026-12-09; defaults taken so the build is not blocked, each reversible by a constant or a small change):

10. The gesture and timing values in 8.3, 8.4 and 8.11 are the prototype's (tap 220 ms, hold 220 ms, axis lock 8 pt, cube commit 25% or 450 pt/s, dismiss 130 pt or 500 pt/s, open and close about 300 ms) and are tuned on devices in `jits-19w7.3` without a spec change.
11. Single-reel mode holds on its last frame instead of closing (PM14); a right tap closes it.
12. A reel counts as watched after 1 s of playback, the tapped one once its first frame shows (PM19, amended 2026-12-09).
13. Generating and building reels are never stories (lanes pass only playable items, as today); a reel that cannot play is skipped after C-V10 for 1.5 s.
14. With a screen reader running there is no auto-advance (PM21).
15. On a failing network the viewer holds on the last loaded reel and closes only after the final retry has failed and the athlete asks for the next reel; it never shows a spinner (D-S2).
16. Home's feed order is unchanged by public seen state; public rings are display only. The bell stays own-only.
17. `Image.loadAsync` with a `cacheKey` fills the same cache the `Image` view reads (expo-image 3); the fallback is an offscreen 1 x 1 `Image` (8.5).
18. `transparentModal` keeps the opening tab mounted and visible during the zoom on both platforms with the installed `react-native-screens`; if Android shows a flash, the open falls back to a fade on Android only.
19. Android `VideoView` with `surfaceType="textureView"` follows the cube's 3D transform at 60 fps on a mid-range device; if not, faces show their poster during a turn (8.8).

Flat Stories open questions (none block the build; each has a default above):

- Q10. Should Home's order lift unwatched public reels the way it lifts unwatched own reels? Default: no (assumption 16); revisit once rings show on public reels.
- Q11. The prototype flagged that many bars can read as one long story rather than separate matches. Default: the 10-segment window; revisit after device QA and the `reels.viewer_closed` counts.
- Q12. For Mattie: does the Privacy Policy (`PRIVACY_POLICY.md` and `PRIVACY_POLICY.fr.md`) need a line for the new per-user viewing history of other athletes' reels (`video_highlight_views`, `jr_be-iirf`: who watched which public reel, and when)? Account deletion already removes it (cascade). Default until answered: build it; if a line is needed it ships through `npm run legal:sync` before the client OTA that writes to it.

