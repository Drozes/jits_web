# Review 1 of silent playback (commits b46e4843, 2c61a8d2): NO-GO

PC = apps/mobile/lib/home-feed/autoplay/playback-controller.ts, AE = autoplay-engine.ts.

Blocking
1. A start that hangs is never recovered (PC:285-344). The 15 s timer covers only replaceAsync settling. iOS resolves before the item is on the AVPlayer; Android (VideoModule.kt:369-373) resolves right after prepare(). A stalled network then leaves the poster with no retry, and a wedged AVPlayer takes every later post with it. sign() (PC:244-264) has no timeout either. Fix: a watchdog started in show(), cleared by the first proof of playback (reveal, or currentTime moving) and by clearWish; on expiry call fail() so the player is retired. Time out sign().
2. Going offline locks posts to posters (PC:124-127, 347-366). A failed signature counts as an attempt; two reach MAX_ATTEMPTS and only sign-out clears it. Fix: clear a key's count on reveal; clear all counts when update() goes from not allowed to allowed; replace the permanent lock with a cooldown of about 30 s. The "then gives up" test asserts the lock and must change.
3. Android: a recycled card can play behind its poster (PC:163-180, FirstFrameEventGenerator.kt sends one first-frame event per media item). Fix: when the last view of the held item unmounts, drop the item so the return reloads it, or accept currentTime moving as frame proof as the reel pool does.

Same round
4. A layout change without a scroll leaves an off-screen post playing (AE:182-196). Export remeasure() (settle.poke()) for the list's onContentSizeChange and onLayout, plus a 1 s check while a target exists.
5. A player that stops by itself is never restarted (PC:121 and the playingChange listener). When it stops while wanted and not buffering, play() once, then let the watchdog handle it.
6. The randomized test times out under load and corrupts the next seed (playback-controller.test.ts:388). Explicit 30 s timeout, harness local to each run.
7. The fakes cannot catch 1 and 3 (feed-autoplay-fakes.ts). Add modes: settles before attached, settles and never plays, one first frame per item, stops by itself.
8. Two hook instances interfere (PC:140-161): publish null only when the store entry belongs to this controller; warn in dev on a second active instance.
9. evaluate (AE:137-156) waits for every mounted card's measureInWindow. Choose from the answers received after a short wait.
10. Suspected: expo-video sets the iOS audio category asynchronously on player changes, so a pause on leaving Home could land after the camera configures its session. Check the source and make the stop path as early and quiet as possible; note what only a phone can settle.
11. Low Power Mode and Data Saver: known gap, written down, no new dependency.
