# Review 1 of the highlight feed (71a74feb, 3afdefd0): NO-GO

Paths are under apps/mobile. Found by reading React Native 0.81 source and the code; nothing was run on a device.

Blocking
- B1 (iOS). home-feed-screen.tsx:134 and use-feed-scroll.ts switch maintainVisibleContentPosition on and off. RCTScrollViewComponentView.mm:975-1043 keeps the old anchor while the prop is nil, so the commit that turns it on again shifts the list by everything that changed meanwhile. Seen by: tapping "1 new highlight" when far down (jump during the animated scroll), or a post arriving at the top and then starting to scroll. Fix: keep the prop always set, e.g. { minIndexForVisible: 1, autoscrollToTopThreshold: 8 }, and keep atTop latched during a programmatic scroll to top. Check in the source that a post arriving at the top is still revealed.
- B2. feed-model.ts:61-67 updateInPlace and the at-top path of feed-store.ts readFirstPage create new objects on every read, so a poll with no news re-renders every row. Keep the previous object when equal and return the same array when nothing changed. Then the Today and Yesterday headings need their own tick at local midnight.
- B3 (iOS and Android). With sticky headings the stuck heading is the anchor from the second section on, so removing a post above the reader is not compensated.
  DECISION: keep sticky headings. While the reader is not at the top, a removed post keeps its place as a same-height placeholder (measured height, quiet text "Highlight removed", no names, no media, not playable, not in the viewer's list). It goes when the list is next replaced.

Medium
- M1. refreshFeed returns the read in flight even for a signal (match end, reel ready). Remember the signal and read once more after it.
- M2. readMore on an invalid cursor appends a fresh first page at the end. Treat it as a re-read. NOTE: the server will now also send invalid_cursor when the viewer's gym changed between pages.
- M3. A page with no drawable posts but a next cursor is a dead end (matters when special kinds are added). Keep paging with a cap, then a retry footer.
- M4. scrollToPost subtracts the heading twice, and does nothing for an unmeasured post while returning true.

Low
- L1. watchLabel for a draw: "Watch X and Y, a draw".
- L2. loadMore from the open viewer can show a paging error when the list was replaced. Retry quietly once.
- L3. DECISION: when a re-read covers a post's position and the server no longer returns it, treat it as removed at once (placeholder rule above when not at the top). Also refresh session counts in place.
- L4. Cover onError: re-sign and retry once.

Check: status bar tap applies held posts; athlete name targets (44 pt with hitSlop or make the row the target); MediaChip fixed height 20 at large text; links inside a Text with its own label in VoiceOver; storage policy for own covers signed through signPublicPosters.

Tests missing: unchanged poll keeps row identity; the 60 s timer, foreground, match exit and ready signals through the screen; a signal mid-read; a first page of unknown kinds; scrollToPost with an unmeasured target; account switch on the mounted screen.
