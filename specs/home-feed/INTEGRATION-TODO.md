# To do when the slices are joined

Strip (review of 7ba4b272: GO, low findings), apps/mobile/lib/home-mat/use-home-mat.ts:
1. :175 A stale read can undo "Not now" for up to 60 s. Use a functional setGate that keeps dismissed true for the same owner.
2. :295 After a no_fix or skipped focus reading, set locateDue again so the next 60 s poll tries.
3. :364 After location is granted from the ask, hold the skeleton so the strip does not flash "nobody" first.
4. Key inflight by owner, so a hung read cannot delay the next athlete.
5. Strip height depends on nearbyAsk above 1.0x text: draw the strip only once the flags (or the remembered answer) are known.

Playback: active is false for the viewer and every sheet, all four scroll handlers with scrollEventThrottle 16, registerMedia ref with collapsable={false}, memoized posts, call remeasure() from onContentSizeChange and onLayout, poster crop equals video crop.

Copy: GO_LIVE_LOCATION_EXPLAIN_COPY ("We only check it when you go live.") is not true. Needs the owner's wording.

Playback stress: run tools/qa/feed-autoplay-stress on the simulator (10 minutes, memory, one player), then a manual fling pass. Phone only: other app music, recording sound right after leaving Home, calls, Android recycled card.

Phone check (Android): expo-video 3.0.16 reports bufferedPosition 0 while buffering, so a slow start or rebuffer falls back to the poster after about 6 s instead of 20. The existing reel pool reads the same value.

Playback, from the review of 01aaac73 (GO), do while joining:
- Remove a load from `unsettled` after about 60 s and call pump(); keep it in pendingLoads. Otherwise two hung loads keep posters until Home is left.
- Cap total errors per post until the feed comes back, so a file damaged after 5 s does not retry without limit.
- Comment at PLAY_START_MAX_WAIT_MS: the longer wait does not apply on Android.

Status after e8844c4d: the five strip items and the three playback items above are DONE (not yet reviewed; the joined review covers them). Still open:
- Offline: a post can use up its 6 errors while offline and keep its poster until Home is left. Reset the count when a load succeeds elsewhere or the network returns, if a signal already exists.
- No limit on unreleased hung players across posts in a long session. Judge in the joined review.
- Strip height can change once above 1.0x text if the remembered nearbyAsk differs from the server's. Hold the flag for the mount in the Home screen.
- Wiring paragraph for playback, after the feed fixes are merged.
