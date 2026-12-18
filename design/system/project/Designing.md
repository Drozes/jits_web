# Designing new screens

How the team designs something new for the ELO RATED app: where the work goes, the product rules every design keeps, and the screen patterns to start from. It is written for everyone who designs: Mattie, Thomas, and Claude (in Claude Design or as an agent). Plain product language comes first; the exact token or file name follows in parentheses for whoever builds it.

Two links hold all the design work:

- **The canvas, "ELO RATED Native Screens":** https://claude.ai/artifact/PJWm2WeqsG56HS13jHsd5D. Every screen design lives here, the real app and every proposal.
- **This design system, "ELO RATED Design System":** https://claude.ai/artifact/NkvxzxKo3R7acP5j6aRTTe. The colors, type, spacing, motion and component cards every design is built from.

## Using this with Claude

You do not need to know the tokens or the code to design with Claude. Give Claude the two links above and say what you want. Claude reads this design system first (the brand rules, then this page) and builds from it.

**Before you start:** both links must be shared with you, or Claude cannot open them. Ask Mattie if a link says you do not have access.

**Copy one of these prompts and fill in the brackets.**

To design something new:

> Design [what you want, for example: a gym leaderboard section on Home that shows my gym-mates' ratings]. Use the ELO RATED Design System, https://claude.ai/artifact/NkvxzxKo3R7acP5j6aRTTe: read its README and the Designing section first and follow them. Draw it at 390 px wide in dark mode, on a new "Proposed ([today's date] [topic])" page of the ELO RATED Native Screens canvas, https://claude.ai/artifact/PJWm2WeqsG56HS13jHsd5D. Never change the "Current app" page. Draw every state (loading, empty, error, the normal state) and list every piece of text in a copy deck.

To change something that already exists:

> Propose a change to [the screen, for example: the Rankings tab] so that [the goal]. Start from its board on the "Current app" page of the ELO RATED Native Screens canvas, https://claude.ai/artifact/PJWm2WeqsG56HS13jHsd5D, and follow the ELO RATED Design System, https://claude.ai/artifact/NkvxzxKo3R7acP5j6aRTTe (README and Designing first). Put the proposal on a new "Proposed" page and leave "Current app" untouched.

To revise after feedback:

> Here is the feedback on [the proposal]: [the feedback]. Make the revision as a new row of boards under the old ones. Do not edit the existing options.

To check a design before handing it over:

> Check [the proposal page or board] against the ELO RATED Design System, https://claude.ai/artifact/NkvxzxKo3R7acP5j6aRTTe. List every place it breaks a rule (colors, one red action per screen, type sizes, corners, copy voice, every state drawn, accessibility), with the fix for each.

**Where to use it**

- **Claude Design or a claude.ai chat:** paste the prompt as is. Claude opens both links itself.
- **Claude Code in the jits_web repo:** the same rules are in the repo, so you can say "follow DESIGN.md and design/system/project" instead of the system link. The project CLAUDE.md already tells Claude how to publish to the canvas.

**What good output looks like:** new boards on a "Proposed" page, built only from this system's colors, type and component cards. The proposal also has a copy deck with every string, and every state drawn. Anything Claude could not decide is listed as an open question for Mattie. If you see a color, font or rounded corner that is not in this system, ask Claude to fix it against the system.

**What Claude will not do for you:** share the canvas or this system with someone, or ship a design to the app. Sharing is the Share button on each link. Shipping goes through the steps in "How a new design gets made" below.

## How a new design gets made

1. **Draw in the one canvas.** Every design goes on "ELO RATED Native Screens". Never start a new canvas. (Agents: always publish to it with its URL; a publish without one makes a new, disconnected canvas.)
2. **New ideas go on a proposed page, never on "Current app".** Make a page named "Proposed (<date> <topic>)", for example "Proposed (Oct 6 Matches tab)". The "Current app" page shows only what the shipped app does today. It changes only when code ships (after a release, only the boards that release touched are redrawn), and it never holds proposals or sticky notes. Review feedback goes in the canvas comments or on the proposed page.
3. **Name the boards so a round reads as one set.** Boards are `P-<ROUND>-NN-Name` (the Oct 4 video status round is `P-VS-*`, the Matches tab round `P-MT-*`, the Stories viewer round `P-SV-*`). Start each round with a `00-Map` board, 1440 wide, that says the decision being asked for, the flow, what changes, what stays, what is decided and what is open. Lay the boards out in rows, with a short title note above each row.
4. **Boards are phone-sized and dark first.** Draw at 390 px wide in the dark theme. The light theme (Paddock) must also work with the same token names, so check light against the contrast tables in Accessibility.
5. **Build from this design system.** Use its colors, sizes and component cards; never invent a color, and take every size from the scales in Typography and Layout. When this system and the app's code disagree, the code wins (`apps/mobile/lib/tokens.ts`).
6. **Write like the app talks.** Follow the voice and copy rules in the README (Voice and copy): short and active, spoken like the mat and not like a dashboard; source strings in sentence case (the style sets action labels in caps); errors that say what failed and what to do; soft dismissals ("Not now"); exact numbers with units; no exclamation marks, no em dashes and no emoji.
7. **Ship a copy deck with the boards.** List every string by board and state, each with a copy id. Where the spec and a board differ, the spec's copy wins. Mark sample names and numbers as illustrative.
8. **Draw every state, not only the happy path.** Loading, empty (zero), low data, error, offline, in flight (something is uploading or processing), the success moment, Reduce Motion (the still end state), and large text.
9. **Spec first.** The feature has a spec (`specs/<feature>/spec.md` in jits_web) linked from the proposal, with its beads epic. Where a board and the spec differ, the spec wins. When it helps Mattie and Thomas decide, add a clickable prototype artifact.
10. **A new row for every revision.** After feedback, never edit the options that were reviewed. Draw the revision as new boards in a new row and leave the old ones as they were. The one exception is a bug fix the owner asks for on an existing board.
11. **(Agents) Read before you publish.** Read the live canvas index (`project/canvas.json`) and each board you change right before every publish, and keep every key you are not changing: teammates edit the canvas too.
12. **Someone else reviews before anything is published.** A person or agent who did not draw the boards checks them against the code and the spec.
13. **Annotations only on proposed pages.** Numbered marks and dashed outlines belong on proposals, never on "Current app".
14. **From proposal to shipped.** Mattie and Thomas approve; the spec is amended; a beads epic and its slices are filed; the build is made, reviewed independently and tested; it ships by OTA or TestFlight; then the touched "Current app" boards are redrawn and the proposal is marked SHIPPED.
15. **Accessibility minimums, every time:**
    - Text contrast at least 4.5:1 (3:1 for text 24px and up, or bold 19px and up) in both themes; borders and icons that carry meaning at least 3:1.
    - No text below 10px, and every touch target at least 44pt.
    - Never show a win, loss or gain by color alone: add an arrow, a sign or the W / L / D letter.
    - Never white text on red: text on a Signal Red fill is dark (`on-signal`).
    - A selected item is a lighter surface plus a check (`plate-bright`, `hairline-strong`, an `ink` check), never a red fill.
    - Text over video or photos sits only on the dark badge or the light chip (`on-media-badge`, `on-media-chip`).
    - Every animation has a still end state for Reduce Motion, is one of the three kinds (Reactive, Moment or Ambient) and is listed in the Motion registry.
    - No haptic on a loss, a draw or ambient motion.
    - Every action has a role and a label for VoiceOver.
    - Fixed-height chrome (headers, tab bar, chips) caps text scaling at 1.3x.

## Product principles

These are product decisions the team has made. A design that breaks one needs an owner decision first.

1. **Every match is ranked.** There are no casual matches and no Rematch button. Practice matches exist, and practice wins are not public. (Sept 30 review.)
2. **Athletes must look good in their highlights.** Reels are the emotional payoff of the app. Never trade visible quality for file size; playback starts fast and never sits on a frozen frame.
3. **Reels have energy.** They are hype pieces, not archives.
4. **Winner highlights are public on Home.** Each carries a badge when it involves you: YOU, FRIEND or YOU TIMED (others carry none). Losing and draw reels stay private, except that the timekeeper sees both reels of a match they filmed. Home's order: your reels still being made, your unwatched reels, friends' and timed-by-you reels, then everyone else's, newest first.
5. **The highlight viewer is "Flat Stories".** Swipe sideways between reels with a cube turn; tap right for the next reel and left for the previous one; hold to pause; segmented progress bars at the top; swipe down to close. It keeps going while there are more reels, every watched reel loses its ring, and sound is on, with mute remembered.
6. **Same-gym community.** Athletes at the same gym know each other. Lean Home and Arena into gym sections (gym-mates on the mat, the gym ladder, head-to-head with gym-mates, visitors), and keep athlete avatars. Likes and comments on highlights are an idea only, not built. Anything that needs gym totals is a new backend read: flag it in the proposal.
7. **No AI wording shown to athletes for now.** AI move, position and technique labels stay hidden from everyone but admins until they are accurate. At most, future-tense copy such as "AI coaching coming".
8. **Timekeeper mode is on.** Design the live match flow with a timekeeper who starts the match, films it and logs the result.
9. **18 and over only** (Canada and the US). Copy says 18.
10. **Weight is in pounds, never kilograms** (`LBS` in mono data strips, "lbs" in prose).
11. **Dark first, and light must work.**
12. **A premium sports-tech tone.** Quiet until something real happens, then loud and short: YOU WON, GO, ON AIR.
13. **Store images show no-gi only.** Each screenshot stands on its own, with no text cut off.

## Things that are easy to get wrong

- **The third tab is labeled FILM.** In code its route is still `matches`, and the specs and the canvas call the feature Matches. Label it FILM on screen; call the feature Matches in specs.
- **The Stories viewer replaced the vertical viewer.** The Matches tab proposal's vertical swipe viewer (board P-MT-08) is no longer the reference; draw the Flat Stories viewer.
- **"Current app" is synced per release, not continuously.** It mirrors the shipped code as of its last sync. Drift since then is reported every weekday in a GitHub issue labeled `canvas-drift`, so check that issue before treating a board as exact.
- **The rules describe the target.** A few spots in the shipped code still break them; Conformance lists them under "Known code drift (do not copy)". Draw the system's version, not the drift.

## Screen patterns

Start a new screen from the pattern that fits it.

### Tab root (Home, Arena, Film, Rankings, Profile)

- The screen is the darkest surface (`void`) edge to edge. The header sits outside the scroll.
- The header (`BrandHeader`, 56pt plus the top safe area, on `panel` with a `hairline` bottom edge, 16px side margins) has the "ELO RATED" wordmark, a thin rule and the athlete's rating on the left (tapping the rating opens Your numbers), and the status chip then the notification bell on the right. Nothing else goes in it, and there is no visible tab title (each tab keeps an accessibility-only heading).
- The content scrolls with 16px side margins, 24px at the top, 20px between sections and room for the tab bar at the bottom (`PageContainer`). Pull to refresh uses a neutral spinner (`ink-3`).
- Pushed screens (a match, an athlete, settings) use the other header (`AppHeader`): a centered title and a back button, no wordmark or rating.
- One red button per screen. On Home that is the one thing the athlete should do next (resume a match, start practice).

### Lists (the Film tab, Rankings)

- The Film tab is one long list: a header with the record strip (for example `21 MATCHES · 14W 6L 1D · 1487`), the highlights carousel and the filter chips, then match cards one per row, full width, grouped under month headers (`SEPTEMBER 2026 ──── 6 MATCHES`). More matches load as you scroll, with a spinner, or a retry at the bottom if loading fails.
- Rankings switches between Fighters and Gyms with chips, filters by gender, and lists rank rows with the leader marked by a red rule on the left.
- In a list, tags and chips are neutral; gain and loss color goes on the numbers only.

### Empty states

- Show a ghost of the real screen (dashed outlines, dimmed silhouettes of the cards that will appear), not a blank panel or an illustration.
- Sentence case, no exclamation marks.
- One action at most. Never add a red button to an empty state on Home.
- A section that waits on a feature flag holds an empty slot of the same height, so the screen does not jump when it fills.

### Loading

- One skeleton per screen (`SkeletonProvider`) that mirrors the real layout, with bars one surface step lighter than their host (`plate-bright`). One shared shimmer runs across all of them; under Reduce Motion they are still. Skeletons are hidden from VoiceOver.
- A centered spinner only when there is no layout to mirror.

### Errors and retry

- An error never looks like an empty state.
- Keep it neutral: a degraded card gets a grey left rail (`ink-3`). Red (`negative`) is only for form errors; amber (`attention`) is for waiting.
- Every error offers a real 44pt "Try again", except "not found" or "not yours", which offers "Back".
- Reads that happen in the background fail quietly. The offline banner covers lost connection, so screens do not repeat it.

### Full-screen media viewer (highlights, match film)

- Always dark, whatever the app theme, on the on-media colors, status bar included.
- The controls and labels are one layer that fades together (150ms).
- It opens by zooming out of the tapped tile, closes with a swipe down, and moves between reels with the cube turn.
- One red button: Share, in the side rail.
- With a screen reader on there is no hold to pause; use the play and pause control.
- A reel that cannot play shows its poster and a badge for 1.5 seconds, then skips ahead.
- Sheets open over the viewer and pause its gestures while open.

## Before you hand a design over

- [ ] It is on a "Proposed (<date> <topic>)" page of the one canvas, with a `00-Map` board, and nothing changed on "Current app".
- [ ] Every color, size and component comes from this design system; nothing invented.
- [ ] Every state is drawn: loading, empty, low data, error, offline, in flight, success, Reduce Motion, large text.
- [ ] The light theme works and the contrast minimums hold in both themes.
- [ ] One red button per screen; no gain or loss shown by color alone; nothing under 10px; touch targets 44pt.
- [ ] Every animation is in the Motion registry, or a new row is proposed for it.
- [ ] The copy deck lists every string with a copy id, and the spec is linked.
- [ ] The product principles hold (or the proposal asks for an owner decision on the one it breaks).
- [ ] Someone who did not draw it has reviewed it against the code and the spec.
