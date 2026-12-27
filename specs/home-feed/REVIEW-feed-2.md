# Review 2 of the highlight feed (446774c8): NO-GO, five blocking findings

Paths are under apps/mobile.

## Decision: remove maintainVisibleContentPosition altogether (findings 1 and 5)
Why it goes: VirtualizedList adds 1 for the header, so the native anchor is the first post. (1) iOS keeps a pointer to a view that can be recycled in the same commit (cold load, scope switch, first post removed), which gives an arbitrary jump. (5) At the top, each height change of the strip or a card pushes the header up and animates back, even under a finger.
Replacement rule: while the reader is not at the top, nothing above them changes height.
- New posts are held (already so). A removed post becomes a same-height placeholder (already so).
- At the top (y <= 8), changes simply show: new posts appear under the header and offset 0 stays 0.
- The top block (cards) while the reader is past it: keep drawing what was there until the reader is back at the top, then show the change. While any part of the block is on screen, changes show as on today's Home.
- The strip has a fixed height per mount, whatever its state (the strip branch ensures it).
- Headings keep their height when Today becomes Yesterday and when counts change (one line, truncated).
- An unblocked post takes back its own placeholder. A post blocked at the top and unblocked while scrolled is held like a new post.
- If a height above the reader still changes, nothing corrects it. Accepted.
Then the 1.5 s latch exists only for our own animated scroll to top: if it expires with y > 8 and no finger took over, finish with an unanimated scroll to 0.
If you find a case that this rule cannot cover, report it instead of bringing the prop back.

## Other blocking
2. removedByServer (lib/home-feed/feed-model.ts:108-139) marks posts that only moved down (a friend's new reel lifts a whole session). Call a post gone only when the page is complete, or its own session is in the page and reaches past it, and no known session gained posts or changed place. Add the reviewer's case: shown H2 B2 C6, fresh H2, two new C, C6, limit 10, must give none.
3. countNewPosts (feed-model.ts:141-148, feed-store.ts:178, 229) counts an OLDER post that fills the page after a removal. Count and hold only unseen posts that stand before the last already shown post in the fresh order.
4. NAME_SLOP (components/home/feed/post-info.tsx:12): when the title wraps, the second name's slop covers the first name's line and opens the wrong profile. No slop into the other name's line. Test the overlap.

## Not blocking, fix too
6. feed-store.ts:36, 178: a re-read is capped at 30, so 40 loaded posts shrink to 30 with no news, and an open viewer can end early. Keep the tail when the fresh page matches the head; in the viewer's loadMore keep paging while nothing is new and a cursor remains.
7. resignPoster (feed-store.ts:381-390) marks the path before signing. Mark only after success, keyed by the failed URL.
8. VoiceOver repeats: the media label says it all. Keep the two name links as extra stops, hide the rest (verb, method line, rating line) from accessibility.
9. Copy: "Could not load highlights." per DESIGN.md.
10. Refused cursor while scrolled with a null fresh cursor: older unseen posts must not be reachable only through the button.
11. Add a test for scrollToPost with unmeasured rows if none exists.
