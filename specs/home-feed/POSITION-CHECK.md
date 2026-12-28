# Home feed: reading position check (simulator and phone)

Jest covers the logic of the feed. It cannot run the native list, so the cases below have to be checked by eye on iOS and Android. They come from `REVIEW-feed-1.md` (B1, B3, M4 and the "Check" list) and `REVIEW-feed-2.md`.

The list sets no `maintainVisibleContentPosition`. The reading position holds because nothing above a scrolled reader changes height: new posts are held, a gone post keeps its place, the cards keep their slot while the reader is fully past them (see case 8 for how the hold ends), the strip has one height per mount and the day headings are one line each. Nothing corrects a height change that slips through, so any jump in these cases is a failure.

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
2. Expected: the post appears at the top, the list stays at offset 0 and no "1 new highlight" button shows. Nothing scrolls or animates.

### 2. Scrolling after a post arrived at the top (B1)

1. Do case 1, then scroll down two or three screens, slowly, and stop.
2. Expected: no jump when the first scroll starts, none when it stops. Lift and scroll again: still none.

### 3. A new post while further down

1. Scroll to the middle of the second or a later day session, so a day heading is stuck at the top. Note which pixel row of which post sits under the heading.
2. Make one new highlight visible and trigger a re-read.
3. Expected: the content does not move at all (B3: the stuck heading must not pull the list). "1 new highlight" appears.

### 4. The button (B1)

The button shows only once a day heading is stuck.

1. Two screens down or less: press "1 new highlight". Expected: one smooth scroll up. The held post appears only as the list arrives at the top, the list ends at offset 0 with it first, and the button goes. No stop part way and no jump back down.
2. Same distance, with another highlight becoming visible while the scroll is still running (start the trigger just before pressing). Expected: it is there too once the list arrives.
3. Same distance, and put a finger on the list while it is scrolling up. Expected: the scroll stops under the finger and stays there, nothing is added, and the button still shows.
4. Further down (five screens, then twenty or more posts): press the button. Expected: a jump straight to the top with the held post already first. No blank frame, no old rows flashing past. Look closely on Android.
5. Scroll down only a little, so no day heading is stuck, and make a new highlight visible. Expected: no button. The post appears when the list is back at the top.
6. Double tap a post's cover, then a post's text. Expected: one viewer opens, and closing it shows Home.

### 5. Status bar tap (iOS only)

1. With "1 new highlight" showing, tap the status bar.
2. Expected: the list scrolls to the top, then the held post appears and the button goes.
3. Note: iOS only honours this when exactly one scroll view on screen has `scrollsToTop`. The mat strip's faces row sets `scrollsToTop={false}` for this.

### 6. Pull to refresh

1. At the top, make a new highlight visible and pull to refresh.
2. Expected: the spinner goes, the new post is first, the list rests at the top with no gap and no double movement.
3. On a slow network (Network Link Conditioner), pull, then scroll two screens down before the spinner would end. Expected: the content does not jump when the read lands or when the spinner is retired, and the new post waits behind "1 new highlight". This is the one case where UIKit, not the app, may move the list; note any movement.

### 7. A post removed or blocked while reading (B3)

1. Scroll so that the post to be removed is above the screen, with a day heading stuck. Take the post away and trigger a re-read (for a block, block the athlete).
2. Expected: nothing moves. Scrolling up shows an empty block of the same height reading "Highlight removed", with no names or cover.
3. Scroll so the removed post is on screen instead. Expected: it turns into that block in place, and nothing below it moves.
4. Return to the top by hand. Expected: the block is gone on arrival, with no re-read and no "new highlight" button.
5. Block an athlete while at the top (their posts go), scroll down until a day heading is stuck, then unblock from a second surface. Expected: nothing moves; their posts wait behind the button.
6. With a block on screen, switch to My gym and back to For you. Expected: no empty block remains.
7. Open the viewer on a neighbouring post. Expected: the removed reel is not in the viewer, and nothing plays in the empty block.

### 8. A card or the strip changing height

1. Mid list, with the cards and the strip fully off screen, cause a card above to appear or go (resume match card, photo nudge, invite card, timekeeper banner).
2. Expected: the posts on screen do not move.
3. Scroll up slowly until part of the card block is on screen again, without touching a card. Expected: crossing the block's edge moves nothing. The block still has its old height and content (a card that loads its own data, such as the timekeeper banner or the invite card, may show a gap or be clipped; note how it looks).
4. Now put a finger inside the block. Expected: the change shows. Note whether applying it under the finger feels wrong, and whether a tap on "Not now" or X works the first time.
5. Repeat step 1, scroll back so part of the block is on screen and, without touching it, cause a further card change (end or start a timekeeping request). Expected: the block takes up both changes at once.
6. With part of the block on screen and no earlier scroll past it, cause a change. Expected: it shows at once, as on today's Home.
7. With no card at all, scroll a little so the strip is still on screen, then start a match on a second device so a Resume card arrives. Expected: the card shows. Repeat after scrolling several screens down and back up to the strip.
8. Repeat at the very top. Expected: the change shows, the list stays at offset 0.
9. Fill and empty the strip while mid list. Expected: the posts do not move, because the strip keeps one height per mount.

### 9. A day changing name, and a height nobody holds

1. Scrolled below a "Today" heading, let the date pass midnight (or change the device clock) and trigger a re-read. Expected: the headings rename and nothing moves, also at the largest text size.
2. Scrolled mid list, change the system text size, then come back to the app. Known and accepted: the list reflows and the position may shift once. It must not keep drifting while you then scroll up.
   Known and accepted (cosmetic, sim run 3, 2026-12): with a day heading stuck, the heading keeps its old offset until the next scroll (59 pt below the header after a larger size, with a post showing above it; 59 pt too high, behind the header, after going back). The first 20 pt of scroll puts it right, and the posts themselves do not move.
   Cause, from reading React Native 0.81.5 and not proven on a device: `Libraries/Components/ScrollView/ScrollViewStickyHeader.js` on the new architecture writes its last `translateY` back as an explicit style, and refreshes it only when the scroll value changes. A reflow moves the heading's layout position with no scroll event, so the old offset stays on top of the new position. Not fixed here: the app has no safe hook for it (the list is `SectionList`; the ways left are patching React Native, deep-importing its private header, re-keying the sections, which remounts posts, or nudging the reader's scroll position).
3. Switch For you, My gym and For you while scrolled with a day heading stuck, then press "1 new highlight" and scroll up fast. Note any jump.
   Known, not fixed (sim run 3, 2026-12, synthetic touches only): with the finger landing within a few ms of the press (2 of 2 scripted runs) the list reached the top, jumped back down once (up to about 750 pt) and was carried to the top again by the same drag. With 150 ms and 300 ms between press and drag (one run each) there was no visible jump. The likely reason, not proven, is that the finger was down before the animated scroll started. Try it by hand on a phone.

### 10. Reduce Motion

1. Turn on Reduce Motion, then repeat case 4, except its finger step.
2. Expected: the button moves the list to the top without an animated scroll, and the held post is there on arrival.

### 11. The viewer closing on a far post (M4)

1. Open the viewer on the first post, page forward eight or more reels, then close it.
2. Expected: Home has scrolled so the last watched post is under its day heading, fully below the heading. The zoom lands on its cover, or the viewer fades if the post had to be measured first (the row has 160 ms to answer). No red screen.

## Touch targets and large text

1. Tap just above and just below each athlete name in a title. Expected: the profile opens from about 44 pt of height. With two names, the first reaches upwards (into the bottom of the cover) and the second downwards; tapping the cover well above the title still opens the reel.
2. Find or make a title that wraps, so the second name sits under the first. Tap the bottom half of the first name and the top half of the second. Expected: each opens its own athlete.
3. Set the largest text size the app allows (`xcrun simctl ui booted content_size accessibility-extra-large`). Expected: the NEW, duration, Friend and You timed chips grow with their text and nothing is clipped; long titles wrap between words with no overlap.
4. With VoiceOver on (and TalkBack on Android), swipe through one post. Expected: the cover button reads the whole sentence once, then each athlete name is its own link, then the next post. "beat", the method line and the rating are not read again.
5. With a draw on screen, VoiceOver reads "Watch X and Y, a draw".
