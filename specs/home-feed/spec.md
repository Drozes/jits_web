# 028 Home: on the mat strip and highlight feed

Date: December 26, 2026. Status: building. Nothing in this spec is applied to production or released without the owner's yes.

The same file is mirrored at jits_web `specs/home-feed/spec.md`. This copy (jr_be) is the source; the wire contract in section 4 is frozen for both repos. A builder who needs a contract change stops and reports it instead of changing one side.

## 1. What the owner asked for

"Let kick off the build of our new home, the top component and our feed. For our feed, focus only on the highlight feed items for now and skip any special ones, like first win, or 10 matches. We can extend into those." (December 26, 2026)

Earlier decisions that still apply:

- Home becomes a feed. Recent Activity and the separate Highlights carousel leave Home. Each match appears once.
- A match appears only when its highlight is ready. There is no "reel on the way" post.
- Matches come in one at a time, as posts under a day and gym heading, newest first. New posts never move what the person is reading: a button offers them.
- Order of For you: your gym's latest session first while it is at most 7 days old, then recency with a distance handicap in days (your circle 0, within 50 km 2, same province 4, elsewhere 7). My gym is the second choice of a two-way switch.
- Silent playback in the feed as scrolling slows, one video at a time, also on mobile data, off with Reduce Motion. Tap opens the full reel with sound.
- Strip A (faces) at the top: friends and gym-mates on the mat now, and people nearby when location is already allowed. A person's photo is always shown when they have one; initials are only the fallback.

Design reference: prototype 7 at `_home-feed/proto/site/index.html` (workspace folder, outside this repo), screenshots in `_home-feed/history/prototype-7` (and `prototype-3` for the location states). Copy: `_home-feed/proto/copy.md`.

## 2. Out of scope for this build

First win, first match of the day, streaks, match counts, montage, timekeeper thanks, the gym top three row, results without a highlight, likes and comments, notifications per match, a "Take me out" control (waiting for an owner decision), a small preview file per reel (the worker), and any change to who may see a reel. The post model must leave room for special items (section 4.3 `kind`).

## 3. Safety and rollout

- Four new feature flags in the existing feature flag mechanism, all seeded false, all fail closed:
  - `home_feed_enabled`: the new Home. Off: today's Home, unchanged.
  - `home_feed_autoplay_enabled`: silent playback in the feed. Off: posters, tap to play.
  - `home_nearby_ask_enabled`: the strip may ask for location permission. It stays off until an App Store build carries a system permission text that mentions seeing people nearby (the text shipped today does not). When location is already allowed, nearby people show without this flag.
  - `match_venue_location_enabled`: a match's gym may be worked out from the athletes' existing location readings. It stays off until the privacy policy covers it. Off: only the match's own gym or a shared home gym is used.
- Visibility is NOT widened. Another athlete's reel appears only if `_public_highlight_relation` returns a relation for the viewer today; own reels only under the `get_my_highlights` rules. `public_highlights_enabled` off means own reels only.
- A failure while recording a match's gym must never block or slow a match start or finish.

## 4. Backend contract (frozen)

Migration files `20261227100000_match_venues.sql` and `20261227100100_home_feed.sql`. pgTAP files numbered 230 and up. All client functions: SECURITY DEFINER, fixed search_path, EXECUTE for authenticated only (the 20261222100000 hardening rules apply), HINT-style errors like the neighbouring functions.

### 4.1 match_venues

Table `match_venues (match_id PK, FK matches ON DELETE CASCADE; gym_id FK gyms; source text check in ('match','location','home_gym'); resolved_at timestamptz)`. RLS enabled and forced, no policies, no client privileges. `matches.gym_id` is not written.

Resolved once when a match moves to in_progress, and again on completion only if still missing. First hit wins:
1. `match`: `matches.gym_id`, else the challenge's `proposed_gym_id`.
2. `location` (only with its flag on): the gym nearest to the two competitors, using only readings already stored for the match flow, unexpired and within the accuracy ceiling, for BOTH competitors, both within 300 m of the same active gym that has coordinates. No coordinate and no distance is stored or logged.
3. `home_gym`: both competitors have the same non-null home gym.
Otherwise no row. Always pass gyms through `resolve_gym_id`. The gym of a merged gym is resolved again on read. The trigger catches every error, raises a WARNING at most, and never changes the match. It waits at most 200 ms for a lock. A match inserted already in_progress or completed records nothing until a later status change (no shipped path inserts one).

The migration backfills completed ranked matches with rules 1 and 3 only.

### 4.2 get_home_flags() returns jsonb

`{"feed": bool, "autoplay": bool, "nearby_ask": bool}`. Never raises for a flag. `feed` is false when `highlight_clips_enabled` is off.

### 4.3 get_home_feed(p_scope text default 'for_you', p_limit int default 10, p_cursor jsonb default null, p_tz text default 'America/Toronto') returns jsonb

```
{
  "enabled": bool,                  // false with no items while the feed flag is off
  "scope": "for_you" | "my_gym",
  "has_gym": bool,                  // the viewer has a home gym
  "items": [HomePost],
  "next_cursor": object | null      // opaque to the client; pass back unchanged
}
HomePost = {
  "kind": "highlight",              // the client ignores kinds it does not know
  "id": uuid,                       // the match id: one post per match
  "relation": "own" | "timed_by_you" | "friend" | "gym_mate" | "other",
  "session": {
    "key": text,                    // opaque, stable per day and gym: "<day>:<hash>" or "<day>:none"; carries no gym id
    "day": "YYYY-MM-DD",            // the match's completion day in p_tz
    "gym": {"id": uuid, "name": text, "is_mine": bool} | null,
    "highlights": int               // posts in this session visible to the viewer in this scope
  },
  "outcome": "win" | "draw",
  "athletes": [HomeAthlete, HomeAthlete],  // winner first; on a draw the reel's athlete first
  "method": text | null,            // display name of the submission, null when unknown or a decision
  "elapsed_s": int | null,
  "completed_at": timestamptz,
  "own_elo_delta": int | null,      // only when relation is own
  "reel": HomeReel,
  "alternates": [HomeReel]          // further reels of the match this viewer may see (timekeeper), usually []
}
HomeAthlete = {"athlete_id", "display_name", "first_name", "last_name", "profile_photo_url", "is_viewer": bool}
HomeReel = the existing PublicHighlightItem keys (incl. unseen, subject, opponent, storage_path, poster_path, version, duration_s, ready_at, played_at, relation). For an own reel `relation` is "own" and `unseen` follows the own ledger.
```

Rules:
- Every reel sent has `live_ready_at`, as `get_public_highlights` requires.
- A block either way: another athlete's post with a blocked competitor is not in the feed. An own post stays, and names that opponent by `display_name` only: `first_name`, `last_name` and `profile_photo_url` are null in `athletes`, and `profile_photo_url` is null in `reel.opponent`.
- An own post sends the opponent's `first_name` and `last_name` only while the opponent's status is active or inactive; for a suspended, banned or pending opponent both are null. `display_name` and the photo follow match history (`get_my_match_library`).
- `session.gym` is null when the gyms read policy would hide that gym from the viewer (retired or unlisted with nobody visible on it). The session still groups and takes its distance handicap from the gym, and orders as one without a gym name. Neither `session.key` nor the cursor carries a gym id for any session (the cursor holds the viewer's own home gym).
- One post per match. Reel choice: the viewer's own reel if they competed; else the winner's reel; for a draw the timekeeper timed, the newest. With the multi-angle gate on, prefer the match-scope reel, as `get_public_highlights` does. The timekeeper's second reel goes to `alternates`.
- `gym_mate`: the winner or loser has the viewer's home gym and no closer relation applies. Precedence own, timed_by_you, friend, gym_mate, other. A friend relation counts for the reel's athlete as today; do not add new rules.
- A session is a day and a gym. Circle of a session: 0 if the gym is the viewer's or any post in it is own, timed or friend; else by distance between that gym and the viewer's gym: within 50 km 2; same region and country 4; else 7. No coordinates on either gym: same city and region counts as 2. No gym on the session: gym_mate post 0, else 7. A viewer with no gym: everything not in their circle gets 0 (pure recency).
- Session sort key: day minus handicap, descending; then smaller handicap; then day descending; then gym name and key. For you holds the latest session of the viewer's own gym first while its day is within 7 days of today in p_tz. Inside a session: completed_at descending, then match id. A re-cut reel never moves a post.
- `my_gym`: posts whose session gym is the viewer's, plus posts with relation own, timed_by_you, friend or gym_mate. Session order is day descending.
- Paging is stable. The cursor carries an as-of time; posts whose reel first went live after it do not appear in later pages, and a page never repeats or skips a post when new ones arrive. The cursor also carries the viewer's home gym, which the whole order hangs on: after it changes the cursor raises invalid_cursor and the client reloads page 1. Bad cursors (including an as-of later than now, or a session key that is not `<day>:<32 hex>` or `<day>:none`) raise 22023 HINT invalid_cursor; bad scope invalid_scope; unknown p_tz falls back to the default.
- Accepted: the cursor's gym (`next_cursor.g`) is the viewer's home gym after following gym merges, so when their own home gym was merged into an unlisted gym it carries that unlisted gym's id. This discloses nothing new: the viewer can already read that id on their own gym row (`merged_into_id`).
- Friendships, blocks and everyone else's data are read live on every page. A block removes posts from later pages. After a new or removed friendship, or a gym-mate who changed gyms, a session can move, so a later page may repeat or skip a post until the next reload.
- p_limit clamped to 1..30. Consider at most the newest 500 visible matches (by completed time, then match id). Target under 150 ms on a local database with 2,000 live reels; measure and report it.
- Known limit, not fixed: a viewer who blocked nearly everyone makes the function walk far past 500 matches. At 10,000 live reels that cost about 440 ms in review and 0.73 to 1.1 s on the build Mac (at 2,000 reels about 150 ms). Add a block prefilter (drop matches with a blocked competitor before the walk; it can only narrow the result) before the app reaches 10,000 live reels.

### 4.4 get_home_mat() returns jsonb

```
{
  "ok": true,
  "location": "off" | "none" | "nearby",   // server location flag off, no usable reading, nearby evaluated
  "people": [{"athlete_id","display_name","first_name","last_name","profile_photo_url","current_elo","gym_name","relation":"friend"|"gym_mate"|"nearby"}]
}
```
Active athletes flagged live who are the viewer's friend, share the viewer's home gym, or are in `get_arena_nearby()` (on_the_mat or close). Precedence friend, gym_mate, nearby. Same exclusions as `get_arena_nearby` (self, blocks both ways, bots unless the viewer is one, inactive). Never returns a distance, a band or a coordinate. At most 60 people: friends, then gym-mates, then nearby, by name (the client then keeps only those in live presence, so the cap is generous). If the nearby read fails, friends and gym-mates still come back and `location` is "none". Not behind `home_feed_enabled`.

## 5. Mobile behaviour

Everything is behind `get_home_flags().feed`. The last known answer is remembered per athlete on the device so a launch does not flash the old Home. First launch ever: header plus skeleton until the read lands, with a short timeout to today's Home.

### 5.1 Screen order

Header (unchanged). Then, in one list: timekeeper banners, resume cards, photo nudge and practice offer with today's rules; the strip; the switch; the feed. The new Home never draws the invite card (owner, December 28, 2026): the invite sits in the strip's quiet row (5.2). Today's Home, shown with the flag off, keeps the card. Recent Activity and the carousel are not drawn. The first-highlight celebration stays on the Matches tab only. The own "being made" tiles also stay on the Matches tab.

The strip is directly under the header when no banner or card shows.

### 5.2 On the mat now

- People = `get_home_mat()` people who are also in the lobby presence set (the same rule as the Arena rows, `isOnTheMat`), so nobody is shown who the Arena would not show.
- A lost presence channel does not empty the row at once. While the viewer's own lobby channel is lost or released, the last set it reported is held for 10 seconds (`HOME_MAT_PRESENCE_WAIT_MS`), so the faces stay as they were; after that presence counts as unknown and a list with people in it becomes the quiet row until the channel syncs again. Before the first sync there is no set to hold: the strip keeps its skeleton for the same 10 seconds, then shows the quiet row. While the channel is synced, a person who leaves the lobby drops out at once.
- Read on focus, every 60 seconds while focused and in the foreground, on return to the foreground, and debounced when the lobby set changes. The first read never waits for location. No read and no location reading happens while Home is not focused or the app is not in the foreground.
- Location. The strip takes a `browse` reading only when location permission is already granted (it never asks by itself), `match_location_required` is on and the viewer is not live. It takes one beside the read on focus, on each return to the foreground and right after the viewer grants location from the ask, and then one every 100 seconds while Home stays focused. If a focus or foreground reading gets no fix, or is not sent, it is tried once more with the next 60-second read; a reading the server refused is not retried. Every reading goes through the limiter the Arena uses, at most one every 30 seconds per athlete. An accepted reading triggers one more read.
- States: loading (skeleton of the same height), people (faces, first name, Friend / Gym-mate / Nearby), one person ("Rufus is on the mat"), nobody ("Nobody you know or near you is on the mat", quiet, opens the Arena), ask (only with `nearby_ask`), failed read (the last good list for up to 2 minutes, then the quiet row; never an error).
- A face opens a small sheet: photo, name, rating, gym, "Open profile", and "Open the Arena". The section header opens the Arena.
- Invite in the quiet row (owner, December 28, 2026). The nobody row, and the row after a failed read, carries a secondary "Invite" button in place of its chevron, spoken "Invite a training partner", opening `/invite?from=home` (the card's analytics source). The rest of the row and the "Arena" header still open the Arena; the two are separate targets of at least 44 pt. It shows by the rule the card follows: `invites_enabled` is on, and there is no practice offer, resume prompt or timekeeping card. There is no friend count and no dismissal. No other state has it: not loading, one person, people or the location ask. Without it the row is unchanged.
- The button sits beside the sentence. For text larger than normal, and on a screen narrower than 360 pt, it sits under the sentence. Either way the sentence has two lines and the strip keeps the height it already had.
- The feed must not jump when the strip changes state after first paint.

### 5.3 The feed

- Switch: For you, My gym. The choice is remembered for the app session. My gym with no home gym shows a line and a way to pick one.
- Day headings: "Saturday, December 19" (Today and Yesterday for those days), then "10th Lantern Marrowby, 3 highlights". The heading sticks while its session is on screen.
- Post: a full-width poster card (4:5), duration, NEW when unseen, Friend or You timed tag when it applies, title "Nico Ferrowick beat Oz Quillfeather" ("You beat Kit Vale", "Bram Tindall beat you", "X drew with Y"), and a second line "Rear naked choke at 3:51" with sensible fallbacks. The own rating change is shown on own posts only. Both athletes' avatars beside the title. Names open the athlete's profile; the media opens the reel. On an own post, an opponent with no first and last name who is not blocked has no profile to open (suspended, banned, pending or deleted), so the name is plain text.
- Tap opens the existing full-screen viewer on the feed's reels in feed order, starting at the tapped one, paging on with the feed. Watching clears NEW here and everywhere.
- Paging, pull to refresh, loading skeleton, empty states (nothing at your gym yet; nothing at all, with one way into the Arena), failed read with Try again, and an end of feed line.
- A pull to refresh that fails with posts on screen keeps them and shows the error toast "Could not refresh. Check your connection and try again." (announced, never stacked, over the list so nothing moves, gone by itself or on the next successful read); background reads fail silently. It is shown only if the pulled scope is still on screen and Home is still focused. A pull gets one message: while this toast is up a failing summary stays quiet, and when the summary fails first, this toast replaces the summary's.
- The pull spinner stops after 10 seconds at most. A late answer still applies by the new posts rule below, and stopping the spinner does not move the list.
- New posts: re-read on focus, foreground, match exit, highlight-ready signal and every 60 seconds while focused. If the person is at the top, new posts simply appear; otherwise the list keeps its position exactly and a "1 new highlight" button appears, which scrolls to the top. The button shows only once a day heading is stuck (and stays until the reader is a few points back above that): between offset y = 8 and there, or in a feed too short to scroll that far, no button shows and the held posts appear on reaching the top. Nothing else may move the reading position.
- Block and unblock take effect at once, like the current carousel.

### 5.4 Silent playback

- Android: off in code, whatever the flag says (posters, tap to play), until the black video box seen on an emulator is checked on a real phone (jits-c336.2). iOS follows the flag.
- One shared expo-video player for the whole feed. When scrolling slows or stops, the post nearest the middle with at least 60 percent of its media visible plays muted and looped after a short settle delay; the poster stays until a frame is on screen. Never more than one video; nothing plays while Home is unfocused, the app is in the background, the viewer or a sheet is open, Reduce Motion is on, Low Power Mode or Data Saver is on when detectable without a new native module, or the flag is off.
- It must never interrupt the person's music (audio session) and never keeps the screen awake.
- The feed player also never plays a clip with its audio track selected (`audioTrack = null`, as well as muted), because an unwell system audio service can hold such a clip at 0. Android takes this once per player. iOS takes it per item, once the item is attached, so no clip is told to play until it has loaded (`sourceLoad`) and the track has been deselected. That holds for a first start, a return to the post, a retry, a reload (also of the same URL) and a restart after a stop. The start watch still runs from the moment the post is shown (6 s without progress, 20 s in all), so a clip that never reports its load keeps the poster, is retired and is retried; there is no fallback that plays it early. If a deselect still stops a playing clip, one such stop does not count against it. The full screen viewer and every other player keep their sound.
- A clip that stops without being asked is started again once for each load, and only if it is still stopped 0.5 s later and is not buffering (`STOP_SETTLE_MS`). iOS stops at the end of every loop (AVPlayer pauses there, then expo-video seeks to the start and plays), so a loop costs nothing; Android loops without reporting a stop. A second real stop of the same load is left to the start watch, which retires the player and tries the post on a fresh one. The watch counts only a clock that moves forward, so clips of about 1 s may fall back to the poster by design.
- A clip that shows nothing is given 4 s of playing for its first frame. A stall does not count against that; it is bounded by the 6 s without progress and 20 s limits.
- Phone check (the audio session): expo-video sets the shared iOS audio category to playback on every play and pause (`ios/VideoManager.swift`), and dropping the audio track does not prevent that. With a video playing in the feed, go straight to the match camera, record, and confirm the recording has sound. Repeat a few times, including one tap while a clip is just starting.
- Phone check (the start): time from a post settling to its video moving, on Wi-Fi and cellular; that no clip stays on its poster for want of a load report (expo-video's iOS `sourceLoad` is sent only if the item turns ready with data already buffered, `ios/VideoPlayerObserver.swift`); and any pause that arrives with no event.
- Playing silently does not mark a highlight watched.
- Signed URLs reuse the existing caches and limits. A failed play keeps the poster and stays quiet.
- Real-world safety: a previous video release crashed in production from player handling (see `reel-player-pool`), so player lifetime needs tests and a simulator stress run.

### 5.5 Quality bar

Kit tokens and components only, dark and light. Copy: no em dashes, exclamation marks, emoji, "ranked match", gendered pronouns or distances. 44 pt targets, 10 px type floor, one red action at most. VoiceOver labels and order, Dynamic Type, Reduce Motion. 360 to 430 pt wide. No dropped frames from re-rendering the list while a video plays or the strip updates. Analytics through the existing wrapper, never names or ids beyond what current events send.

## 6. Acceptance

1. Flag off: Home is byte for byte today's behaviour, and existing Home tests pass unchanged.
2. Flag on, seeded data: the December 5, 12 and 19 sessions read in the right order with the right headings, one post per match.
3. No reel is shown that `get_public_highlights` or `get_my_highlights` would not show the same person. Proven by a test that compares the sets for a stranger, friend, timekeeper, winner, loser, blocked person and hidden athlete.
4. Match start and finish behave the same when gym recording fails.
5. A new post never moves the reading position.
6. At most one player exists for the feed through a 10 minute scroll stress run, with stable memory.
7. All gates of both repos pass, and an independent reviewer approves each slice.
