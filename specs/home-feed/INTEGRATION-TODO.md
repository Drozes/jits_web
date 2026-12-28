# Left to do on the joined Home

The strip, feed and playback slices are joined and wired. The strip follow-ups, the playback follow-ups, the offline retry, the one-height rule and the playback wiring are done in code and covered by Jest (`apps/mobile/__tests__/screens/home-joined.test.tsx` renders the three together, with only the network and `expo-video` faked). Nothing below has been checked on a simulator or a phone.

## Before release

- Done: `GO_LIVE_LOCATION_EXPLAIN_COPY` now ends "We only check it while you have the app open." (Home and Arena browsing read the location too). Shared with web. The system permission prompt string (`locationWhenInUsePermission` in `apps/mobile/app.json`) still names only signup, go live and challenges; changing it needs a new native build.
- Run `POSITION-CHECK.md` (the simpler reading position is merged).

## Simulator

- `POSITION-CHECK.md`, every case. Include case 5 (status bar tap) on the joined Home: the faces row now opts out with `scrollsToTop={false}`.
- The strip at normal and large text (1.4x and above), in each state: its height stays the same and nothing is cut off, including the "Turn on in Settings" ask.
- Silent video stops under the strip's face and ask sheets, the bell, the numbers sheet, the live menu, an incoming challenge, the Arena's location, drift and start-blocked modals, the update modals and the viewer, and starts again afterwards.
- Run `tools/qa/feed-autoplay-stress` for 10 minutes (memory stays flat, one player), then a manual fling pass.

## Phone only

- Another app's music keeps playing; recording sound right after leaving Home is normal; calls; a recycled card on Android.
- Android: `expo-video` 3.0.16 reports `bufferedPosition` 0 while buffering, so a slow start or rebuffer falls back to the poster after about 6 s instead of 20. The existing reel pool reads the same value.

## Known gaps, not blocking

- Hung players are capped at four per mounted feed (MAX_PENDING_PLAYERS); with all four hung, posts keep their posters until one settles or Home remounts.
- Low Power Mode and Data Saver are not detected.
- The strip takes `nearby_ask` on its first draw. A later "off" stops the ask at once; a later "on" waits for the next time Home mounts.
- With the flag off, today's Home has a horizontal reel carousel (`components/reels/reel-carousel.tsx`) without `scrollsToTop={false}`, so the status bar tap probably does not work there today. It was left alone because the flag-off Home must not change.
