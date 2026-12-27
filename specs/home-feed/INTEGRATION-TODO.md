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
