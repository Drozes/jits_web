# Home feed: reading position check (simulator and phone)

Jest covers the logic of the feed. It cannot run the native list, so the cases below have to be checked by eye on iOS and Android. They come from `REVIEW-feed-1.md` (B1, B3, M4 and the "Check" list).

## Setup

1. Sign in with a test account on a backend that has the home feed migrations, with `get_home_flags()` answering `feed: true` for it.
2. Give the account at least three day sessions and ten or more posts, so the list is several screens long and at least two day headings can stick.
3. Have a way to make one new highlight visible to the account on demand (finish a match on a second device, or on a local stack make a hidden highlight visible again), and a way to take one away (block one of its athletes from a second surface, or hide it on the server).
4. A re-read happens on Home focus, on return to the foreground, and every 60 seconds. The quickest trigger is to open another tab and come back.
5. Record the screen for the jump checks: `xcrun simctl io booted recordVideo position.mov`. Step through the recording frame by frame; a one frame jump is a failure.

## Cases

Run every case on iOS and on Android unless it says otherwise.

### 1. A new post while at the top

1. Stay at the very top. Make one new highlight visible. Trigger a re-read.
2. Expected: the post appears at the top and the list ends at offset 0 with the new post in view (a short animated scroll is expected). No "1 new highlight" button.

### 2. Scrolling after a post arrived at the top (B1)

1. Do case 1, then scroll down two or three screens, slowly, and stop.
2. Expected: no jump when the first scroll starts, none when it stops. Lift and scroll again: still none.

### 3. A new post while further down

1. Scroll to the middle of the second or a later day session, so a day heading is stuck at the top. Note which pixel row of which post sits under the heading.
2. Make one new highlight visible and trigger a re-read.
3. Expected: the content does not move at all (B3: the stuck heading must not pull the list). "1 new highlight" appears.

### 4. The button from far down (B1)

1. From case 3, scroll at least five screens further, then press "1 new highlight".
2. Expected: one smooth scroll to the top that ends at offset 0 with the new post first, no stop part way, no jump back down, and the button gone.
3. Make another highlight visible while the scroll is still running (start the trigger just before pressing). Expected: it appears too, the list still ends at the top.
4. Repeat, and put a finger on the list while it is scrolling up. Expected: the scroll stops under the finger and stays there; a later new post is held behind the button.

### 5. Status bar tap (iOS only)

1. With "1 new highlight" showing, tap the status bar.
2. Expected: the list scrolls to the top, then the held post appears and the button goes.
3. Note: iOS only honours this when exactly one scroll view on screen has `scrollsToTop`. The real mat strip must set `scrollsToTop={false}` on its horizontal list; recheck this case after the strip is joined.

### 6. Pull to refresh

1. At the top, make a new highlight visible and pull to refresh.
2. Expected: the spinner goes, the new post is first, the list rests at the top with no gap and no double movement.

### 7. A post removed or blocked while reading (B3)

1. Scroll so that the post to be removed is above the screen, with a day heading stuck. Take the post away and trigger a re-read (for a block, block the athlete).
2. Expected: nothing moves. Scrolling up shows an empty block of the same height reading "Highlight removed", with no names or cover.
3. Scroll so the removed post is on screen instead. Expected: it turns into that block in place, and nothing below it moves.
4. Return to the top by hand, then trigger a re-read. Expected: the block is gone.
5. With a block on screen, switch to My gym and back to For you. Expected: no empty block remains.
6. Open the viewer on a neighbouring post. Expected: the removed reel is not in the viewer, and nothing plays in the empty block.

### 8. A card or the strip changing height

1. Mid list, cause a card above to appear or go (resume match card, photo nudge, or the strip filling or emptying).
2. Expected: the posts on screen do not move.
3. Repeat at the very top. Expected: the list settles at the top; a short animated correction is expected, a lasting gap is not.

### 9. The Android threshold (Android only)

React Native reads `autoscrollToTopThreshold` in raw pixels on Android, so the app passes 8 dp converted to pixels.

1. Scroll down by a very small amount (less than 8 dp, about one hair of a heading) and make a new post visible. Expected: treated as at the top, the new post scrolls into view.
2. Scroll down by about one text line (20 dp) and repeat. Expected: nothing moves and the button appears.
3. Run both on a high density device (3x or more).

### 10. Reduce Motion

1. Turn on Reduce Motion, then repeat case 4.
2. Expected: the button moves the list to the top without an animated scroll of ours. The list's own correction in cases 1 and 8 is native and may still animate; note whether it does.

### 11. The viewer closing on a far post (M4)

1. Open the viewer on the first post, page forward eight or more reels, then close it.
2. Expected: Home has scrolled so the last watched post is under its day heading, fully below the heading. The zoom lands on its cover, or the viewer fades if the post had to be measured first (the row has 160 ms to answer). No red screen.

## Touch targets and large text

1. Tap just above and just below each athlete name in a title. Expected: the profile opens from about 44 pt of height; tapping the cover still opens the reel, and tapping the method line does nothing.
2. Set the largest text size the app allows (`xcrun simctl ui booted content_size accessibility-extra-large`). Expected: the NEW, duration, Friend and You timed chips grow with their text and nothing is clipped; long titles wrap between words with no overlap.
3. With VoiceOver on, swipe through one post. Expected: the cover button reads the whole sentence once, then each athlete name is its own link.
4. With a draw on screen, VoiceOver reads "Watch X and Y, a draw".
