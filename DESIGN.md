# ELO RATED Design System

> This document is the consolidated ELO RATED brand book. It carries the same text as the live Design System artifact "ELO RATED Design System", https://claude.ai/artifact/NkvxzxKo3R7acP5j6aRTTe (version `1797354650-2f60`, 2026-12-15), whose files are mirrored in [design/system/project/](design/system/project/) (see [design/system/README.md](design/system/README.md) for how to update both). Tokens live in [design/system/project/tokens.json](design/system/project/tokens.json); component cards in `design/system/project/components/`. **Code wins:** values come from [apps/mobile/lib/tokens.ts](apps/mobile/lib/tokens.ts) and [apps/mobile/lib/motion/tokens.ts](apps/mobile/lib/motion/tokens.ts); where this document and the code disagree, fix the document. Screens are drawn on the "ELO RATED Native Screens" canvas, https://claude.ai/artifact/PJWm2WeqsG56HS13jHsd5D.

ELO RATED is a ranked-match app for Brazilian jiu-jitsu. Athletes go live in the **Arena**, challenge someone close to their rating and weight, roll, confirm the result, and watch their **ELO** move. Every match is ranked. The product should feel like premium sports tech (think timing screens and broadcast graphics): dark, precise, data-forward, and quiet until something real happens.

This system describes the mobile app (`apps/mobile` in jits_web), which is the source of truth. Web appears only as parity notes. Read this page first. If you are designing something new (a screen, a flow or a redesign), read [Designing new screens](#designing-new-screens) next: it holds the process, the product principles and the screen patterns every new design follows. Designing opens with [Using this with Claude](#using-this-with-claude): ready-to-copy prompts for designing with Claude. The sections, in reading order: [Designing new screens](#designing-new-screens), [Color](#color), [Typography](#typography-1), [Layout](#layout), [Motion](#motion-1), [Accessibility](#accessibility), [Components](#components), [Conformance](#conformance), [Legacy](#legacy-retired-wp4).

## Voice and copy

- **Speak like the mat, not like a dashboard.** Short, active, second person, no exclamation marks: "Go live", "Closest match", "Nobody else on the mat", "You are live", "Know someone who'd beat you? Invite them."
- **Labels you act on are verbs in caps,** set by style rather than typed in caps: ROLL, OPEN, CANCEL, CONFIRM, ACCEPT, DECLINE, CONFIRM RESULT, SHARE MATCH, WATCH FILM. Write the source string in sentence case ("Confirm result") and let the `button` or `action-sm` style uppercase it, so VoiceOver reads words, not letters.
- **Moments are loud and short:** "YOU WON", "GO", "ON AIR", "LIVE". The brand line is "WE ARE / ELO RATED / ARE YOU?" with only "ARE YOU?" in red, on the launch splash.
- **Errors say what failed and what to do,** in plain sentence case: "Could not load dashboard", "Could not save notification settings. Please try again." The retry action is "Try again".
- **Dismissals are soft:** "Not now", "Later". Never guilt the athlete.
- **Numbers are exact and unitized:** ELO as a bare integer (1512), deltas with an arrow and a sign ("▲ +14", true minus U+2212 for losses), weight in pounds: "172.5 LBS" in data strips, "lbs" in prose. Never kg.
- **Names are initials when space is short:** "F·L" with a middle dot.
- **No em dashes** in product copy or docs; use a comma, colon, parentheses or a new sentence. No emoji.

## Visual foundations

- **Dark first.** Design in the `dark` theme (Void); `light` (Paddock) must also work with the same token names.
- **Surfaces step, nothing floats.** Paint the page `void`, chrome (headers, tab bar, Arena strips) `panel`, content `plate`, pressed and selected `plate-bright`. In dark the steps get lighter, in light darker. There are no shadows and no gradients (camera scrims and the steel sheen excepted).
- **Hairlines, not boxes.** Draw every border 1px in `hairline`, `hairline-faint` or `hairline-strong`. Use a 2px `stroke-edge` only for state edges (the active tab, the challenge afterglow) and a 3px `stroke-rail` only for rails (Plate accent, StripShell, the EloTile bar).
- **Sharp corners.** `radius-tag` 2px for tags, chips and small avatars (the 70px profile photo takes `radius-plate`, see Decision 6), `radius-button` 3px for buttons, `radius-plate` 4px for everything else, `radius-sheet` 8px for sheets and modals and never more. Only dots are round (live, status and seek-marker dots); every other control, play buttons and check badges included, takes the radius scale.
- **Ink for content.** Text in `ink`, secondary copy in `ink-2`, mono labels 10px and up in `ink-3`. Every number is `ink` unless it is a delta.
- **Signal Red means "act" or "lose".** Fill ONE primary action per surface with `signal-red`, label it in `on-signal` (never white), press it to `signal-red-lift`. Red text uses `negative` (losses, errors) or `signal-red-text`, never `signal-red`. Red never decorates data, spinners, icons, switches or selections.
- **Gain Green means "gain, win, live".** `gain-green` only for rating increases, wins and LIVE. A ready check, a confirmed result or a finished upload is `ink` with a glyph.
- **Amber means "draw" or "waiting".** `attention` for the draw headline (the verdict DRAW), every draw's negative rating delta (headlines, list rows and match detail alike; a draw's gain stays `gain-green` and a zero stays neutral), pressure score, and pending, processing, paused or disputed states. The D outcome letter in a list stays neutral.
- **Heat is the Arena's alone.** `heat-orange` and `heat-red` appear only on the Arena tab icon's embers and the challenge afterglow.
- **Selected is a surface, not a color.** A selected option steps to `plate-bright` with a `hairline-strong` edge and an `ink` check. Never a red fill.
- **No decorative color.** If a color does not mean one of the above, it is grey.
- **Over media, use the on-media set.** Chrome over the camera, video or a photo uses the fixed `on-media-*` tokens in both themes, with text on `on-media-badge` or the light `on-media-chip`.

## Typography

- `display` (Bebas Neue): the wordmark and display numerals 40px and up (the countdown, the GO slam). Always caps.
- `heading` (DM Sans 700): buttons, tabs, chips, header titles, in caps with tracking; plate titles in sentence case.
- `body` (Inter): prose and helper copy.
- `mono` (JetBrains Mono): every number, with tabular figures, and caps meta labels at `tracking-caps-l` (1.68px) or wider.
- Sizes come from the type scale, never a literal: text steps `micro` 10, `caption` 11, `small` 12, `body` 13, `callout` 14, `subhead` 16, `title` 18, `title-l` 20, `title-xl` 22, `headline` 24, `headline-l` 26, `headline-xl` 28, `headline-2xl` 30, then pinned `display-<px>` steps (36 to 240). Classes `text-<step>`, style props `typeStep("<step>")` (`typeSize("<step>")`, size only, for TextInputs and line-height-free moments), numbers through `<Mono>`, caps labels through `<Label>`.
- 10px is the floor. The text styles in `tokens.json` are the real top combinations; the most common label is `meta-label` (mono 10px, 1.68px tracking, caps).

## Motion

Motion carries meaning or does not exist. Every animation is **Reactive** (a response to touch), a **Moment** (one shot on a real state change, never on mount) or **Ambient** (a loop only while a state is live), runs on the UI thread, has a still Reduce Motion end state, and is listed in the [registry](#registry). The rhythm: `instant` 100ms, `fast` 240ms, `base` 480ms, `slow` 720ms, `pulse` 1400ms, brand ease-out `cubic-bezier(0.22, 1, 0.36, 1)`, press scale 0.97. Never a haptic on a loss or for ambient motion. Previews show the resting end state.

## Iconography

- **lucide** (`lucide-react-native` 1.16 on mobile, `lucide-react` on web): 24-unit grid, no fill, stroke 2, round caps and joins. 75 distinct icons ship; do not mix in another set and do not redraw them.
- **Size:** tab bar icons 18px (`size-tab-icon`), header back chevron 20px, media controls 22 to 28px.
- **Color:** icons take an ink (`ink` active, `ink-3` inactive, `ink-2` for the back chevron), never `signal-red` as decoration. Over media, `on-media-white`.
- **The Arena icon** is lucide `Swords` split into two blade halves so it can carry heat: blade A (polyline `14.5 17.5 3 6 3 3 6 3 17.5 14.5`, lines 13,19 to 19,13; 16,16 to 20,20; 19,21 to 21,19) and blade B (polyline `14.5 6.5 18 3 21 3 21 6 17.5 9.5`, lines 5,14 to 9,18; 7,17 to 4,20; 3,19 to 5,21). At rest it is exactly lucide `Swords`. Live: three 2px embers (two `heat-orange`, one `signal-red`). One to three pending challenges: that many 2.5px `heat-red` embers. More than three: the `CountPill` returns.
- **The logo** is the E·R lettermark: DM Sans Bold letters in `#E8EDF2` with a square Signal Red `#E63946` interpunct, on Void `#0D0F14` (`design/system/project/assets/Logos/`). The wordmark "ELO RATED" has no file: set it live in `display` with `tracking-mark`. The old red-E-with-gold-peak `logo.svg` is retired.

## Consuming this kit

- **Token names** are the kit names in `tokens.json` (`void`, `ink-3`, `signal-red`, `radius-plate`, `space-4`, ...). In a preview or web page they are CSS custom properties of the same name (`var(--void)`, `var(--radius-plate)`, `var(--font-mono)`; dotted steps escape: `var(--space-1\.5)`), and each text style is a class (`.meta-label`).
- **In the RN code** the same values are NativeWind classes (`bg-surface`, `bg-surface-2/3/4`, `text-ink`, `text-ink-2/3`, `text-ink-on-cta`, `bg-cta`, `text-cta`, `text-positive`, `text-negative`, `text-attention`, `border-attention(-rule)`, `bg-heat-orange`, `bg-heat-red`, `border-unseen-ring`, `border-hairline(-faint|-strong)`, `rounded-xs/sm/md/lg`, `font-display/heading/body/mono`, `text-<step>` (`text-micro` ... `text-display-240`), `tracking-caps(-l|-xl)`, `tracking-code`); [Color](#color) lists the mapping. JS call sites use `useThemedTokens()`, `usePalette()` or `ON_MEDIA` (= `onMediaTokens`).
- **Units:** every length is device px at **NativeWind rem = 14px** (one spacing step = 3.5px; `p-4` = 14px). Arbitrary `[Npx]` values stay literal. Web renders the same class at rem 16.
- **Where the code lives (jits_web):** colors `apps/mobile/lib/tokens.ts` (the source of truth; web `apps/web/app/design-system/tokens.css` mirrors it), classes `apps/mobile/tailwind.config.js`, match-flow palette `apps/mobile/lib/theme/palette.ts`, motion `apps/mobile/lib/motion/`, primitives `apps/mobile/components/ui/elo-system/`, Arena `apps/mobile/components/arena/`, chrome `apps/mobile/components/layout/`.
- **Screens:** the ELO RATED Native Screens canvas (https://claude.ai/artifact/PJWm2WeqsG56HS13jHsd5D) mirrors the shipped app on its "Current app" page; draw boards from this kit's tokens at 390px wide, dark. New designs go on a proposed page and follow [Designing new screens](#designing-new-screens).

## Component cards

Forty-one cards, each a static HTML twin of the RN component with a README (`components/<Name>/`); the cover (`components/Cover/`) is a preview only and is not counted. Cards marked target draw the WP end state; their READMEs show today's code too. The tab bar has five tabs: Home, Arena, Film, Rankings, Profile. The third tab's label is FILM; the feature, its route (`matches`) and the specs still call it Matches. The nine signup G·K cards (StepBar, PinnedCtaBar, InsetFormGroup, SegmentedControl, GroupErrorLine, ConsentBlock, PushPrimingCard, PhotoAvatar and ThemeSwitch, added 2026-12-18 for epic jits-643p) are mobile only, draw Void and Paddock side by side, and are built but not shipped until the new signup goes live behind its flag.

| Family | Cards |
|---|---|
| Actions | Button, OutlineAction, PinnedCtaBar (signup, mobile only) |
| Status | MetaTag, LivePill (with LiveDot), CountPill (with tab badges), StatusChip (the header status chip), FilmStatus (the upload strip and the Film status plate) |
| Data | EloTile, RollingNumber (settled frame), DeltaChip, ListRow (match, rank, participant, activity and notification rows) |
| Navigation | TabBar (with the Arena icon's embers), AppHeader, Chip (shipped, WP2), SectionHeader, StepBar (signup, mobile only) |
| Surfaces | Plate, Sheet (shipped, WP1), YourNumbersSheet, PushPrimingCard (signup, mobile only) |
| Feedback | Toast, Skeleton, EmptyState (with the error state), Banner (offline, milestone, timekeeper and Home action cards) |
| Forms | FormField (with Switch), SearchSelect (with the gym row), InsetFormGroup, SegmentedControl, GroupErrorLine, ConsentBlock, ThemeSwitch (signup, mobile only) |
| Media | ReelTile (with the reel carousel), StoriesViewer (the full-screen highlights viewer's chrome), MatchFeedCard |
| Identity | Avatar, PhotoAvatar (signup, mobile only) |
| Arena | OnAirStrip, ChallengeStrip |
| Match flow | Countdown, RatingMoment |

## Decisions

Each decision carries its status: **Decided** (settled, and the code follows it), **Shipped** (decided and built in a work package), or **Open** (the kit's default is in force until the owner confirms or changes it).

1. **Source of truth (Decided):** `apps/mobile/lib/tokens.ts` and `lib/motion/tokens.ts`; web `tokens.css` mirrors them (the old DESIGN.md claimed the reverse; the drift test, `tokens-mirror-drift.test.ts`, treats mobile as the source).
2. **Units (Decided):** device px at rem 14.
3. **Theme order (Decided):** `dark` first, then `light`.
4. **Color set (Shipped, WP7):** the 17 core tokens plus `attention` (amber, scoped to draws, pressure and pending, processing, paused or disputed states, as the code does), `heat-orange` and `heat-red` (Arena heat only), the semantic alias `unseen-ring` (= `ink`, the unwatched-reel ring), and the `on-media-*` set (one source, `onMediaTokens` in `lib/tokens.ts`, behind both `ON_MEDIA` and `BROADCAST` since WP7). Legacy shadcn colors are not kit tokens.
5. **Display numerals (Open):** Bebas Neue is allowed for numerals 40px and up as brand moments (countdown 240px, GO 116px, the wordmark); every other number is mono. Face-off weights are 36px Bebas today (`display-36`, `faceoff-top.tsx:112,139`): either raise them to 40px or accept 36px as the floor.
6. **Radius scale (Decided; avatar shape Open):** 2 tag, 3 button, 4 plate (default), 8 sheets and modals maximum; dots round. Avatars: the code's `Avatar32` is a 2px-radius square and the profile photo (`ProfileAvatar`, `components/profile/profile-avatar.tsx:30`) is a 70px square on device (`h-20 w-20` at rem 14; the code comment says 80) at `radius-plate` (4px), while the old DESIGN.md said avatars stay circular; the kit follows the code (square) until decided.
7. **Shadows (Decided):** none; no shadow family.
8. **Weight unit (Decided):** lbs (code truth; DESIGN.md's kg was wrong).
9. **Selected state (Shipped, WP2):** `plate-bright` plus a `hairline-strong` edge and an `ink` check, never a red fill (jits-3eeg.3: `selectionSurface()` and `SelectCheck` in `components/ui/elo-system/selection.tsx`; `hairline-strong` alone is below 3:1, so the surface step and the glyph are required).
10. **Motion values (Decided):** they live in the [Motion](#motion-1) section (the format has no motion family).
11. **Logo (Decided):** the E·R lettermark SVGs; the old `apps/web/public/logo.svg` is retired; the wordmark is live Bebas Neue text, no file.
12. **Wizard progress segments (Open):** the segments in `signal-red` (MF-8) and the "VS" in red display type (MF-12) are treated as brand chrome until decided. The same brand chrome covers your-side accent and you-mark next to the VS: the red accent block and dot on your side of the face-off (`faceoff-top.tsx`) and the 4px you-mark beside the broadcast VS on the live screen (`athlete-bar.tsx`, `live-you-mark`). Identity red appears only beside the VS; anywhere else "you" is `ink` (the result form's YOU label is ink since WP2). WP2 kept all of these red under this decision; the color guard test (`color-semantics-guard.test.ts`) allowlists them by name, so changing the decision is an allowlist edit plus those classes.
13. **Destructive button (Shipped, WP3):** `Button` `variant="destructive"`, an outline in `negative` (border and label; 6.28:1 on `void` dark, 6.37:1 light), never a second red fill (`components/ui/elo-system/button.tsx`). Used on Delete account, the block confirm in the moderation sheet and the admin timekeeper review.
14. **Chip selected state (Shipped, WP2):** `plate-bright` fill, `hairline-strong` border, `ink` label, no red square (bead jits-3eeg.3). On this compact control the label's step from `ink-2` to `ink` stands in for the check glyph. The result OutcomeToggle (Submission / Draw) is the other compact segmented control under this exception: its icon and label step from `ink-3` to `ink`.
15. **Circular elements (Decided, D-6; fixes Open):** only dots are round: live dots, status dots, seek markers and the unread dot on a notification (`notification-item.tsx:74`). Avatars are square (as code). Still round in code and non-conforming, each to take `radius-plate` / `radius-tag` when its package touches it: the 72px play buttons (`match-detail/match-hero.tsx:56` and `film-room/player-controls.tsx:57`, radius 36), the round seek thumb (`film-room/seek-bar.tsx:97`), the round check badges in the match flow (R3 FR-8: `match-flow/steps/confirm-step-panels.tsx:116,120`, `match-flow/steps/ready-panel.tsx:37`) and the round radio on the admin unlisted gym card (`admin/unlisted-gym-entry-card.tsx:37`). The Film feed card's play glyph is already square (4px).
16. **Centered modals (Decided, D-4, WP1):** sheets are the default modal. The challenge prompt is a centered card by decision (jits-02vo.3). WP1 settled the rest (R3 SH-5): a centered dialog is the exception for a blocking prompt that must be answered (the challenge prompt, the start-blocked notice, the go-live location prompt) and for a short read-only overlay with no actions (Compare Stats); anything else with actions or a list is a sheet (see Components, Inputs and overlays).
17. **Contrast on media (Decided, WP7):** on-media text sits on `on-media-badge` or the light `on-media-chip` only (see [Color](#color)). The remaining text-on-tag sites wait for jits-3eeg.9 (see Conformance).
18. **Draws (Decided 2026-10-02, WP2; extended 2026-12-15):** amber (`attention`) marks the draw headline: the verdict DRAW (the verdict step and the confirm banner), and the draw delta in the rating moment, `DeltaChip`, the `EloTile` draw tone and the stakes strip. Owner decision 2026-12-15, extending the 2026-10-02 decision: a draw's NEGATIVE rating delta is amber everywhere, never loss red (a draw is not a loss), including the list rows (MatchCard history rows on Home and Profile, the Film feed card's meta row, the athlete profile history rows, the admin no-match video rows) and the match detail result delta. A draw's positive delta stays `gain-green` and a zero change stays neutral. The D outcome letter in lists (`OutcomeTag`, the Film feed card's outcome tag) stays neutral (`ink-3` / on-media `text`, with a `hairline-strong` edge): a list is not a headline. In code this is on development and ships with the next OTA (fix/design-conformance-drift; `DeltaNumber` takes a `draw` prop).
19. **Input focus (Decided 2026-10-02, WP2):** a focused input takes a neutral `ink-2` edge at the same 1px stroke (6.27:1 on dark `plate`, 5.82:1 on light), never `signal-red`, so focus and error (`negative`) no longer look alike (`AuthFormField`, `EloTextInput`).
20. **Default theme (Decided 2026-12-18):** System: a new install follows the phone (Auto in the Welcome ThemeSwitch); a stored choice is kept, so existing athletes keep what they set. Order of the switch: Auto, Light, Dark (`components/ThemeSwitch`).
21. **Required consent checkbox edge (Decided 2026-12-18):** `ink-3`, because `hairline-strong` is 2.23:1, below the 3:1 non-text minimum (`ink-3` is 6.40:1 light and 6.14:1 dark on `void`). Scoped to the signup consent boxes (`components/ConsentBlock`); the old wizard's Terms box keeps its look while the old signup stays behind the flag. A missed box takes a `negative` edge.

## Not synced

Not carried into tokens: web-only values (the web `--size-*` type scale, the web z-index ladder, web `--opacity-*`, the shadcn `--chart-*` slots), `palette.ts` match-flow mirrors (`winRule`, `secondaryBg`, `secondaryBgPressed`, `track`), and the push accent `#ef4444` in `app.json` (native config). Components are static HTML twins hand-written from the RN sources (React Native cannot run in the preview frame); no bundle was built.

## Designing new screens

How the team designs something new for the ELO RATED app: where the work goes, the product rules every design keeps, and the screen patterns to start from. It is written for everyone who designs: Mattie, Thomas, and Claude (in Claude Design or as an agent). Plain product language comes first; the exact token or file name follows in parentheses for whoever builds it.

Two links hold all the design work:

- **The canvas, "ELO RATED Native Screens":** https://claude.ai/artifact/PJWm2WeqsG56HS13jHsd5D. Every screen design lives here, the real app and every proposal.
- **This design system, "ELO RATED Design System":** https://claude.ai/artifact/NkvxzxKo3R7acP5j6aRTTe. The colors, type, spacing, motion and component cards every design is built from.

### Using this with Claude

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

### How a new design gets made

1. **Draw in the one canvas.** Every design goes on "ELO RATED Native Screens". Never start a new canvas. (Agents: always publish to it with its URL; a publish without one makes a new, disconnected canvas.)
2. **New ideas go on a proposed page, never on "Current app".** Make a page named "Proposed (<date> <topic>)", for example "Proposed (Oct 6 Matches tab)". The "Current app" page shows only what the shipped app does today. It changes only when code ships (after a release, only the boards that release touched are redrawn), and it never holds proposals or sticky notes. Review feedback goes in the canvas comments or on the proposed page.
3. **Name the boards so a round reads as one set.** Boards are `P-<ROUND>-NN-Name` (the Oct 4 video status round is `P-VS-*`, the Matches tab round `P-MT-*`, the Stories viewer round `P-SV-*`). Start each round with a `00-Map` board, 1440 wide, that says the decision being asked for, the flow, what changes, what stays, what is decided and what is open. Lay the boards out in rows, with a short title note above each row.
4. **Boards are phone-sized and dark first.** Draw at 390 px wide in the dark theme. The light theme (Paddock) must also work with the same token names, so check light against the contrast tables in [Accessibility](#accessibility).
5. **Build from this design system.** Use its colors, sizes and component cards; never invent a color, and take every size from the scales in [Typography](#typography-1) and [Layout](#layout). When this system and the app's code disagree, the code wins (`apps/mobile/lib/tokens.ts`).
6. **Write like the app talks.** Follow the [Voice and copy](#voice-and-copy) rules: short and active, spoken like the mat and not like a dashboard; source strings in sentence case (the style sets action labels in caps); errors that say what failed and what to do; soft dismissals ("Not now"); exact numbers with units; no exclamation marks, no em dashes and no emoji.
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

### Product principles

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

### Things that are easy to get wrong

- **The third tab is labeled FILM.** In code its route is still `matches`, and the specs and the canvas call the feature Matches. Label it FILM on screen; call the feature Matches in specs.
- **The Stories viewer replaced the vertical viewer.** The Matches tab proposal's vertical swipe viewer (board P-MT-08) is no longer the reference; draw the Flat Stories viewer.
- **"Current app" is synced per release, not continuously.** It mirrors the shipped code as of its last sync. Drift since then is reported every weekday in a GitHub issue labeled `canvas-drift`, so check that issue before treating a board as exact.
- **The rules describe the target.** A few spots in the shipped code still break them; [Conformance](#conformance) lists them under "Known code drift (do not copy)". Draw the system's version, not the drift.

### Screen patterns

Start a new screen from the pattern that fits it.

#### Tab root (Home, Arena, Film, Rankings, Profile)

- The screen is the darkest surface (`void`) edge to edge. The header sits outside the scroll.
- The header (`BrandHeader`, 56pt plus the top safe area, on `panel` with a `hairline` bottom edge, 16px side margins) has the "ELO RATED" wordmark, a thin rule and the athlete's rating on the left (tapping the rating opens Your numbers), and the status chip then the notification bell on the right. Nothing else goes in it, and there is no visible tab title (each tab keeps an accessibility-only heading).
- The content scrolls with 16px side margins, 24px at the top, 20px between sections and room for the tab bar at the bottom (`PageContainer`). Pull to refresh uses a neutral spinner (`ink-3`).
- Pushed screens (a match, an athlete, settings) use the other header (`AppHeader`): a centered title and a back button, no wordmark or rating.
- One red button per screen. On Home that is the one thing the athlete should do next (resume a match, start practice).

#### Lists (the Film tab, Rankings)

- The Film tab is one long list: a header with the record strip (for example `21 MATCHES · 14W 6L 1D · 1487`), the highlights carousel and the filter chips, then match cards one per row, full width, grouped under month headers (`SEPTEMBER 2026 ──── 6 MATCHES`). More matches load as you scroll, with a spinner, or a retry at the bottom if loading fails.
- Rankings switches between Fighters and Gyms with chips, filters by gender, and lists rank rows with the leader marked by a red rule on the left.
- In a list, tags and chips are neutral; gain and loss color goes on the numbers only.

#### Empty states

- Show a ghost of the real screen (dashed outlines, dimmed silhouettes of the cards that will appear), not a blank panel or an illustration.
- Sentence case, no exclamation marks.
- One action at most. Never add a red button to an empty state on Home.
- A section that waits on a feature flag holds an empty slot of the same height, so the screen does not jump when it fills.

#### Loading

- One skeleton per screen (`SkeletonProvider`) that mirrors the real layout, with bars one surface step lighter than their host (`plate-bright`). One shared shimmer runs across all of them; under Reduce Motion they are still. Skeletons are hidden from VoiceOver.
- A centered spinner only when there is no layout to mirror.

#### Errors and retry

- An error never looks like an empty state.
- Keep it neutral: a degraded card gets a grey left rail (`ink-3`). Red (`negative`) is only for form errors; amber (`attention`) is for waiting.
- Every error offers a real 44pt "Try again", except "not found" or "not yours", which offers "Back".
- Reads that happen in the background fail quietly. The offline banner covers lost connection, so screens do not repeat it.

#### Full-screen media viewer (highlights, match film)

- Always dark, whatever the app theme, on the on-media colors, status bar included.
- The controls and labels are one layer that fades together (150ms).
- It opens by zooming out of the tapped tile, closes with a swipe down, and moves between reels with the cube turn.
- One red button: Share, in the side rail.
- With a screen reader on there is no hold to pause; use the play and pause control.
- A reel that cannot play shows its poster and a badge for 1.5 seconds, then skips ahead.
- Sheets open over the viewer and pause its gestures while open.

### Before you hand a design over

- [ ] It is on a "Proposed (<date> <topic>)" page of the one canvas, with a `00-Map` board, and nothing changed on "Current app".
- [ ] Every color, size and component comes from this design system; nothing invented.
- [ ] Every state is drawn: loading, empty, low data, error, offline, in flight, success, Reduce Motion, large text.
- [ ] The light theme works and the contrast minimums hold in both themes.
- [ ] One red button per screen; no gain or loss shown by color alone; nothing under 10px; touch targets 44pt.
- [ ] Every animation is in the Motion registry, or a new row is proposed for it.
- [ ] The copy deck lists every string with a copy id, and the spec is linked.
- [ ] The product principles hold (or the proposal asks for an owner decision on the one it breaks).
- [ ] Someone who did not draw it has reviewed it against the code and the spec.

## Color

Color in ELO RATED is semantic and scarce. Surfaces carry hierarchy, ink carries content, and three colors carry meaning: Signal Red (act, or lose), Gain Green (gain, win, live) and amber `attention` (a draw, or something waiting). Everything else is grey. There is no decorative color.

Every value below is exact from `apps/mobile/lib/tokens.ts` (the source of truth, guarded by `__tests__/lib/tokens-mirror-drift.test.ts`), `apps/mobile/lib/theme/palette.ts`, and the Arena icon constants. The web file `apps/web/app/design-system/tokens.css` mirrors the 17 core values byte for byte.

### Themes

- **`dark` (Void) is the default and the first theme.** The app paints dark before first paint (`colorScheme.set("dark")`, `app/_layout.tsx:64`), restores a stored preference, and offers Light, Dark and System on the Profile tab (the Account section, `components/profile/account-section.tsx`).
- **`light` (Paddock)** is fully supported with the same token names.
- In dark, surfaces step **lighter** as they lift; in light they step **darker**. The extreme surface (`plate-bright`) sets the contrast floor for every ink in both themes.

### Core tokens (17)

| Token | Dark | Light | Tailwind class (mobile) | tokens.ts key | Role |
|---|---|---|---|---|---|
| `void` | `#0D0F14` | `#F8FAFC` | `bg-surface` | `bgPrimary` (`darkTokens` / `lightTokens`) | Page background |
| `panel` | `#13151B` | `#E8EBF0` | `bg-surface-2` | `bgSecondary` (`darkTokens` / `lightTokens`) | Header bars, tab bar, Arena strips, modal cards |
| `plate` | `#1E222B` | `#DEE2E9` | `bg-surface-3` | `bgElevated` (`darkTokens` / `lightTokens`) | Plates, cards, toasts, chips, inputs |
| `plate-bright` | `#262A34` | `#D2D7E0` | `bg-surface-4` | `bgElevatedHover` (`darkTokens` / `lightTokens`) | Pressed, focused and selected surfaces |
| `ink` | `#E8EDF2` | `#0D0F14` | `text-ink` | `textPrimary` (`darkTokens` / `lightTokens`) | Default text and all data values |
| `ink-2` | `#9CA3AF` | `#4B5563` | `text-ink-2` | `textSecondary` (`darkTokens` / `lightTokens`) | Secondary copy, header titles |
| `ink-3` | `#8D929D` | `#575C68` | `text-ink-3` | `textTertiary` (`darkTokens` / `lightTokens`) | Meta labels, helper text, inactive tabs |
| `on-signal` | `#0D0F14` | `#0D0F14` | `text-ink-on-cta` | `textOnAccent` (`darkTokens` / `lightTokens`) | Label on a red fill |
| `signal-red` | `#E63946` | `#E63946` | `bg-cta`, `border-cta` | `accentCta` (`darkTokens` / `lightTokens`) | Brand red: CTA fill and rules, never text |
| `signal-red-text` | `#EC6A74` | `#AC2B34` | `text-cta` | `accentCtaText` (`darkTokens` / `lightTokens`) | Red tuned for text |
| `signal-red-lift` | `#F0556B` | `#F0556B` | `bg-cta-hover` | `accentCtaHover` (`darkTokens` / `lightTokens`) | Pressed CTA fill |
| `gain-green` | `#22C55E` | `#116A33` | `text-positive`, `bg-positive` | `statePositive` (`darkTokens` / `lightTokens`) | Gains, wins, live |
| `negative` | `#EC6A74` | `#AC2B34` | `text-negative` | `stateNegative` (`darkTokens` / `lightTokens`) | Losses, errors, destructive |
| `neutral` | `#8D929D` | `#575C68` | (use `text-ink-3`) | `stateNeutral` (`darkTokens` / `lightTokens`) | No change |
| `hairline` | `rgba(107, 114, 128, 0.45)` | `rgba(13, 15, 20, 0.22)` | `border-hairline` | `borderHairline` (`darkTokens` / `lightTokens`) | Standard 1px border |
| `hairline-faint` | `rgba(107, 114, 128, 0.20)` | `rgba(13, 15, 20, 0.11)` | `border-hairline-faint` | `borderHairlineFaint` (`darkTokens` / `lightTokens`) | Faintest divider |
| `hairline-strong` | `rgba(107, 114, 128, 0.62)` | `rgba(13, 15, 20, 0.34)` | `border-hairline-strong` | `borderHairlineStrong` (`darkTokens` / `lightTokens`) | Chips, actions, avatars, selected edge |

The mobile CSS variables behind the classes are the web names (`--bg-primary`, `--text-tertiary`, `--accent-cta-text`, ...), written by `lib/theme/theme-provider.tsx` (`buildVars`, which also writes `--attention`, `--attention-rule`, `--heat-orange`, `--heat-red` and the alias `--unseen-ring`). One class is remapped on purpose: `text-cta` resolves to `--accent-cta-text`, while `bg-cta` and `border-cta` stay the brand red (`tailwind.config.js` `theme.extend.textColor.cta`).

### Sub-palettes

#### Attention (amber)

| Token | Dark | Light | Source |
|---|---|---|---|
| `attention` | `#F59E0B` | `#92400E` | `lib/tokens.ts` key `attention`; Tailwind `text-attention`, `border-attention`, `bg-attention` |
| `attention-rule` | `rgba(245,158,11,0.7)` | `rgba(146,64,14,0.6)` | `lib/tokens.ts` key `attentionRule`; Tailwind `border-attention-rule` |

Amber marks the draw headline (the verdict DRAW and the draw delta), a draw's negative rating delta wherever it shows, list rows and match detail included (decided 2026-12-15, extending 2026-10-02; a draw's gain stays `gain-green`, a zero stays neutral and a D letter in a list stays neutral), and pressure score, and the states that are waiting on something: pending, processing, paused, disputed (decided 2026-10-02). The CSS vars are `--attention` and `--attention-rule`, written by `theme-provider.tsx` like the core set; `usePalette().amber` / `.amberRule` and `useAmber()` (`components/match-detail/use-amber.ts`, which returns `text-attention` / `border-attention`) read the same token. Light mode uses amber-800 because amber-500 does not reach 4.5:1 on the light plates. Amber is never decoration: the launch splash's gold cap (`splash-reveal.tsx`, the dark `attention` value) is the one sanctioned exception, a brand moment, and is not to be copied.

#### Heat (Arena only)

| Token | Value (both themes) | Source |
|---|---|---|
| `heat-orange` | `hsl(25, 95%, 53%)` (`#F97415`) | `lib/tokens.ts` key `heatOrange`; Tailwind `bg-heat-orange` (the legacy `brandOrange` with the same value was deleted by WP4) |
| `heat-red` | `#EC6A74` | `lib/tokens.ts` key `heatRed`; Tailwind `bg-heat-red` (`arena-tab-icon.tsx` `HEAT_EMBER_RED` reads it) |

Heat colors draw Arena heat and nothing else: the live embers (two `heat-orange`, one `signal-red`), the countable embers (`heat-red`), the blade clash spark (`signal-red`) and the challenge afterglow edge. Both are fixed across themes and both fall below 3:1 on every light surface (see [Accessibility](#accessibility)).

#### Semantic aliases

| Token | Dark | Light | Source |
|---|---|---|---|
| `unseen-ring` | `#E8EDF2` | `#0D0F14` | `lib/tokens.ts` key `unseenRing` (alias of `ink`, same value); Tailwind `border-unseen-ring` |

A semantic alias carries the same value as its base token and exists so a guard can assert what a mark means. `unseen-ring` is the 2px ring on an unwatched reel tile, separated from the poster by a 2px surface gap (design review ruling 2026-10-06, specs/matches-tab). It is never Signal Red: Home keeps its one red CTA.

#### On-media (fixed, over camera, video and photos)

Chrome over a camera preview, a video or a photo does not follow the app theme. ONE source holds it: `onMediaTokens` in `apps/mobile/lib/tokens.ts`. `ON_MEDIA` (`lib/theme/palette.ts`) is that object, and the live screen's `BROADCAST` (`components/match-flow/live/broadcast-tokens.ts`) maps its own key names onto it (merged in WP7, jits-3eeg.8, with every rendered value unchanged). Kit name = `on-media-` plus the kebab-cased key; the drift test locks this table to the code.

| Token | Value | `onMediaTokens` / `ON_MEDIA` key | `BROADCAST` alias |
|---|---|---|---|
| `on-media-white` | `#FFFFFF` | `white` | `white` |
| `on-media-text` | `#E8EDF2` | `text` | `inkDark` |
| `on-media-text2` | `rgba(232,237,242,0.72)` | `text2` | `body72` |
| `on-media-text-dim` | `rgba(232,237,242,0.62)` | `textDim` | `dim62` |
| `on-media-text3` | `rgba(232,237,242,0.55)` | `text3` | (none) |
| `on-media-tag-text` | `rgba(255,255,255,0.85)` | `tagText` | `tagText` |
| `on-media-strong` | `rgba(255,255,255,0.40)` | `strong` | `glassBorder` |
| `on-media-cta` | `#E63946` | `cta` | `cta` |
| `on-media-red` | `#F0556B` | `red` | `ctaHover` |
| `on-media-red-rule` | `rgba(240,85,107,0.7)` | `redRule` | (none) |
| `on-media-win` | `#22C55E` | `win` | (none; `LivePill` `onDark` reads it) |
| `on-media-amber` | `#F59E0B` | `amber` | `amber` |
| `on-media-amber-rule` | `rgba(245,158,11,0.7)` | `amberRule` | (none) |
| `on-media-amber-rule-soft` | `rgba(245,158,11,0.5)` | `amberRuleSoft` | `amberRule` |
| `on-media-amber-soft` | `rgba(245,158,11,0.16)` | `amberSoft` | `amberSoft` |
| `on-media-amber-spent` | `rgba(245,158,11,0.22)` | `amberSpent` | `amberSpent` |
| `on-media-black` | `#000000` | `black` | `black` |
| `on-media-ground` | `#0D0F14` | `ground` | `ground` |
| `on-media-track` | `rgba(255,255,255,0.18)` | `track` | (none) |
| `on-media-glass` | `rgba(255,255,255,0.08)` | `glass` | (none) |
| `on-media-glass-strong` | `rgba(255,255,255,0.12)` | `glassStrong` | `glassFill` |
| `on-media-glass-pressed` | `rgba(255,255,255,0.20)` | `glassPressed` | `glassFillPressed` |
| `on-media-tag` | `rgba(0,0,0,0.45)` | `tag` | (none) |
| `on-media-tag-soft` | `rgba(0,0,0,0.40)` | `tagSoft` | `tagFill` |
| `on-media-badge` | `rgba(0,0,0,0.88)` | `badge` | (none) |
| `on-media-scrim` | `rgba(0,0,0,0.55)` | `scrim` | `savingDim` |
| `on-media-dim` | `rgba(0,0,0,0.35)` | `dim` | `startingDim` |
| `on-media-slab` | `rgba(13,15,20,0.92)` | `slab` | `slab` |
| `on-media-tally-glass` | `rgba(13,15,20,0.72)` | `tallyGlass` | `tallyGlass` |
| `on-media-chip` | `rgba(232,235,240,0.96)` | `chip` | `plate` |
| `on-media-chip-border` | `rgba(13,15,20,0.34)` | `chipBorder` | `plateBorder` |
| `on-media-chip-track` | `rgba(13,15,20,0.25)` | `chipTrack` | `track` |
| `on-media-ink` | `#0D0F14` | `ink` | `ink` |
| `on-media-ink3` | `#575C68` | `ink3` | `ink3` |
| `on-media-ink-red` | `#AC2B34` | `inkRed` | `ctaText` |

**The on-media contrast rule:** on-media TEXT sits only on `on-media-badge` (the light inks: white, text, text2, text-dim, text3, tag-text, red, win, amber) or on the light `on-media-chip` (the dark inks: ink, ink3, ink-red). Those two grounds hold 4.5:1 whatever frame is under them. `on-media-tag`, `tag-soft`, `scrim`, `dim` and the glass fills are grounds for marks and controls; text on them depends on the frame (tag text over a white frame is about 2.9:1). `on-media-text3` is a label and mark tint: as text it belongs on the badge only. See [Accessibility](#accessibility) for the numbers.

### Usage rules

- Paint pages `void`, chrome `panel`, content `plate`, pressed and selected `plate-bright`. Never add a shadow to lift something; step the surface instead.
- Set text in `ink`; step down to `ink-2` for secondary copy and `ink-3` for mono labels 10px and up. Every number is `ink` unless it is a delta.
- Fill exactly one primary action per surface with `signal-red`, labelled in `on-signal`. Its pressed fill is `signal-red-lift`.
- Never set text in `signal-red`. Red words use `negative` (losses, errors) or `signal-red-text`.
- Use `signal-red` as a rule only where it means "act" or "the leader": the active tab edge, the accent Plate rail, the EloTile bar, the countdown drain bar, CountPill, the leader rule.
- Use `gain-green` only for rating increases, wins and LIVE. A ready check, a confirmed result, an upload that finished and a recording light are not gains: draw them in `ink` with a glyph.
- Use `attention` for the draw headline (the verdict DRAW on the verdict step and the confirm banner; the draw delta in the rating moment, `DeltaChip`, the `EloTile` draw tone and the stakes strip), for a draw's negative rating delta in every list row and on match detail (MatchCard history rows, the Film feed card's meta row, athlete history rows, admin rows, the match detail result delta; decided 2026-12-15, extending 2026-10-02), pressure, and pending, processing, paused or disputed states; its rules use `attention-rule`. A draw's positive delta stays `gain-green` and a zero stays neutral. The D outcome letter in lists (`OutcomeTag`, poster cards) stays neutral.
- Edge a focused input in `ink-2` (1px, the same stroke as rest), never red: red edges mean an error (`negative`).
- Use `heat-orange` and `heat-red` only on the Arena tab icon and the challenge afterglow.
- Show a selected option with `plate-bright` plus a `hairline-strong` edge and an `ink` check glyph, never a red fill, edge, dot or check: `selectionSurface(selected)` and `SelectCheck` in `components/ui/elo-system/selection.tsx` (shipped in WP2). The Chip and the result OutcomeToggle (compact segmented controls) use the surface step and an `ink` label without the glyph; the match flow uses `usePalette().panel` (the same `plate-bright`) and an `ink` check.
- Tint spinners and pull-to-refresh `ink-3` (`textTertiary`) or `ink-2`, never red. Draw data bars (submission breakdown, weekly activity) in `ink-2` and the leader's rank numeral in `ink`: data is ink, the leader is marked by its red rule.
- Draw a switch with the one neutral look, `switchColors()` in `components/ui/switch.tsx`: `ink` track when on, `ink-3` when off, a `void` thumb. Never a red or green track.
- Tint icons with ink steps (`ink-2`, `ink-3`); a notification or section icon is never red or green.
- `__tests__/components/ui/color-semantics-guard.test.ts` holds every file that still draws Signal Red or Gain Green, with its line count and the reason (a CTA fill, an "act" or leader rule, a negative, a gain, a win, LIVE, Arena heat, brand chrome under Open decision 12); the negative family (`negative`, `stateNegative`, `p.loss`) and the legacy `primary` / `destructive` / `success` classes count as red and green too (the restyled `Badge` keeps `success` for gains and wins only). A new red or green line fails until it is reviewed and listed.
- Draw every border 1px in a hairline color; 2px (`stroke-edge`) and 3px (`stroke-rail`) widths exist only for state edges and rails.
- Over media, use the `on-media-*` set (`ON_MEDIA` or `onMediaTokens`, never a new literal) and keep text on `on-media-badge` or the light `on-media-chip`.

### Known non-tokens in code (not to copy)

- Push notification accent `#ef4444` (Tailwind red-500) in `app.json:131` is not a brand color. The Android channel light in `lib/notifications/register-push.ts` now uses `signal-red` (WP7); the `app.json` value is native config and changes only with the next store build.
- The splash files read the dark tokens (`darkTokens`, `onMediaTokens.white`) instead of hard-coding them (WP7). Their gold cap is the dark `attention` value, a sanctioned one-off for the launch moment, not a pattern.
- `palette.ts` also carries `winRule`, `secondaryBg`, `secondaryBgPressed` and `track` for the match flow; they are JS mirrors, not kit tokens. Its old `selectedBg` (`rgba(230,57,70,0.16)`, a red selection tint) was retired in WP2.
- Legacy shadcn colors (`primary`, `muted`, `card`, `success` and friends) were removed by WP4 and no longer resolve; see [Legacy](#legacy-retired-wp4).

## Typography

Four families, each bound to one job. The font tells you what kind of thing you are reading: a brand moment, a label you can act on, prose, or a number.

| Family token | Font | Weights shipped | Job | Mobile classes |
|---|---|---|---|---|
| `display` | Bebas Neue | 400 | The wordmark and display numerals 40px and up | `font-display` |
| `heading` | DM Sans | 700, 500, 400 | Headings, UI labels, buttons, tab labels, chips | `font-heading` (700), `font-heading-medium`, `font-heading-regular` |
| `body` | Inter | 400, 400 italic, 500 | Prose, helper copy, toasts' descriptions; the italic is for emphasis inside the legal documents only | `font-body`, `font-body-italic`, `font-body-medium` |
| `mono` | JetBrains Mono | 400, 500, 700 | ALL numbers (tabular-nums) and caps meta labels | `font-mono`, `font-mono-medium`, `font-mono-bold` |

Sources: `apps/mobile/tailwind.config.js` `theme.extend.fontFamily` (families), `apps/mobile/app/_layout.tsx:67-80` (`useFonts`, ten faces from `@expo-google-fonts/*`: bebas-neue 0.4.1, dm-sans 0.4.2, inter 0.4.2, jetbrains-mono 0.4.1; the tenth, `Inter_400Regular_Italic`, renders emphasis in the legal documents, `components/legal/legal-document.tsx`, jits-rog5.8). The kit's `fonts/` folder holds those exact ten TTFs. React Native cannot synthesize weights, so each weight is its own family name (`DMSans_700Bold`, ...) and `font-semibold` / `font-medium` classes do nothing but fall back to the system font: never use them.

### Rules

- Set every size from the [type scale](#type-scale): a `text-<step>` class or, in a style prop, `typeStep("<step>")`. Never a literal (`text-[13px]`, `fontSize: 13`). The typography guard test fails on any new literal.
- Set every number in `mono` with tabular figures: ELO, deltas, ranks, records, weights, timers, counts, step counters ("Step 2 / 3"). Numbers keep tabular figures while they roll. `<Mono>` does this for you.
- The one exception: `display` (Bebas Neue) may set a numeral at 40px and up when it is a brand moment, namely the face-off countdown (240px) and the GO slam (116px). Face-off weights are 36px Bebas today (`faceoff-top.tsx:112,139`), recorded under [Decisions](#decisions) (item 5, open).
- Set labels you act on (buttons, tabs, chips, header titles) in `heading`, uppercase, with tracking.
- Set small metadata in `mono`, uppercase, at `tracking-caps-l` (1.68px) or wider. A caps label with no tracking is a bug (R3 TY-3); `<Label>` cannot render one.
- 11px mono data lines in strips (a name, a countdown, stakes, a booked time: the Mat Board strip lines, ConfirmStrip, the Closest stakes, the booked strip) stay untracked even when uppercase: caps tracking is for labels, and a data line carries a name or figures that must not truncate (the kit ChallengeStrip card). The 10px section labels and counts beside them keep `tracking-caps-l` or wider.
- Set prose in `body`. A number inside a sentence may stay in the sentence, but a number that is the point of the line goes in `mono`: a nested `font-mono` tabular span keeps the sentence whole ("Profile weight saved: **172.5** lbs, for future matches." in `faceoff-top.tsx`, R3 MF-3; `MonoNumbers` in `components/match-detail/highlight/mono-numbers.tsx` does it for every digit run).
- Never set text below 10px (`micro`, the floor). The only sanctioned exception is the CountPill digit (9px, capped at 1.3x Dynamic Type).
- Write the wordmark "ELO RATED" as live Bebas Neue text in `ink` with `tracking-mark`; there is no wordmark file.

### Type scale

One name per size, the same everywhere: the Tailwind class `text-<step>` (`apps/mobile/tailwind.config.js` `theme.extend.fontSize`), the style-prop exports `typeStep("<step>")` (size and line height) and `typeSize("<step>")` (size only, for TextInputs and line-height-free moments) / `TYPE_SCALE` (`apps/mobile/lib/typography.ts`), and the kit (`tokens.json` type group "Scale", styles `text-<step>`). `typography-drift.test.ts` fails if any of them, this page or DESIGN.md disagree. The steps are the sizes the app already used (R1 section 2.3), so most sites move with no pixel change. Sizes are device px, literal on native (NativeWind rem does not apply).

#### Text steps

Copy, labels and inline data, in any family. Line height is about 1.3x up to 16px and 1.2x above; a step brings its line height, and a site that tunes its own (`leading-*`, or `lineHeight` in a style) keeps it.

| Step | Class | Size | Line | Used for |
|---|---|---|---|---|
| `micro` | `text-micro` | 10 | 13 | Caps meta labels, tab labels, chips, strip labels; the 10px floor (117 `text-[10px]` uses before WP5; WP5 moved them to the step). |
| `caption` | `text-caption` | 11 | 14 | Small actions (ROLL), small data, captions (text-[11px]). |
| `small` | `text-small` | 12 | 16 | Secondary body, header titles, small buttons, inline data (text-[12px]). |
| `body` | `text-body` | 13 | 17 | Body copy, the most common size; toast titles (text-[13px]). |
| `callout` | `text-callout` | 14 | 18 | Large body, button labels, athlete names (text-[14px]). |
| `subhead` | `text-subhead` | 16 | 21 | Plate titles, subheads, the large delta (text-[16px]). |
| `title` | `text-title` | 18 | 22 | Screen, step and sheet titles (text-[18px]). |
| `title-l` | `text-title-l` | 20 | 24 | Compare-stats figures, the feedback sheet title (text-[20px]). |
| `title-xl` | `text-title-xl` | 22 | 26 | The rating-moment odometer (Adding Flare), stat figures, the BrandHeader wordmark (22px). |
| `headline` | `text-headline` | 24 | 29 | Profile and competitor names and records (24px). |
| `headline-l` | `text-headline-l` | 26 | 31 | The rating-moment delta chip (Adding Flare), the fight delta (26px). |
| `headline-xl` | `text-headline-xl` | 28 | 34 | Stat figures, the invite code input, practice titles (28px). |
| `headline-2xl` | `text-headline-2xl` | 30 | 36 | Match-flow step headers, the result score input (30px). |

#### Display steps

Brand moments and hero numerals, named by their px because each is pinned to its owner (the Adding Flare moments, EloTile, the Wordmark, the verdicts, the live clock). They never move to fit a layout. Line height is 1.1x (Bebas and JetBrains Mono clip at 1.0 on RN); a moment that tunes its own line height keeps it. Bebas sets numerals only at 40px and up (Open decision 5: the face-off weight at 36px).

| Step | Class | Size | Line | Used for |
|---|---|---|---|---|
| `display-36` | `text-display-36` | 36 | 40 | Face-off weights (Bebas, Open decision 5), EloTile small, the share-card ELO, the practice verdict. |
| `display-40` | `text-display-40` | 40 | 44 | The Film Room title, the invite code, the opponent-ended plate; the 40px Bebas threshold. |
| `display-44` | `text-display-44` | 44 | 48 | EloTile medium, the challenge prompt rating. |
| `display-48` | `text-display-48` | 48 | 53 | Wordmark lg, the result-waiting headline. |
| `display-52` | `text-display-52` | 52 | 57 | The match-detail verdict. |
| `display-60` | `text-display-60` | 60 | 66 | The confirm-step result. |
| `display-64` | `text-display-64` | 64 | 70 | EloTile large. |
| `display-72` | `text-display-72` | 72 | 79 | Wordmark hero, the splash statement, the profile and competitor ELO. |
| `display-80` | `text-display-80` | 80 | 88 | The live clock in landscape, the LOSS and DRAW verdict. |
| `display-88` | `text-display-88` | 88 | 97 | The live clock in portrait. |
| `display-96` | `text-display-96` | 96 | 106 | EloTile hero, the WIN verdict, the countdown numeral minimum. |
| `display-116` | `text-display-116` | 116 | 128 | The GO slam (Adding Flare countdown). |
| `display-240` | `text-display-240` | 240 | 264 | The face-off countdown numeral (Adding Flare). |

### Letter-spacing (tracking)

Mobile tracking is a fixed px value computed at a 14px baseline (`tailwind.config.js` `theme.extend.letterSpacing`, `TRACKING` in `lib/typography.ts`, the kit group "Tracking"), so the same step is proportionally wider on small text than the web's em-based tracking (`tracking-caps-l` on a 10px label is 0.168em on mobile, 0.12em on web). WP5 added only `code`.

| Step | Class | Value (mobile) | Web | Job |
|---|---|---|---|---|
| `tight` | `tracking-tight` | -0.28px | -0.02em | Avoid (-0.02em at 14px). |
| `mark` | `tracking-mark` | -0.07px | -0.005em | The wordmark, live Bebas text. |
| `normal` | `tracking-normal` | 0px | 0em | Default; numbers and prose. |
| `loose` | `tracking-loose` | 0.56px | 0.04em | Loose caps on headings 13px and up (0.04em at 14px). |
| `caps` | `tracking-caps` | 1.12px | 0.08em | Buttons, chips, display caps (0.08em at 14px). |
| `caps-l` | `tracking-caps-l` | 1.68px | 0.12em | Section and meta labels, tab labels: the default caps label (0.12em at 14px). |
| `caps-xl` | `tracking-caps-xl` | 2.52px | 0.18em | Strip headers, the LIVE pill (0.18em at 14px). |
| `caps-xxl` | `tracking-caps-xxl` | 3.36px | 0.24em | The smallest caps (0.24em at 14px). |
| `code` | `tracking-code` | 4px | none | One-time code digits, the invite code (added in WP5, R3 ST-4). |

Hero numerals track at -0.04em of their size: `numeralTracking(px)` in `lib/typography.ts` (`tracking="numeral"` on `Mono`), as EloTile (`elo-tile.tsx`), the live clock (-3.52px at 88) and the profile ELO do. It is proportional, so it is a function, not a step.

### Primitives: Mono and Label

Both live in `apps/mobile/components/ui/elo-system/` (exported from its `index.ts`) and take a scale step, never a number.

| Component | Props (default) | Renders |
|---|---|---|
| `Mono` | `size` (`small`), `weight` `regular` / `medium` / `bold` (`regular`), `tracking` a step or `numeral` (`normal`), `caps` (false), `className` (color; default `text-ink`), `style` | JetBrains Mono at the step's size and line height with tabular figures always on (the caller's `style` cannot turn them off) |
| `Label` | `size` a text step (`micro`), `family` `mono` / `heading` (`mono`), `weight` (`regular` for mono, `bold` for heading), `tracking` `caps` / `caps-l` / `caps-xl` / `caps-xxl` (`caps-l`), `className` (color; default `text-ink-3` mono, `text-ink` heading), `style` | A caps label: uppercase by style (write the source in sentence case so VoiceOver reads words), always tracked, tabular figures in mono |

```tsx
<Label>Closest match</Label>                                   // mono 10, caps-l, ink-3 (meta-label)
<Label family="heading" size="small" tracking="caps">Sign out</Label>  // label-12
<Mono size="title-xl" weight="bold">1512</Mono>                // a stat figure
<Mono size="display-72" weight="bold" tracking="numeral">1526</Mono>  // the profile ELO
<Text style={[typeStep("micro"), { letterSpacing: TRACKING["caps-l"], color: p.text3 }, TABULAR]}>
```

`MetaTag` renders its text through `Label`. `TABULAR` (`{ fontVariant: ["tabular-nums"] }`) has one home, `lib/typography.ts`; `lib/theme/palette.ts` and `broadcast-tokens.ts` re-export it (R3 TY-6). Prefer the `tabular-nums` class where `className` is available. `cn()` knows every step and tracking name, so `cn("text-micro", "text-ink")` keeps both.

### How to migrate

The WP5 sweeps (5a: Arena, Rankings, Profile, Home, invites, the className sites; 5b: match flow, Film Room, match detail, the style-prop sites) followed this table, and both have landed; it stays as the record of what each old literal became and as the rule for any literal that turns up in new code. Keep pixels unless the row says otherwise; never move a registered Adding Flare element (odometer, delta chip, tap marks, countdown, verdict, splash) to a different size.

Rules for every site:

- **Size only, no line height (`typeSize`):** every `TextInput`, and every registered Adding Flare or match-flow moment that sets no `lineHeight` today (the GO slam, `countdown.tsx:236`, 116px; the face-off weight, `faceoff-top.tsx`, 36px), takes `typeSize("<step>")` (`{ fontSize }` only). Never `typeStep` or a `text-<step>` class there: a step's line height would move the glyph box, and on iOS a single-line `TextInput` with a line height loses its caret. Known `TextInput` sites: `app/(auth)/invite-code.tsx`, `components/match-flow/steps/result-form.tsx`, `components/match-flow/faceoff/faceoff-weight-check.tsx`, `components/match-flow/faceoff/faceoff-top.tsx`, `components/match-flow/steps/submission-fields.tsx`, `app/(app)/settings/feedback.tsx`, `app/(app)/settings/delete-account.tsx`, `components/match-flow/steps/dispute-form.tsx`, `components/match-detail/highlight/highlight-feedback-text.tsx`, plus `components/auth/auth-form-field.tsx`, `components/profile-setup/elo-form-field.tsx` and `components/ui/search-select.tsx`.
- **`leading-*` goes after the size:** in a `className` or `cn()` string write `text-<step>` first and any `leading-*` after it (`"font-body text-callout leading-6"`), so the site's own line height wins over the step's.
- **Never hide a size in a named constant** (`const NAME_SIZE = 15`, `const LABEL = { fontSize: 10 }`): the guard cannot see it and the scale loses the site. Use the step name at the site, or a constant built from it (`const LABEL = { ...typeStep("micro"), letterSpacing: TRACKING["caps-l"] }`).
- **`Mono` and `Label` take their size only from `size`:** no `fontSize` in their `style`, no size class.

#### Sizes

| Old literal | Step | Change |
|---|---|---|
| `text-[8px]`, `text-[9px]`, `fontSize: 8` / `9` | `micro` | +1 to +2px (the A1-3 floor fix). Not the CountPill digit, which stays. **Verify on device:** `components/film-room/player-controls.tsx:28` (the 8px "10" inside the 28px skip icon) and `components/arena/mat-board.tsx:757`, `:832` (the 9px chips); the bigger glyph may not fit its box. |
| `text-[10px]`, `fontSize: 10`, `text-xs` (10.5) | `micro` | none (`text-xs` -0.5px) |
| `text-[11px]`, `fontSize: 11` | `caption` | none |
| `text-[12px]`, `fontSize: 12`, `text-sm` (12.25) | `small` | none |
| `text-[13px]`, `fontSize: 13` | `body` | none |
| `text-[14px]`, `fontSize: 14`, `text-base` | `callout` | none |
| `text-[15px]`, `fontSize: 15` | `callout` for prose and numbers; `subhead` for heading names and caps labels | -1 / +1px |
| `fontSize: 15` on the splash "WE ARE" line (`splash-statement.tsx:260`, `splash-glow-statement.tsx:346`) and the computed `FITTED_SIZE` "ELO RATED" | keep | none: registered splash moments, sanctioned in the guard |
| `text-[16px]`, `fontSize: 16`, `text-lg` (15.75) | `subhead` | none |
| `text-[18px]`, `fontSize: 18`, `text-xl` (17.5) | `title` | none |
| `text-[20px]` | `title-l` | none |
| `fontSize: 22` | `title-xl` | none |
| `text-[24px]`, `fontSize: 24` | `headline` | none |
| `text-[26px]`, `fontSize: 26`, `text-3xl` (26.25) | `headline-l` | none |
| `text-[28px]`, `fontSize: 28` | `headline-xl` | none |
| `fontSize: 30` | `headline-2xl` | none |
| `text-[36px]` ... `fontSize: 240` | `display-<px>` (36, 40, 44, 48, 52, 60, 64, 72, 80, 88, 96, 116, 240) | none |
| Computed sizes (`SIZE_PX[size]`, `Math.round(size * 0.33)`) | key the size table by step and read `typeStep()` | none |
| Sizes computed from a box (tile initials at `size * 0.33`, the Film Room VS at `tileSize * 0.3`) | `typeSize(nearestStep(px))`: `nearestStep` (`lib/typography.ts`) snaps to the nearest step, a tie to the smaller one, and clamps to `micro` / `display-240`; size only, since the glyph is centered in a fixed box | up to half the gap between steps; the 88px tile initials (`athlete-tile.tsx`, also the match-detail hero) 29 to `headline-2xl` 30 (+1px) |
| `InitialsBlock` `fontSize={32}` (`result-waiting.tsx`, the claimer block) | `headline-2xl` | -2px: sanctioned off-scale snap. Initials in a fixed 96px box; no 32 step, and a step is not added for one block |
| `InitialsBlock` `fontSize={34}` (`verdict-hero.tsx`, the no-still fallback plate; not the SlamIn verdict) | `display-36` | +2px: sanctioned off-scale snap. Initials in a fixed 104px box; no 34 step |

Line height: a site with no line height gets the step's (within a pixel or two of the font's natural line); a site with its own `lineHeight` keeps it in `style` after the step (`style={[typeStep("micro"), { lineHeight: 12 }]}`).

#### Tracking

| Old literal | Step |
|---|---|
| `0.4`, `0.52`, `0.6`, `0.64`, `0.72` (0.04em of the size) | `loose` (0.56) |
| `0.8` | `caps` on caps labels up to 14px; `loose` on display 40px and up |
| `1`, `1.2` | `caps` (1.12) |
| `1.6` | `caps-l` (1.68) |
| `2.2` | `caps-xl` (2.52) |
| `tracking-[4px]`, `tracking-[6px]` (invite codes, R3 ST-4) | `code` (4) |
| `-2.8`, `-3.2`, `-3.52`, `-fontSize * 0.04` | `numeralTracking(px)` / `tracking="numeral"` |
| `-0.6`, `-0.18` | `tight` (-0.28) |
| `2` on the GO slam, `3` on the splash reveal, `3.6`, `6.3` on the splash statement | keep: registered Adding Flare moments, sanctioned in the guard |
| `1` on the verdict SlamIn (WIN / LOSS / DRAW, `verdict-step.tsx`) | keep: the registered verdict moment, kept identical, sanctioned in the guard |

#### Recipes

| Old recipe | New |
|---|---|
| `font-mono text-[10px] text-ink-3 uppercase tracking-caps-l` | `<Label>` |
| `font-mono-bold text-[10px] uppercase tracking-caps-xl` | `<Label weight="bold" tracking="caps-xl">` |
| `font-mono-bold text-[10px] uppercase` (no tracking, R3 AR-1) | `<Label weight="bold">` |
| `font-heading text-[12px] uppercase tracking-caps` | `<Label family="heading" size="small" tracking="caps">` |
| `font-heading text-[18px] uppercase` (no tracking, R3 AR-6) | `<Label family="heading" size="title" tracking="caps">` |
| `font-mono text-[12px]` holding a number | `<Mono>` |
| `text-sm` (12.25), `text-xs` (10.5), `text-base`, `text-lg`, `text-xl` | `small`, `micro`, `callout`, `subhead`, `title` (see Sizes) |
| `font-mono-bold text-[24px] tracking-caps` (a record) | `<Mono size="headline" weight="bold" tracking="caps">` |
| `font-mono-bold` + `style={{ fontSize: 72, letterSpacing: -2.8 }}` (R3 PR-3) | `<Mono size="display-72" weight="bold" tracking="numeral">` |
| `style={{ fontSize: 10, letterSpacing: 1.68, color: p.text3 }}` | `<Label style={{ color: p.text3 }}>` or `style={[typeStep("micro"), { letterSpacing: TRACKING["caps-l"], color: p.text3 }]}` |
| a local `const TABULAR = ...` | `import { TABULAR } from "@/lib/typography"` |

#### The guard

`apps/mobile/__tests__/components/ui/typography-guard.test.ts` counts, per file: `text-[Npx]` classes, `fontSize` literals, sizes under 10px, rem-named sizes (`text-xs`, `text-sm`, `text-base`, `text-lg`, `text-xl` to `text-9xl`; 10.5 / 12.25 / 14 / 15.75 / 17.5px at rem 14), off-scale tracking and `font-mono` `<Text>` tags with no tabular figures. The registered moments that keep a literal on purpose (the CountPill 9px digit, the splash 15px line and its 6.3 / 3.6 / 3 tracking, the GO slam's 2px tracking, the verdict SlamIn's 1px tracking) are a named sanctioned list pinned to exact counts, outside the ratchet. The baseline (`__tests__/fixtures/typography-baseline.json`) only goes down. It started at WP5-core with 445 `text-[Npx]` / 172 `fontSize` / 12 under 10px / 8 rem-named / 53 off-scale tracking / 192 untabular mono across 189 files; the WP5 sweeps took it to 4 inline `fontSize` literals in 3 splash files (`splash-glow-statement.tsx`, `splash-reveal.tsx`, `splash-statement.tsx`) and nothing else, so `text-[Npx]` now remains only in the sanctioned CountPill digit (`count-pill.tsx`) and `live-pill.tsx`. The rule holds: a count above it fails, and a count below it fails until you lower it with `UPDATE_TYPOGRAPHY_BASELINE=1 npx jest __tests__/components/ui/typography-guard` (it never raises a count). `Mono`, `Label` and `MetaTag` are held at zero.

### Text styles

The styles in `tokens.json` (`type.groups`) are the real top combinations in the app, by frequency (R1 section 2.4). Each names its [type scale](#type-scale) step (`step` in `tokens.json`) and, where it is tracked, its tracking step (`tracking`; `numeral` is -0.04em of the size). `typography-drift.test.ts` checks every style's size and tracking against the scale.

#### Display (`display`)

| Style | Step | Size / line | Tracking | Example | Source |
|---|---|---|---|---|---|
| `wordmark-hero` | `display-72` | 72 / 72 | -0.07px | ELO RATED | `wordmark.tsx:11-16` |
| `wordmark-lg` | `display-48` | 48 / 48 | -0.07px | ELO RATED | same |
| `wordmark-md` | `title-xl` | 22 / 22 | -0.07px | ELO RATED (BrandHeader) | same |
| `countdown-numeral` | `display-240` | 240 / 240 | 0 | 3 | `countdown.tsx:46-48,182` |
| `countdown-go` | `display-116` | 116 | 2px | GO | `countdown.tsx:235-236` |
| `faceoff-weight` | `display-36` | 36 | 0 | 172.5 LBS | `faceoff-top.tsx:112,139` |

#### Heading (`heading`, 700)

| Style | Step | Size | Tracking | Case | Example | Source |
|---|---|---|---|---|---|---|
| `screen-title` | `title` | 18 | 0 | caps | LOCATION TO START | `go-live-location-sheet.tsx:51`, 8 uses |
| `heading-16` | `subhead` | 16 | 0 | sentence | Closest match | 6 uses |
| `heading-14` | `callout` | 14 | 0 | sentence | Uploaded by unknown | athlete names, `match-card.tsx:69`, 11 uses |
| `button` | `callout` | 14 | 1.68px | caps | CONFIRM RESULT | `auth-buttons.tsx:32` |
| `toast-title` | `body` | 13 | 0 | sentence | Could not load dashboard | `toast.tsx:136` |
| `header-title` | `small` | 12 | 1.68px | caps, `ink-2` | PROFILE | `app-header.tsx:101` |
| `label-12` | `small` | 12 | 1.12px | caps | SIGN OUT | 19 uses |
| `action-sm` | `caption` | 11 | 1.12px | caps | ROLL | `strip-primitives.tsx:57` |
| `tab-label` | `micro` | 10 | 1.68px | caps | ARENA | `elo-tab-bar.tsx:287-289` |
| `chip` | `micro` | 10 | 1.12px | caps | ALL | `chip.tsx:34` |

#### Body (`body`, 400)

| Style | Step | Size / line | Example | Source |
|---|---|---|---|---|
| `body-14` | `callout` | 14 / 21 | Profile weight saved for future matches. | 37 uses; `leading-6` = 21px |
| `body-13` | `body` | 13 | Could not save notification settings. Please try again. | 51 uses (the most common) |
| `body-12` | `small` | 12 | Could not submit feedback. Please try again. | 45 uses; toast description |
| `body-11` | `caption` | 11 | Not now | 7 uses |

#### Data (`mono`)

| Style | Step | Weight | Size / line | Tracking | Example | Source |
|---|---|---|---|---|---|---|
| `elo-hero` | `display-96` | 700 | 96 / 105.6 | -3.84px | 1512 | `elo-tile.tsx:13-18` |
| `elo-profile` | `display-72` | 700 | 72 | 0 | 1526 | `profile-header.tsx:70` |
| `elo-large` | `display-64` | 700 | 64 / 70.4 | -2.56px | 1526 | `elo-tile.tsx` |
| `elo-medium` | `display-44` | 700 | 44 / 48.4 | -1.76px | 1512 | `elo-tile.tsx` |
| `elo-small` | `display-36` | 700 | 36 / 39.6 | -1.44px | 1512 | `elo-tile.tsx` |
| `delta-m` | `subhead` | 700 | 16 | 0 | ▲ +14 | `delta-number.tsx:6-8` |
| `delta-s` | `small` | 700 | 12 | 0 | ▲ +14 | same |
| `elo-meta` | `callout` | 700 | 14 / 18 | 1.12px | RATING | `elo-tile.tsx:86-90` |
| `data-12` | `small` | 400 | 12 | 0 | 2 / 3 | 14 uses |
| `data-11` | `caption` | 400 | 11 | 0 | 0:42 | 12 uses |
| `meta-label-11` | `caption` | 400 | 11 | 1.68px | CLOSEST MATCH | 10 uses |
| `meta-label` | `micro` | 400 | 10 | 1.68px | LBS | `meta-tag.tsx` (through `Label`), 53 uses (the top recipe) |
| `strip-label` | `micro` | 700 | 10 | 2.52px | LIVE | `elo-tile.tsx:124`, `live-pill.tsx:121` |
| `strip-label-l` | `micro` | 700 | 10 | 1.68px | ON AIR | 7 uses |
| `count-badge` | none (sanctioned 9px) | 700 | 9 | 0 | 3 | `count-pill.tsx:31` |

### Units and casing

- Weight is **lbs**, stored and shown in pounds. Use mono caps `LBS` in data strips ("172.5 LBS", `faceoff-top.tsx:31`) and lowercase `lbs` in prose. The old DESIGN.md "kg" rule is wrong.
- Deltas carry a sign and an arrow, not only a color: "▲ +14" (`formatDeltaChip`, `delta-chip.tsx`). Negative values use the true minus sign (U+2212).
- Initials join with a middle dot: "F·L" (`avatar-32.tsx:12-18`).

### Web parity

Web loads the same four families through `next/font/google` (`apps/web/app/layout.tsx:32-35`), names them `--font-display`, `--font-heading`, `--font-body`, `--font-mono` (`tokens.css:83-86`), and has its own named size scale (`--size-*`, `tokens.css:95-126`); mobile's scale (above, WP5) is named for the app's real sizes and does not mirror it. Web body default is Inter 14px / 1.5.

## Layout

Spacing, radius, borders, sizes and safe areas, all in the px the device actually renders.

### The 14px rem rule

On native, NativeWind's rem is **14px**, not 16. `withNativeWind(config, { input })` in `apps/mobile/metro.config.js:18-20` passes no `inlineRem`, so NativeWind's default of 14 applies. Every rem-based Tailwind class renders at 87.5% of its web size:

- One spacing step is 0.25rem = **3.5px**: `p-4` = 14px, `gap-2` = 7px, `h-11` = 38.5px, `h-8` = 28px.
- `text-xs` = 10.5px, `text-sm` = 12.25px, `text-base` = 14px.
- Arbitrary values (`text-[12px]`, `h-[44px]`, `border-l-[3px]`) and inline style numbers stay literal.

Write sizes for the kit, for boards and for previews in these device px. The web app (rem 16) renders the same class 14% larger: web `Plate` padding is 16px where mobile `Plate` is 14px.

### Spacing

The mobile scale is Tailwind's default (no `spacing` extension in `tailwind.config.js`). Tokens are named by NativeWind step, for the steps the app uses:

| Token | Step | px | Padding / margin / gap uses |
|---|---|---|---|
| `space-0.5` | 0.5 | 1.75 | 11 |
| `space-1` | 1 | 3.5 | 70 |
| `space-1.5` | 1.5 | 5.25 | 13 |
| `space-2` | 2 | 7 | 169 |
| `space-2.5` | 2.5 | 8.75 | 4 |
| `space-3` | 3 | 10.5 | 203 (the most used) |
| `space-4` | 4 | 14 | 146 |
| `space-5` | 5 | 17.5 | 34 |
| `space-6` | 6 | 21 | 20 |
| `space-8` | 8 | 28 | 11 |
| `space-10` | 10 | 35 | 1 |
| `space-11` | 11 | 38.5 | 2 |
| `space-12` | 12 | 42 | 3 |
| `space-16` | 16 | 56 | 10 |
| `gutter` | (literal) | 16 | screen side gutter |

In CSS the dotted names are escaped: `var(--space-0\.5)`, `var(--space-1\.5)`, `var(--space-2\.5)`.

- Pad a `Plate` with `space-4` (14px).
- Keep screen content `gutter` (16px) from the screen edges: `PageContainer` (`page-container.tsx:32`) and the header bars (`app-header.tsx:72-73`) use a literal 16, widened by the safe-area inset in landscape.
- Leave room for the tab bar: `PageContainer` pads the bottom 96px plus the inset (16px plus inset on screens with no tab bar).
- Prefer steps over literals. The October audit counted 106 off-grid inline paddings in the match flow (R3 MF-6); new code uses the steps.

### Radius

| Token | Value | Tailwind (mobile) | Use |
|---|---|---|---|
| `radius-tag` | 2px | `rounded-xs` (72 uses) | Tags, chips, MetaTag, Avatar32, OutlineAction, StripShell, CountPill |
| `radius-button` | 3px | `rounded-sm` (25) | Buttons (`Button` and its wrappers, glass buttons; `BUTTON_RADIUS` in `button.tsx`) |
| `radius-plate` | 4px | `rounded-md` (56) | THE default: plates, cards, rating tiles, toasts, popovers |
| `radius-sheet` | 8px | `rounded-lg` (7) | Sheets and modals only, the ceiling |
| `radius-round` | 9999px | `rounded-full` (15) | Live dots, status dots, seek markers and the notification unread dot only (D-6: play buttons and check badges are not dots; the ones still round are listed in [Decisions](#decisions), item 15) |

Sources: `tailwind.config.js` `theme.extend.borderRadius`, `FIGHT_RADIUS` (`fight-tokens.ts:9`), `BROADCAST_RADIUS` (`broadcast-tokens.ts`), `PROMPT_RADIUS = 8` (`challenge-prompt-sheet.tsx:97`).

- Corners are sharp. Nothing exceeds `radius-sheet`.
- A bottom sheet takes `radius-sheet` on its top corners only, with a square bottom. Every gorhom sheet takes `useSheetChrome()` (`components/ui/sheet.tsx`, `SHEET_RADIUS` 8), which also zeroes gorhom's default 15px radius (WP1).
- Web Tailwind `rounded-sm` is 2px, not 3px; the token is 3px.
- `Avatar32` is a 2px-radius square in code, while the old DESIGN.md says avatars are circular. See [Decisions](#decisions) (item 6).

### Borders

| Token | Value | Use |
|---|---|---|
| `stroke-hairline` | 1px | Every border and divider (321 `border` class uses, 50 inline `borderWidth: 1`) |
| `stroke-edge` | 2px | State edges: the active tab top edge in `signal-red`, the challenge afterglow edge, the time-up drain bar |
| `stroke-rail` | 3px | Rails: the Plate accent / live / win / loss left rail, the StripShell rail, the EloTile bottom bar |

"Hairline" means a 1px line in a hairline color (`hairline`, `hairline-faint`, `hairline-strong`), not `StyleSheet.hairlineWidth` (never used). The old "no 2px borders" rule is contradicted by the code; the 2px and 3px widths above are the sanctioned exceptions.

### Shadows

None. There is no shadow token family and there will not be one. Hierarchy comes from surface steps (`void`, `panel`, `plate`, `plate-bright`) and hairlines. The toast zeroes its shadow explicitly (`components/ui/toast.tsx:188`). The single shadow in the app is the launch splash's text halo (`splash-statement.tsx:284-286`), sanctioned for that moment only. No gradients either, except camera scrims and the steel sheen (`components/ui/steel-sheen.tsx`, the Ambient highlight that crosses the one waiting-on-you button; see Motion).

### Sizes

| Token | Value | Use |
|---|---|---|
| `size-header` | 56px | Header bar height, plus the top inset (`app-header.tsx:70`) |
| `size-button` | 56px | `Button` default height (`BUTTON_HEIGHT`, `components/ui/elo-system/button.tsx:45`; FightButton is now a thin wrapper of `Button`) |
| `size-hit` | 44px | Minimum touch target; OutlineAction reaches it with an 8px vertical `hitSlop` |
| `size-action` | 28px | OutlineAction (`h-8`), Avatar32 (`w-8 h-8`; 28px on device despite the name) |
| `size-tab-icon` | 18px | Tab bar icons (`elo-tab-bar.tsx:261`) |
| `size-live-dot` | 7px | LiveDot default (`live-pill.tsx:65`) |
| `safe-top` | 47px | Top safe area for 390px frames (`design/native-screens/BUILD-SPEC.md:123`) |
| `safe-bottom` | 34px | Bottom safe area (`BUILD-SPEC.md:124`) |

Other fixed sizes live with their components: the live broadcast HUD uses `BROADCAST_SIZE` (strip 32, bar 56, slab 104, controls 64, tally 28, max width 480; `broadcast-tokens.ts`) and `BROADCAST_LANDSCAPE`.

### Opacity

| Token | Value | Use |
|---|---|---|
| `opacity-disabled` | 0.5 | The one disabled style: `DISABLED_OPACITY` in `components/ui/elo-system/button.tsx`, used by `Button`, `OutlineAction` and the Arena controls (WP3). `__tests__/components/ui/one-button-guard.test.ts` fails on any 0.6 dim (`opacity: 0.6` or an `opacity-60` class) except three reviewed ones: the challenge prompt busy dims (Adding Flare), the Mat Board locked live toggle (locked, not disabled) and the face-off Cancel match pressed / cancelling dip |
| `opacity-pressed` | 0.7 | Press dip on rows, chips and ghost links that do not scale (`active:opacity-70`, `StatePressable dim`, `Button` ghost; `PRESSED_OPACITY`) |
| `opacity-reduced-press` | 0.85 | PressableScale's dip under Reduce Motion (`pressable-scale.tsx:45`) |
| `opacity-ember-min` | 0.35 | Countable embers never fade below this (`arena-tab-icon.tsx:148`) |

### Screen frame

- Design at 390px wide (the canvas board width), dark first.
- A tab root is: header bar (`panel`, `size-header` plus inset, `hairline` bottom rule), a scrolling `void` body with a `gutter`, and the tab bar (`panel`, five tabs: Home, Arena, Matches, Rankings, Profile).
- Pushed screens use `AppHeader` ([back | title | live dot and actions]). Every tab root uses `BrandHeader`: [wordmark | rule | your rating ... status chip and bell, 8px apart], with no drawn tab title (an accessibility-only heading names the tab).
- Immersive routes (the match flow, profile setup) hide the tab bar.

### Z order

Mobile has no z tokens. In use: splash overlays 9999, the offline banner 1000, the update banner 900. The web ladder (`tokens.css:235-241`: 1 / 10 / 100 / 1000 / 1100 / 1200 / 1300) is web only.

## Motion

Motion in ELO RATED carries meaning or it does not exist. This section carries over the Motion Rule as shipped in jits_web (Adding Flare, 2026-10-01; the previous DESIGN.md "Motion" section, verified against `apps/mobile/lib/motion/tokens.ts` at 69e2e7f and again at main d06ae34a on 2026-12-15). The design-system format has no motion token family, so the exact values live here.

### Token values at a glance

| Token (`@/lib/motion`) | Value | Web twin (`tokens.css`) |
|---|---|---|
| `duration.instant` | 100ms | `--duration-instant` |
| `duration.fast` | 240ms | `--duration-fast` |
| `duration.base` | 480ms | `--duration-base` |
| `duration.slow` | 720ms | `--duration-slow` |
| `duration.pulse` | 1400ms | `--duration-pulse` |
| `duration.ember` | 2400ms | (none) |
| `duration.shimmer` | 1400ms | (none; web Tailwind `shimmer` is 3s) |
| `moment.*` (single Moments) | `goFade` 700, `confettiFall` 1800, `confettiFadeDelay` 1200, `confettiFade` 600, `slamIn` 520, `slamInFade` 300, `riseInDelay` 500, `riseIn` 400, `tapMarkFill` 80, `tapNudge` 50, `angleDip` 80, `reelRingPulse` 600, `milestoneBurstFall` 900, `milestoneBurstStagger` 180, `milestoneBurstFadeDelay` 600, `milestoneBurstFade` 300ms | (none) |
| `tempo.quiet` / `normal` / `busy` | 3000 / 1600 / 800ms | (none) |
| `BRAND_EASE_OUT_CURVE`, `easing.brandOut` | `cubic-bezier(0.22, 1, 0.36, 1)` | `--easing-default` |
| `easing.outCubic` | `Easing.out(Easing.cubic)` | (none) |
| `easing.inQuad` | `Easing.in(Easing.quad)` (a fall or a fade off) | (none) |
| `easing.linear` | `Easing.linear` (elapsed-time readouts) | (none) |
| `spring.press` | damping 18, stiffness 300 | (none) |
| `spring.select` | damping 14, stiffness 260 | (none) |
| `PRESS_SCALE` | 0.97 | web press scale 0.98 (`globals.css:143`) |

Component constants outside the token file: `ROLL_MS` 600 and `ROLL_MAX_SPAN` 30 (`rolling-number.tsx`); blade clash 60ms spread plus 160ms snap, spark 80ms in and 300ms out (`arena-tab-icon.tsx:130-136`); `FIGHT_EASING = BRAND_EASE_OUT_CURVE` (`fight-tokens.ts:14`). The single-Moment durations that were literals (the countdown GO fade, the verdict celebration, the tap marks) are named in `moment` with their shipped values (R3 MF-11, WP6), and the hold-to-end retract is `duration.fast`. The offline banner slides over `duration.fast` (WP4, R3 SC-1). The launch splash keeps its own timing in `@jits/shared/constants` (`SPLASH_REVEAL`, `SPLASH_STATEMENT`, `SPLASH_GLOW_STATEMENT`).

In a static preview, draw the Reduce Motion end state: the final number, the cooled edge, the static ember, the filled tally.

The **Motion Rule** (Adding Flare, 2026-10-01) replaces the old "minimal motion" rule. Motion is allowed only when it carries meaning: every animation in the app is either a direct response to touch, a one-shot moment on a real state change, or an ambient loop for a live state. Nothing is decorative, and every animation is listed in the registry below.

### Tokens

Mobile tokens live in `apps/mobile/lib/motion/tokens.ts` and are imported from `@/lib/motion`; `instant`, `fast`, `base`, `slow` and `pulse` mirror the web `--duration-*` tokens in `apps/web/app/design-system/tokens.css`.

- **Durations:** `instant` 100ms (reactive feedback), `fast` 240ms, `base` 480ms (rating tick), `slow` 720ms, `pulse` 1400ms (fixed LIVE pulse cycle), `ember` 2400ms (Arena ember cycle), `shimmer` 1400ms (skeleton sweep).
- **LIVE pulse tempo:** `tempo.quiet` 3000ms, `tempo.normal` 1600ms, `tempo.busy` 800ms, chosen by how many athletes are live in the lobby. One shared clock drives every live dot so they never beat out of step.
- **Single Moments:** `moment` names the durations that belong to one registered Moment (`goFade`, `confettiFall`, `confettiFadeDelay`, `confettiFade`, `slamIn`, `slamInFade`, `riseInDelay`, `riseIn`, `tapMarkFill`, `tapNudge`, `angleDip`, `reelRingPulse`, `milestoneBurstFall`, `milestoneBurstStagger`, `milestoneBurstFadeDelay`, `milestoneBurstFade`). Name a new Moment's own timing there instead of writing a literal.
- **Easing:** brand ease-out `cubic-bezier(0.22, 1, 0.36, 1)` (`easing.brandOut`, no bounce) by default; `easing.outCubic` for counts; `easing.inQuad` for a fall or a fade off; `easing.linear` for a readout of elapsed time.
- **Springs:** `spring.press` (damping 18, stiffness 300) for a pressed control returning to rest; `spring.select` (damping 14, stiffness 260) for the tab select bounce.
- **Press scale:** `PRESS_SCALE` 0.97.

### The three tiers

| Tier | What it is | Limits |
|---|---|---|
| **Reactive** | A direct response to the user's touch (press scale, tab select bounce). | Starts on the touch, settles in `instant` to `fast` (spring to rest). Never runs without a touch. |
| **Moment** | A one-shot animation on a real state transition (a result landing, a challenge arriving, going live). | Plays once per transition, then rests in its final state. Short: about `fast` to `slow`; a cool-down or celebration may run up to about 2000ms. Never loops. |
| **Ambient** | A loop that shows an ongoing state: live (LIVE pulse, Arena embers, heartbeat trace), loading (skeleton shimmer) or waiting on you (steel sheen). | Mounted only while its state is true. Slow and low contrast, on a shared clock. Never has a haptic. |

### Rules

1. **Real transitions only.** A Moment fires on a state change (false to true, a count that increased, a new id), never on mount, re-render, refetch, tab switch, or app foreground with unchanged data. Track the previous value in a ref, and key once-per-thing moments on the thing's id, not on the component instance.
2. **UI thread.** Animate transform, opacity and color with Reanimated shared values, `useAnimatedStyle` and `useAnimatedProps`. No `setState` or `setInterval` animation loops, and no per-frame re-render of always-mounted chrome such as the tab bar.
3. **Reduce Motion.** Read the OS setting with `useReduceMotion()` (from `@/lib/motion`; correct on the first frame). Every animation has a static end state that still carries the meaning (a cooled edge, a static ember, the final number). Haptics stay on under Reduce Motion.
4. **Ambient lifecycle.** An ambient loop mounts only while its state is true, and pauses (`cancelAnimation`) when the app leaves the foreground and restarts when it returns: gate it on `useAppActive()` from `@/lib/motion`.
5. **Heat colors are reserved for Arena heat.** `heatOrange` (kit `heat-orange`) and `heatRed` through Signal Red as a heat ramp is used only for the Arena ember, the blade clash spark, and the challenge afterglow. Nowhere else.
6. **Brand rules still hold.** No drop shadows, 4px radius, Signal Red for CTAs and negatives, Gain Green for rating increases and live state only, numbers in mono `tabular-nums` (including while they roll).
7. **Pressables on native.** A function `style` on `Pressable` is dropped on device by NativeWind. Use `StatePressable`, or `PressableScale` (an animated Pressable that resolves a function style itself and animates only `transform`, so `className` and `active:` classes keep working); otherwise put animated styles on an inner `Animated.View`.

### Haptics

Mobile haptics use ONE semantic vocabulary, `haptics` from `@/lib/motion` (`apps/mobile/lib/motion/haptics.ts`; `matchHaptics` in `lib/match-flow/use-haptics.ts` is the same object under its old name). New code calls a semantic event, never `expo-haptics` directly.

| Event | Feedback | When |
|---|---|---|
| `press` | Light impact | A commit action: the Challenge tap (fired by the Arena rows themselves) and a successful Confirm result (fired by the confirm step). Not on Go live, which gets `goLive`. |
| `accept` | Medium impact | Accept on the incoming-challenge prompt (replaces `press` there, never both). |
| `select` | Selection | A tab that was not already active is selected. |
| `goLive` | Light impact | The athlete goes live in the Arena (false to true). |
| `challengeArrived` | Warning notification | A new incoming challenge. The challenge prompt sheet already fires it once per challenge id, so nothing else fires it for the same challenge. |
| `ratingGain` | Success notification | A rating gain lands, once per confirmed result. |
| `tapTick` | Light impact, three times | "The tap" on a submission win, for the winner only. |
| `countdownTick` | Heavy impact | Each numeral of the face-off countdown. |
| `countdownGo` | Success notification | GO at the end of the face-off countdown. |
| `matchStart` | Heavy impact | The match clock starts. |
| `matchEnd` | Success notification | End match confirmed. |
| `resultRecorded` | Success notification | The result is recorded server-side. |
| `timeWarning` | Medium impact | The clock crosses the low-time threshold. |
| `reelRevealed` | Success notification | A reel that was building lands as ready while its carousel (Home Highlights, Matches) is on screen; once per landing, never for the first-unseen pulse. Fires under Reduce Motion too. |
| `milestone` | Success notification | A milestone celebration starts (first match, first win, first highlight; specs/matches-tab 10.6), once per milestone. Never for a first match that was a loss. Fires under Reduce Motion too. Shares a 500 ms guard with `reelRevealed`, so a first reel landing on screen buzzes once. |
| `error` | Error notification | A mutation or network error. |

- **Never a haptic on a loss.** There is deliberately no loss event, and a draw is silent too; the loser of a submission sees the tap marks still and silent.
- **Never a haptic for ambient motion** (pulse, embers, heartbeat, shimmer, sheen).
- **One haptic per event.** Check what already buzzes before adding a call, and replace rather than stack.
- **Existing direct calls.** Only two surfaces still call `expo-haptics` directly: the Light impact on a result queued offline (`lib/match-flow/use-record-result.ts`) and the Heavy impact at the lock beat of the launch splash (`SplashReveal`, `SplashStatement`, `SplashGlowStatement`). Everything else, including the Challenge tap, Confirm result, the challenge prompt and the rating landing, uses the vocabulary. A surface that is touched should move to the semantic event, and a new opt-in on an action that already buzzes replaces the direct call instead of adding a second haptic.

### Registry

Every approved animation in the mobile app. **Adding a new animation means adding it to this registry** (with its tier, trigger and Reduce Motion state) in the same change.

| Animation | Tier | Where | Trigger | Haptic | Reduce Motion |
|---|---|---|---|---|---|
| Odometer ELO roll | Moment | `RollingNumber` (`apps/mobile/components/ui/elo-system/rolling-number.tsx`) in `EloTile` and the verdict celebration; replaces the old count-up rating tick | A confirmed rating change: only the digits that change roll, 600ms on the brand ease-out (also handles 999 to 1003 and losses). Plays once per result: the played key is persisted and a result counts as fresh only if this athlete just confirmed it or it completed within the last 5 minutes, so no replay on re-render, remount or navigating back. VoiceOver reads only the final value and delta | `ratingGain` on a gain only; silent on a loss or draw | Final value shown at once |
| ELO delta chip | Moment | `DeltaChip` (`apps/mobile/components/ui/elo-system/delta-chip.tsx`), result and verdict | After the roll lands: pops in from about 0.6 on a short spring with opacity; carries a sign and an arrow glyph, not only color | none | Shown in place |
| Header ELO roll | Moment | `HeaderElo` (`apps/mobile/components/layout/header-elo.tsx`, logic in `lib/rating/header-elo.ts`), the rating beside the wordmark on every tab root | The athlete's `current_elo` changes while that tab root is focused (a result landed): the rating rolls once from the old value (`RollingNumber`, 600ms brand ease-out), then the `DeltaChip` (mono 700 10px) pops beside it, holds about 4s and fades out over `duration.fast`. Each rating change gets an in-memory epoch claimed once across the headers, so never on mount, a refetch, a tab switch or in a second header, while the same from -> to later rolls again; a rating the athlete already watched land on the verdict does not roll (the slot is consumed once). The delta shows only if it fits beside the chip; a negative delta is amber after a draw verdict. VoiceOver announces "Your rating N, up D" once | none | Landed value at once; the delta shown, then removed in place |
| The tap | Moment | Submission result card | A submission win, for the submission winner only, in every match (X-10): three Signal Red tick marks fill (180ms apart) with micro-nudges, then the delta rises. The loser sees no marks | `tapTick` x3, winner only | Ticks shown filled, haptics kept |
| LIVE pulse | Ambient | `LiveDot` / `LivePill`, header live dot | While live. Arena and header live dots pulse on the ONE shared Arena tempo clock (`lib/arena/arena-tempo.ts`), in phase. The match LIVE pill and the "Sent" pill keep the fixed `duration.pulse` (1400ms) pace | none | Static dot |
| LIVE pulse tempo | Ambient | Every tempo-clock dot and the ON AIR heartbeat | Lobby activity (others live in `lobby:online`) picks `tempo` quiet / normal / busy; the period eases between buckets instead of restarting | none | Static dots |
| ON AIR strip | Moment + Ambient | Arena screen body (`components/arena/on-air-strip.tsx`), never the header | Live false to true: the green ON AIR tally sweeps in (shown filled on a remount while already live). While live: a dim heartbeat trace brightens once per tempo-clock cycle; paused in background | none | Tally filled, full trace static |
| Countdown slam | Moment | Face-off countdown (`components/match-flow/countdown/countdown.tsx`), replaces the plain match countdown | Each numeral drops from 1.6x and lands (about 140ms, ease-out back); a Signal Red bar drains linearly over the whole countdown to a red GO; total length and match start unchanged: 3s, except a two-athlete own-weight match in which a phone films, which counts the server's 10s (`countdown_seconds`; numerals 10 to 1, the same slam and tick per numeral) and holds a still frame until it knows; the match clock reads 0:00 at GO either way (CONTRACT.md part 2 section 7) | `countdownTick` per numeral, `countdownGo` on GO | Numbers crossfade; the bar still drains linearly; haptics kept |
| Verdict confetti / SlamIn / RiseIn | Moment | Verdict step | Confetti and the SlamIn of "YOU WON" on a win verdict only; RiseIn (the rank strip) on every verdict; each once (timings in `moment`) | none | None (static verdict) |
| TIME slam | Moment | The timekeeper-mode live screen at time up (`components/match-flow/live/timekeeper-live-screen.tsx`) | The clock reaches full time: TIME (Bebas 88px, amber text) scales from 1.2 to 1 over 180ms, ease-out quad, once | none of its own | Shown still |
| Thanks rise | Moment | The timekeeper's done screen heading (`components/match-flow/steps/timekeeper-done.tsx`, through `RiseIn`) | A result was just recorded (completed within the last 2 minutes), once per match per app run: the heading rises 12px and fades in over `moment.riseIn`. Never on a reopen, remount, edit or refetch | none | Heading shown still |
| Arena ember | Ambient | Arena tab icon (`components/layout/arena-tab-icon.tsx`) | While live and no challenge is pending: three 2px embers (two `heatOrange`, one Signal Red) rise off the blade tips, one at a time, 2400ms cycle | none | One static ember above the crossing |
| Countable embers | Ambient | Arena tab icon | 1 to 3 pending incoming challenges: one 2.5px heat-red (`#EC6A74`) ember per challenge on one shared 2400ms clock, never fading below 0.35 opacity so they stay countable, in place of the red count pill (the pill returns above 3); they replace the live embers while showing and stop while the Arena tab is focused; VoiceOver keeps reading the count | none | N static embers |
| Blade clash | Moment | Arena tab icon | Live (as drawn) false to true by the athlete's own Go Live tap, once per attempt (the optimistic chip turning green on the tap, or a fresh fix landing; never again after RECONNECTING), or the pending incoming count increases: the Swords halves spread and snap together with a tiny Signal Red spark (about 220ms). Never for an automatic restore (foreground, after a match, cold start) | `goLive` on a tapped go-live only, once per attempt; none for a restore; none for a challenge (the prompt sheet already fires `challengeArrived`) | No clash, no spark |
| Tab select bounce | Reactive | All five tabs | Pressing a tab that is not active: squash to 0.86, `select` spring back | `select` | No scale |
| Press scale | Reactive | `PressableScale` (`apps/mobile/components/ui/pressable-scale.tsx`): every `Button` (including glass Allow camera on the live screen), every `FightButton`, the Arena Challenge CTAs (`OutlineAction` ROLL, the Closest Match CTA, the competitor row), every Go live control (go-live plate, Mat Board live/offline segments, offer and row Go live), Decline / Accept on the challenge prompt, the live Pause / Resume, the face-off weight edit, save and cancel, the result Change and finish-time edit, the highlight fullscreen button and player toggle, the new-highlight poster, the SearchSelect and date-of-birth Done, and the update-banner dismiss | Press-in to 0.97 (`instant`), release on the `press` spring; disabled controls do not move, nor does a `still` one (the locked angle chips, which keep their element and their press) | Opt-in `haptic` prop, used nowhere yet: Challenge already fires `press` itself, Go live gets `goLive` from the tab icon, Confirm result fires `press` after a successful confirm | 0.85 opacity dip while held, haptic kept |
| Sheet / modal present | Reactive (a Moment for the challenge prompt and the Arena prompts, which appear on a state change) | gorhom sheets through `useSheetChrome()` (`components/ui/sheet.tsx`): Share Profile, notifications, highlight pre-share and feedback. RN `Modal` through `useModalAnimation()` (`@/lib/motion`): bottom pickers slide (date of birth, `SearchSelect`, Film Room opponent), centered dialogs fade (`Dialog` / Compare Stats, the challenge prompt, start blocked, go-live location). The live menu popover and the critical update modal have no animation | A sheet or modal opening or closing: gorhom slides on a `fast` (240ms) brand ease-out timing (also the snap after a drag) with the `on-media-scrim` backdrop fading with it; RN `Modal` uses the platform slide or fade | none (the challenge prompt's `challengeArrived` belongs to the challenge, not the present) | Appears and disappears in place: `animationType` `"none"`, gorhom `ReduceMotion.Always` |
| Accept sweep | Moment | Accept on the incoming-challenge prompt | Tapping Accept: the lifted Signal Red fill sweeps left to right (260ms), one glint, label becomes "Accepted" (VoiceOver value "Accepted", label unchanged); the accept call goes out first and is never delayed; a failed accept returns the button to Accept | `accept` (never `press` as well) | Instant fill and label swap |
| Steel sheen | Ambient | `SteelSheen` (`apps/mobile/components/ui/steel-sheen.tsx`) via the `sheen` prop of `Button` / `FightButton`: Accept on the challenge prompt and Confirm result in the match-flow confirm step only (one per screen) | While the action waits on this user and the button is enabled: an 800ms sweep with about 2s rest; paused in background | none | No sheen |
| Challenge afterglow | Moment | Incoming challenge strips (`components/arena/afterglow-edge.tsx`) | A new challenge: the 2px bottom edge cools from hot to the hairline over 2000ms, timed from the earlier of the challenge's `created_at` and the first time this app run drew it, so a re-render, remount or old challenge shows it cooled | none | Cooled at once |
| List enter stagger | Moment | `useFirstLoadEntering` (`@/lib/motion`): Rankings, Arena roster, Profile recent matches | FIRST load only: rows rise 8px and fade, 60ms apart, first 8 rows; never on refetch, refresh, pagination or recycling | none | None |
| Rank-up swap flare | Moment | Rankings | First open after the athlete's last-seen rank improved: the old order swaps to the new (450ms layout transition) and a skewed Signal Red flare sweeps the row (500ms); once per climb | none | New order, no transition |
| Skeleton shimmer | Ambient | Skeletons (`components/ui/skeleton/skeleton.tsx`): Home, Rankings, Profile, Arena, match detail, Film Room, the highlight viewer poster frame | While loading: one module-level 1400ms clock drives a faint band across every bar, in phase; only `translateX` animates (replaces the old opacity breath). Bars are `plate-bright`, one tier above the `plate` they sit on, and the band is `ink` at 8% opacity, so bars read at rest | none | Plain static `plate-bright` bars, still visible on a plate |
| Launch splash reveal | Moment | `SplashReveal` / `SplashStatement` / `SplashGlowStatement` with `ErMark` | Once per cold start, handing off from the native splash (the one sanctioned on-mount moment). The climb's odometer is `RollingNumber` on the UI thread (the whole 480-point climb over `NUMBER_ROLL_MS` 900ms, out-cubic). The Statement's glow ramps in with the ignite, breathes up and back once and rests at its baseline; it never loops. Its static white text halo (`textShadow`, `splash-statement.tsx`) is the app's only shadow, sanctioned for this moment only: never copy it to product UI. Timing and curves are splash-local, sourced from `@jits/shared/constants` rather than `@/lib/motion`: the brand ease-out from `SPLASH_REVEAL.EASING_BEZIER` (the same curve as `easing.brandOut`), the Glow Statement's expand settle `SPLASH_GLOW_STATEMENT.EASING_EXPAND`, and an `Easing.inOut(Easing.ease)` glow breathe | Heavy impact at the lock beat | Resting frame, read with `useReduceMotion()` on the first frame and dismissing at the same moment. A late switch snaps to the resting frame, drops the pending lock haptic and dismisses after at most the reduced-motion hold |
| Hold-to-end fill | Reactive | Live match, End match button (`components/match-flow/live/hold-to-end-button.tsx`) | While the finger holds: a Reanimated shared value scales a full-size fill (`scaleX` from the left; `scaleY` from the bottom on the landscape tile) and the 2px rule under the label, linear over `HOLD_TO_END_MS` 1200ms; no width animation. The end comes from its own timer, never the fill. An early release retracts it over `duration.fast` on the brand ease-out | `matchEnd` when the hold completes | Unchanged (it tracks the touch) |
| Time-up drain bar | Moment | Live match state strip (`components/match-flow/live/state-strip.tsx`) | Time is up: a 2px bar empties on `scaleX` from the left, linear over the auto-end delay (`AUTO_END_DELAY_MS` 1000ms), on the UI thread; the auto-end itself is timed by the live step, not the bar | none | Unchanged (it is a timer, not decoration) |
| Offline banner | Moment | Root layout, challenge prompt (`components/offline-banner.tsx`) | Connectivity changes: slides down on the UI thread when offline (Reanimated `translateY`, `duration.fast` 240ms, brand ease-out); its content drops at once when back online | none | Appears in place, no slide |
| Angle crossfade | Moment | `AngleViewStack` (`apps/mobile/components/film-room/angle-view-stack.tsx`) for a keep-watching switch, `SwitchOverlay` (`apps/mobile/components/film-room/switch-overlay.tsx`) for an in_place one, match player | An exact-synced angle switch lands. Keep-watching (jits-xfvd.19): the outgoing angle, still live and playing on the top view, fades from 1 to 0 over the incoming angle (already in step and fully opaque beneath it), `duration.fast` (240ms) on the brand ease-out, inside the hook's 300ms settle; the clock, seek bar, key moments and the switcher's selection flip as it starts. In_place (the fallback, or the return after a failed in_place switch): the held still of the outgoing frame fades out over the landed video, same timing | `select` on the accepted tap (switcher), none here (no haptic on landing) | Cut: the outgoing view (or the still) is removed at landing |
| Angle dip | Moment | `AngleViewStack` (keep-watching) or `SwitchOverlay` (in_place), match player | An approximate (clock-only or unsynced) angle switch lands (a keep-watching angle that does not cover the moment crossfades like an exact one): `ON_MEDIA.black` fades in over `moment.angleDip` (80ms), the outgoing view (or the still) is removed, the black fades out over 80ms (160ms in all). The dev-only multi-angle player (`AngleStack`, `components/film-room/multi-angle/angle-stack.tsx`, behind `isMultiAnglePlayerEnabled()`, off in every release bundle) draws the same dip with React Native `Animated.timing` on the native driver (`DIP_MS` 80), a reviewed exception to the Reanimated rule while it stays dev-only; move it to Reanimated before it ships | none | Cut |
| Audio crossfade | (audio, no animation) | `useVideoPlayback` (`apps/mobile/lib/match-detail/use-video-playback.ts`), match player | A keep-watching switch: the outgoing angle keeps its audio while the new one loads muted underneath; an exact-synced landing ramps the two volumes equal-power (cosine out, sine in) in 6 JS-timer steps over `CROSSFADE_MS` 240ms (= `duration.fast`), with the picture; an approximate landing cuts the audio at the bottom of the dip; the kill switch `AUDIO_RAMP` false cuts at the crossfade's midpoint | none | Unchanged: Reduce Motion changes the picture only |
| Held frame | (no animation) | `SwitchOverlay`, match player | While an in_place angle switch is pending: a native still of the outgoing frame (`expo-image`, `contain`) covers the player, so no black and no frame 0 of the next angle shows; dropped at once if the switch is still pending after 4s. A keep-watching switch holds no still: the outgoing angle stays live on screen | none | Same |
| Syncing pill | Moment + Ambient | `SyncingPill` (`apps/mobile/components/film-room/syncing-pill.tsx`), match player under the angle switcher | An angle switch not landed 200ms after the tap (keep-watching: the athlete keeps watching the outgoing angle under it): "SYNCING ANGLE" (exact) or "SWITCHING ANGLE" (approximate) fades in over `instant`, stays at least 400ms and until the switch lands, then fades out over `fast` (the approximate note and the failure tag share its slot and never overlap it: the note appears only once the pill is gone, and a failed or abandoned-for-failure switch removes the pill at once, no fade, for the failure tag); while up, a 2px band of `on-media text2` sweeps its bottom edge (`duration.shimmer` 1400ms, linear, `translateX` only), paused in background. Hidden from screen readers (the segment's busy state carries it) | none | Shown and hidden in place, static full-width bar |
| Angle segment press | Reactive | `AngleSwitcher` (`apps/mobile/components/film-room/angle-switcher.tsx`), match page plate and match player | Press scale 0.97 through `PressableScale`. The lock (jits-xfvd.19): from the tap until the switch settles or is abandoned, the tapped segment is selected and busy (`accessibilityState`), every other one disabled and dimmed to `opacity-disabled` (0.5); locked segments do not move and a tap on one is ignored (counted in telemetry) | `select` on a new angle only while unlocked (none on the active one, on a locked one, at the landing or at an abandon) | 0.85 opacity dip, haptic kept; locked segments do not dip |
| Reel ring pulse | Moment | `ReelTile` (Home lane, Matches carousel) | The first unseen reel tile appears for the first time in a session, or a building tile lands as ready: the tile scales 1.0 to 1.04 and back over `moment.reelRingPulse` (600ms), once | success on the building-to-ready reveal only | No pulse (the ring alone marks it) |
| Reel reveal | Moment | `ReelTile` via `ReelCarousel` (`apps/mobile/components/reels/`) | A building tile lands as ready while the carousel's screen is focused: the ready tile fades in over `duration.fast` (240ms), together with the ring pulse | `reelRevealed` once per landing | No fade (the ready tile and its ring appear at once); the haptic still fires |
| Reel cube turn | Reactive | Stories viewer (`apps/mobile/components/highlight-viewer/stories/`), the full-screen highlights viewer (specs/matches-tab 8.3) | A horizontal drag between reels: the current and the next (or previous) reel turn as two faces of a cube about their shared edge with the finger (perspective 1100, each face dimmed by `void` up to 60% as it turns away), on the UI thread; release commits past 25% of the width or a 450 pt/s flick and finishes on a spring (stiffness 200, damping ratio 0.95, about 350 ms), else springs back (stiffness 320, damping 32). The first reel rubber-bands toward previous (25% of travel, at most 18% of the width). Taps and auto-advance are cuts, never a cube | none | The two reels cross-fade by the drag's progress with the same commit rules; a commit finishes the fade over 200 ms |
| Reel chrome fade | Reactive | Stories viewer: the progress bars, top row, rail, meta and any banner | A press held still for 220 ms pauses the reel and fades the chrome to 0 over 150 ms; release fades it back over 150 ms; a hold that starts moving restores it at once | none | Chrome hides and returns at once |
| Reel progress glide | Ambient (a readout of playback) | Stories viewer progress bars (`apps/mobile/components/highlight-viewer/stories/stories-progress-bars.tsx`) | While the current reel plays: the current segment's fill follows `currentTime / duration` on the UI thread, gliding linearly over `PROGRESS_STEP_MS` (250ms, `lib/motion/stories-motion.ts`) between the roughly 4 Hz time updates; a restart (progress going down) snaps back at once | none | Unchanged: the glide carries information (how far into the reel), so it still moves |
| Reel zoom open / close | Moment | Stories viewer shell (`apps/mobile/components/highlight-viewer/transition/`), opened from the Home and Film reel rows | A real navigation. Open: the card grows out of the tapped tile's poster rect (corners from the tile's 4 pt) to full screen on a spring (stiffness 250, damping 28, about 300 ms) while the `void` backdrop fades in, and the tile is hidden while the viewer is open; playback and gestures wait for it to settle. The chrome stays hidden during the zoom (the card flies as a bare poster) and fades in over `CHROME_FADE_MS` (150 ms) when the open settles; it fades out over 150 ms at the dismiss commit and at the start of every other close. Close (close button, swipe down, end of list, Android back, accessibility escape): the row scrolls without animation to the last watched reel, then the card flies into that tile (stiffness 320, critically damped, about 300 ms) while the backdrop fades out, and the tile shows again. With no tile (single-reel mode, a deep link, a reel paged in past the row, an unmounted row) the card fades out while scaling to 0.92 over 200 ms; an open with no tile fades in over 200 ms | none | 200 ms fade in and fade out, no zoom; the chrome appears and leaves at once |
| Reel swipe-down dismiss | Reactive | Stories viewer shell | A downward drag: the card follows the finger, scales to `1 - 0.34 * min(dy / 700, 1)`, rounds up to 8 pt and the backdrop fades to `1 - 0.9 * d`; upward travel is resisted at 15%; playback pauses. Release commits past 130 pt, or 500 pt/s with at least 20 pt, into the zoom close; otherwise it springs back (stiffness 420, damping 36) and the reel resumes | none | The card moves vertically only (no scale, no corner change); a commit fades it out over 200 ms |
| Reel building shimmer | Ambient | Building `ReelTile` (`apps/mobile/components/reels/reel-tile-building.tsx`) | While a reel is being made: a skewed `ON_MEDIA.glass` band sweeps the scrimmed poster every `duration.shimmer` (1400ms), linear, repeating | none | No sweep (static scrim and step plate) |
| Feed silent video | Ambient (the post the athlete is resting on) | Home feed highlight posts: `FeedSilentVideo` (`apps/mobile/components/home/feed/feed-silent-video.tsx`) over the 4:5 poster, one shared muted player (`apps/mobile/lib/home-feed/autoplay/`) | Allowed by the owner on December 23, 2026 ("I like how the videos play in silent as you slow down and they are active. We want that!"). Once scrolling slows or stops, the post nearest the middle of the list with at least 60% of its media showing plays muted and looped after about 250ms; a fast fling starts nothing. The video fades in over the poster (`duration.fast`, 240ms, brand ease-out) only once a frame is up, and fades back and pauses when the post leaves the 60% zone. It stops at once when Home is not the screen on top (the viewer, a sheet, another tab), the app is in the background or the flag is off. Never sound, never a haptic, never marks a reel seen | none | No video at all: the poster stays |
| Swipe hint | Moment | `SwipeHint` (`apps/mobile/components/highlight-viewer/swipe-hint.tsx`), the reel swipe viewer | C-V1 appears (once per install, lanes of 2+ reels): the up chevron lifts 4 pt and back twice (`duration.fast` each way, brand ease-out); the hint leaves without animation after the first swipe or 4 s | none | Still chevron, appears and leaves in place |
| Milestone burst | Moment | `MilestoneBurst` (`apps/mobile/components/milestones/milestone-burst.tsx`) inside `MilestoneMoment`, over the celebrated Matches card or the Home / Matches Highlights carousel | A milestone is claimed (`useMilestoneCelebration`: first match, first win, first highlight; once per athlete per device, within 7 days, never during an active Arena match, under the challenge prompt or the live menu, or while the surface is blurred): 14 sharp rectangles in the verdict confetti colours (Signal Red fill, ink, Signal Red text) fall and turn once, each over `moment.milestoneBurstFall` (900ms) on in-quad, starting up to `moment.milestoneBurstStagger` (180ms) apart and fading over `moment.milestoneBurstFade` (300ms) after `moment.milestoneBurstFadeDelay` (600ms), so the burst ends within 1.2 s; a first match that was a loss uses ink steps only (`ink`, `ink-2`, `ink-3`) | `milestone` when the burst starts; none for a loss | No particles (the banner and the haptic still show) |
| Milestone banner | Moment | `MilestoneBanner` (`apps/mobile/components/milestones/milestone-banner.tsx`), above the celebrated card or carousel | The same claim: a one-line status plate (C-C1 to C-C3, 3 pt left rule: gain green for a first win, ink otherwise) shows at once and fades out over `duration.fast` (240ms) after 4 s or on tap | none (the burst owns the haptic) | Appears and leaves in place |
| Theme switch | Reactive | `ThemeSwitch` on Welcome (signup G·K, mobile only; `components/ui/elo-system/theme-switch.tsx`) and the Profile > Account theme row (`ThemeSwitcherRow`) | A tap on a segment that is not the current one: the selection moves at once (0ms) and the choice is saved, then the dip (`ThemeDip`, `apps/mobile/lib/theme/theme-dip.tsx`, Reanimated on the UI thread): a full-screen veil in the OLD theme's `void` fades in to opaque over `duration.instant` (100ms, linear); while it covers the screen the scheme swaps and the veil takes the NEW theme's `void`; once the new theme has rendered, the veil fades out over `duration.instant` (linear). If nothing re-renders, the veil lifts after at most 300ms (`THEME_DIP_SWAP_TIMEOUT_MS`, a safety wait, not a motion duration). No dip when the choice resolves to the scheme already on screen, that is, switching from Auto to Light or Dark when the phone already shows that appearance: a plain swap. Choosing Auto from Light or Dark always dips (the phone's appearance cannot be read under an override; on a phone already in the old appearance that shows `void` for about 500ms: 100 in, the 300ms wait, 100 out). A second tap during the fade in wins at the swap; a tap during the swap or the fade out applies at once with no new dip. A tap on the current segment does nothing. Never on mount or when the phone changes appearance under Auto. A 240ms `brandOut` true crossfade is deferred to a TestFlight build (needs a native snapshot module) | `select` | An instant cut, no veil; the haptic stays |

### Other

- **Wake lock (mobile):** the live match step keeps the screen awake via `expo-keep-awake`.
- **Web:** the web app keeps its reactive transitions and `.stagger-children` / `animate-page-in` (see [Web interaction patterns](#web-interaction-patterns)); the Motion Rule's tiers and rules apply to it as well.

### Kit names for the colors the Motion Rule names

`heatOrange` (`lib/tokens.ts`) is the kit's `heat-orange`; `heatRed` (`#EC6A74`, the countable embers) is `heat-red`; Signal Red is `signal-red`; the lifted red of the Accept sweep is `signal-red-lift`; Gain Green is `gain-green`. Heat colors appear only in the Arena ember, countable embers, the blade clash spark and the challenge afterglow.

## Accessibility

Contrast, motion sensitivity, labels and text size. The floors: text 4.5:1 on its ground (3:1 at 24px and up, or bold 19px and up); any border, rule, icon or mark that carries meaning 3:1. Ratios below are WCAG 2 contrast computed from the exact token values in both themes; alpha colors are composited over the ground they sit on. Failing source pairs stay exact and are flagged, never re-tinted.

### Text on surfaces

Every text token passes 4.5:1 on every surface in both themes. `plate-bright` is the worst case in both, by design: it sets the floor the code's comments quote (for example `ink-3` 4.60:1 dark, 4.64:1 light).

#### Dark theme, text (floor 4.5:1)

| Text token | on `void` | on `panel` | on `plate` | on `plate-bright` |
|---|---|---|---|---|
| `ink` | 16.27 | 15.49 | 13.52 | 12.18 |
| `ink-2` | 7.55 | 7.19 | 6.27 | 5.65 |
| `ink-3` | 6.14 | 5.85 | 5.10 | 4.60 |
| `signal-red-text` | 6.28 | 5.98 | 5.22 | 4.70 |
| `negative` | 6.28 | 5.98 | 5.22 | 4.70 |
| `neutral` | 6.14 | 5.85 | 5.10 | 4.60 |
| `gain-green` | 8.41 | 8.01 | 6.99 | 6.30 |
| `attention` | 8.93 | 8.50 | 7.41 | 6.68 |

#### Light theme, text (floor 4.5:1)

| Text token | on `void` | on `panel` | on `plate` | on `plate-bright` |
|---|---|---|---|---|
| `ink` | 18.32 | 16.04 | 14.75 | 13.27 |
| `ink-2` | 7.22 | 6.32 | 5.82 | 5.23 |
| `ink-3` | 6.40 | 5.60 | 5.15 | 4.64 |
| `signal-red-text` | 6.37 | 5.58 | 5.13 | 4.62 |
| `negative` | 6.37 | 5.58 | 5.13 | 4.62 |
| `neutral` | 6.40 | 5.60 | 5.15 | 4.64 |
| `gain-green` | 6.41 | 5.61 | 5.16 | 4.64 |
| `attention` | 6.78 | 5.93 | 5.46 | 4.91 |

#### Labels on the red fill

| Pair | Ratio | Status |
|---|---|---|
| `on-signal` on `signal-red` | 4.60 | Pass (both themes; the same values) |
| `on-signal` on `signal-red-lift` | 5.67 | Pass |
| `ink` (dark, `#E8EDF2`) on `signal-red` | 3.54 | FAIL: the pre-repair pairing. Never put white on the red. The legacy shadcn `Button` default variant did, until WP4 deleted it |

### Fills, rules and marks

#### Dark theme, fills, rules and marks (floor 3:1)

| Mark token | on `void` | on `panel` | on `plate` | on `plate-bright` |
|---|---|---|---|---|
| `signal-red` | 4.60 | 4.38 | 3.82 | 3.44 |
| `signal-red-lift` | 5.67 | 5.40 | 4.71 | 4.25 |
| `heat-orange` | 6.89 | 6.56 | 5.72 | 5.16 |
| `heat-red` | 6.28 | 5.98 | 5.22 | 4.70 |
| `hairline-strong` | 2.24 FAIL | 2.21 FAIL | 2.08 FAIL | 1.97 FAIL |
| `hairline` | 1.72 FAIL | 1.73 FAIL | 1.68 FAIL | 1.63 FAIL |
| `attention-rule` | 4.83 | 4.71 | 4.31 | 4.01 |

#### Light theme, fills, rules and marks (floor 3:1)

| Mark token | on `void` | on `panel` | on `plate` | on `plate-bright` |
|---|---|---|---|---|
| `signal-red` | 3.98 | 3.49 | 3.21 | 2.89 FAIL |
| `signal-red-lift` | 3.23 | 2.83 FAIL | 2.60 FAIL | 2.34 FAIL |
| `heat-orange` | 2.66 FAIL | 2.33 FAIL | 2.14 FAIL | 1.93 FAIL |
| `heat-red` | 2.92 FAIL | 2.55 FAIL | 2.35 FAIL | 2.11 FAIL |
| `hairline-strong` | 2.22 FAIL | 2.19 FAIL | 2.16 FAIL | 2.13 FAIL |
| `hairline` | 1.63 FAIL | 1.62 FAIL | 1.61 FAIL | 1.60 FAIL |
| `attention-rule` | 2.87 FAIL | 2.71 FAIL | 2.62 FAIL | 2.50 FAIL |

#### Flagged source pairs (kept exact)

1. **`signal-red` on light `plate-bright`: 2.89:1.** A red rule or fill on a pressed or selected light surface drops below 3:1. Light `void`, `panel` and `plate` pass (3.21 to 3.98:1).
2. **`signal-red-lift` on light `panel`, `plate`, `plate-bright`: 2.34 to 2.83:1.** The pressed CTA fill against light surfaces, a documented exception in web `tokens.css:284-290`; the label on it still reads 5.67:1.
3. **`heat-orange` and `heat-red` on every light surface: 1.93 to 2.92:1.** Both are fixed across themes. The countable embers carry a count (meaning), so in light mode they rely on VoiceOver's count and the 0.35 opacity floor. Heat stays fixed in both themes by decision (WP7 shipped `heat-orange` and `heat-red` with one value each).
4. **`attention-rule` on every light surface: 2.50 to 2.87:1.** The pending StatusPlate's dashed amber edge; the status also carries a word ("pending" state copy), so it is not color-only.
5. **`hairline` and `hairline-strong`: below 3:1 everywhere (1.60 to 2.24:1).** Fine for decorative separation. Not fine as the only signal of a state: a selected option must also step to `plate-bright` and show an `ink` check glyph, and an input's edge is not its only affordance.
6. **Gain and loss are told apart by hue alone at the color level.** `gain-green` against `negative` is 1.34:1 (dark) and 1.01:1 (light). The system already compensates: deltas carry an arrow and a sign ("▲ +14", U+2212 minus), outcome tags carry W / L / D letters, and LIVE carries the word. Keep it that way: never show a gain or loss by color alone.

### On media

On-media chrome sits over camera, video or photos, so its ground is unknown. Worst cases, composited over a white frame (and a black frame):

| Text | on `on-media-badge` (0.88 black) | on `on-media-scrim` (0.55 black) | on `on-media-tag` (0.45 black) |
|---|---|---|---|
| `on-media-text` | 14.06 (17.83) | 4.04 FAIL (17.83) | 2.85 FAIL (17.83) |
| `on-media-text2` | 7.87 (9.06) | 2.91 FAIL (9.06) | 2.20 FAIL (9.06) |
| `on-media-text3` | 5.17 (5.46) | 2.34 FAIL (5.46) | 1.86 FAIL (5.46) |
| `on-media-tag-text` | 12.23 (14.84) | 3.95 FAIL (14.84) | 2.88 FAIL (14.84) |
| `on-media-red` | 4.90 (6.22) | 1.41 FAIL (6.22) | 1.01 FAIL (6.22) |
| `on-media-win` | 7.27 (9.22) | 2.09 FAIL (9.22) | 1.47 FAIL (9.22) |
| `on-media-amber` | 7.71 (9.78) | 2.22 FAIL (9.78) | 1.56 FAIL (9.78) |

| Text on the light chip | over a white frame | over a black frame |
|---|---|---|
| `on-media-ink` on `on-media-chip` | 16.16 | 14.71 |
| `on-media-ink3` on `on-media-chip` | 5.64 | 5.14 |
| `on-media-ink-red` on `on-media-chip` | 5.62 | 5.12 |

Rule (the on-media contrast rule, WP7): on-media text sits only on `on-media-badge` or, for the dark inks, the light `on-media-chip`. The scrim, tag and glass fills are grounds for marks and controls; text on them is safe only over dark footage. `on-media-text3` belongs on the badge only (R3 CO-5, A1-4). `__tests__/lib/on-media-tokens.test.ts` recomputes the badge and chip columns above from the tokens and fails if one drops below 4.5:1. Text on a tag fill still ships on the HUD tag, the film tags and the opening-still tag (`hud-tag.tsx`, `match-hero.tsx`, `verdict-hero.tsx`, `moment-stepper.tsx`, `angle-switcher.tsx`, `countdown.tsx`; the old `poster-card.tsx` has since been deleted); those move to the badge fill in jits-3eeg.9, still open (they change pixels on the live and Film Room boards). The camera card's REC tag already sits on the badge.

### Reduce Motion

- Read the OS setting with `useReduceMotion()` from `@/lib/motion` (`lib/motion/use-reduce-motion.ts`); it is correct on the first frame. The launch splash reads it the same way (WP6); `lib/match-flow/use-reduce-motion.ts` is only a re-export for old imports.
- Every animation has a still end state that keeps the meaning: the final number, the cooled afterglow edge, one static ember, the filled ON AIR tally, plain skeleton bars (full table in the [registry](#registry)).
- PressableScale dips to `opacity-reduced-press` (0.85) instead of scaling.
- Haptics stay on under Reduce Motion. Never a haptic on a loss, a draw, or ambient motion.
- Modals and sheets appear and leave in place: RN `Modal` takes `animationType` from `useModalAnimation()` (`"none"` under Reduce Motion) and gorhom sheets take `animationConfigs` from `useSheetChrome()` (`ReduceMotion.Always`). See "Sheet / modal present" in the [registry](#registry).

### Labels and roles

- Every pressable that acts has `accessibilityRole="button"` and a label. The error boundary's "Try again" and "Sign out" were the last gap (R3 A1-1); both are `Button`s now (`components/error-boundary.tsx:89,92`), which carry the role and label.
- A `Pressable` with a single `Text` child takes its name from the text; icon-only controls need an explicit label ("Go back" on the AppHeader back button).
- Text inputs and switches need `accessibilityLabel` set to the visible label; React Native does not link a sibling `Text`. The ui `Switch` requires a `label` prop (it becomes the accessible name), and `EloTextInput` takes its enclosing `EloField` label by default (WP7, R3 A1-2).
- Tabs expose `accessibilityState.selected` and an `accessibilityValue` for badges ("2 challenges", "3 NEW"; `elo-tab-bar.tsx:66-75`); the countable embers keep the count readable.
- Moments speak their result once: VoiceOver reads only the final ELO and delta after the odometer roll; the Accept sweep sets the value "Accepted" while the label stays.
- Busy buttons set `accessibilityState.busy` (FightButton); make it the canonical busy pattern.

### Text size and Dynamic Type

- 10px is the floor (`palette.ts:28`: `text3` is for "labels only, mono 10px and up"). WP5 lifted the thirteen 8 and 9px sites the October audit found (R3 A1-3): only the CountPill digit (9px) and the pinned launch-splash sizes fall outside the scale.
- Fixed-height chrome caps Dynamic Type: `maxFontSizeMultiplier={1.3}` on CountPill, OutlineAction (`MAX_SCALE`), the header status chip and the header rating (`HEADER_ELO_MAX_FONT_SCALE`); the BrandHeader wordmark is capped at 1. Everything else scales.
- The new Home's feed and On the mat strip cap their text at 1.4 (`FEED_MAX_FONT_SCALE`, the strip's `STRIP_MAX_FONT_SCALE`). Past that, post titles broke inside names and one post filled the screen; the capped strip keeps a fixed height, and a day heading's height follows from the text size alone, so the "new highlights" button can be placed under it. That button's own text stops at 1.3 (`NEW_HIGHLIGHTS_MAX_FONT_SCALE`), so a two-digit count stays clear of the post's NEW mark on a 360 pt screen.
- The smallest tappable text is "Not now" (10px `ink-3` underlined mono, `practice-offer-card.tsx:50-57`); check it at large Dynamic Type sizes (R3 A1-5).

### Touch targets

44px minimum (`size-hit`). Compact controls reach it with `hitSlop` (OutlineAction: 28px tall plus 8px above and below), never with fake margins.

## Components

The family map of the mobile app (`apps/mobile`), which component is canonical in each family, and what is legacy. Each kit card (`components/<Comp>/`) is a static HTML twin of a React Native component, drawn from the code with these tokens; React Native cannot run in the preview frame, so every card README says which RN file it was hand-written from.

Three token channels exist in code, and the kit draws all three from the same tokens: NativeWind ELO classes (most components), `usePalette()` JS colors (the match flow; a mirror of the same values), and the fixed `ON_MEDIA` / `BROADCAST` on-media set (chrome over video). The legacy shadcn classes were a fourth channel; WP4 removed them (see [Legacy](#legacy-retired-wp4)).

### Which component to use

| I need... | Use | Not |
|---|---|---|
| A destructive action | `Button` destructive: an outline in `negative` | a red fill (the retired `DestructiveButton`) |
| A primary action | `Button` primary (`components/ui/elo-system/button.tsx`; `FightButton` is its match-flow alias) | a hand-rolled `bg-cta` Pressable (the shadcn `Button` was deleted by WP4) |
| A secondary or text action | `Button` secondary / ghost | a raw `Pressable` with an `active:` class |
| An action over camera or film | `Button` glass | a hand-rolled glass `Pressable` |
| A compact strip action (ROLL, OPEN, CANCEL, CONFIRM) | `OutlineAction` | a small `Button` |
| Anything pressable that commits | `PressableScale` underneath | raw `Pressable` with a function `style` |
| A still pressable (rows, chips, toggles, chrome over video) | `StatePressable` (`dim` for the 0.7 pressed dip) | raw `Pressable` with no pressed feedback or a function `style` |
| A container | `Plate` (variants default, accent, live, win, loss) | shadcn `Card` (deleted, WP4) |
| An Arena strip | `StripShell` (compact Plate on `panel`, 3px rail) | |
| A caps label tag | `MetaTag`; `Badge` is the same tag with tones (WP4) | |
| Win / loss / draw | `OutcomeTag` | |
| A filter or segment | `Chip` (+ a row of chips); selected = `plate-bright` fill, `hairline-strong` border, `ink` label | shadcn `Tabs` (deleted, WP4) |
| A count badge | `CountPill` | |
| Live state | `LivePill`, `LiveDot` | a green dot drawn by hand |
| A rating | `EloTile` with `RollingNumber` | |
| A rating change | `DeltaNumber` (static) or `DeltaChip` (after a roll) | a third formatter |
| A person | `Avatar32` (square initials or photo) | shadcn `Avatar` (round, deleted by WP4), `InitialsBlock` outside the match flow |
| A notice | `toast.success / error / info` (`BrandToast`) | a banner for a one-off message |
| Loading | the skeleton set (`SkeletonProvider`, `SkeletonBlock`, `SkeletonPlate`, ...) | a free-floating red `ActivityIndicator` |
| A busy action | `Button busy` (the busy-button pattern) | a spinner next to a button |
| A picker | `SearchSelect` (`NativeSelect` wraps it) | shadcn `Select` (deleted, WP4) |
| A sheet | `Sheet` or a `BottomSheetModal` spreading `useSheetChrome()` with `SheetBackdrop` (`components/ui/sheet.tsx`); an RN `Modal` picker uses `SHEET_RADIUS`, `panel`, `ON_MEDIA.scrim` and `useModalAnimation("slide")` | gorhom's default 15px radius, a sheet's own background, handle or black backdrop literal |
| A short form of related fields (signup) | `InsetFormGroup` + `InsetFormRow` (mobile only) | a stack of FormFields inside one Plate |
| A required choice of two or three (signup) | `SegmentedControl` (mobile only) | a row of Chips, a red selected segment |
| One error for a group of fields or boxes | `GroupErrorLine` (`negative`, alert role) | a toast, or an error under every field |
| A step's primary action above the keyboard | `PinnedCtaBar` (mobile only), the last child after a flex-1 ScrollView | an absolutely positioned bar over the form |
| A signup step's back, progress and counter | `StepBar` (mobile only) | `AppHeader` with a title |
| Terms and waiver consent at signup | `ConsentBlock` (required boxes edge `ink-3`, decision 21) | `selectionSurface` boxes (their `hairline-strong` edge is 2.23:1) |
| The 112pt signup photo | `PhotoAvatar` (mobile only) | `ProfileAvatar` (80pt, the Profile tab) |
| The appearance choice on Welcome | `ThemeSwitch` (Auto, Light, Dark; mobile only) | `ThemeSwitcherRow` (the Profile tab's settings row) |

### Families

#### Actions

| Component | Path | Status |
|---|---|---|
| `PressableScale` | `components/ui/pressable-scale.tsx` | Canonical press primitive: 0.97 scale on `duration.instant` brand ease-out, `spring.press` release, optional semantic haptic |
| `StatePressable` | `components/ui/state-pressable.tsx` | Canonical still pressable |
| `Button` | `components/ui/elo-system/button.tsx` | The one brand button (WP3): primary / secondary / ghost / destructive / glass, `busy`, `disabled` (the one 0.5 dim), `height` 56, `icon`, `trailing`, `haptic`, `sheen`, on `PressableScale` |
| `FightButton` | `components/match-flow/fight/fight-ui.tsx` | Thin match-flow alias of `Button` (primary / secondary / ghost) |
| `OutlineAction` | `components/arena/strip-primitives.tsx` | Canonical compact action: 28px tall, `radius-tag`, `hairline-strong`, `action-sm` label, 44px hit area |
| `SteelSheen` | `components/ui/steel-sheen.tsx` | Ambient sweep on a waiting-on-you button (Accept, Confirm result) |
| shadcn `Button` | `components/ui/button.tsx` | Deleted by WP4; the update banner, its last caller, is on the unified `Button` |

Cards (Actions family): **Button** (primary, secondary, ghost, destructive outline in `negative`; states rest, pressed, disabled, busy) and **OutlineAction**.

#### Status and badges

`MetaTag` (23 uses) is the canonical tag: `hairline` border, `radius-tag`, `meta-label` text in `ink-2`. `OutcomeTag` and `LivePill` are semantic wrappers. `CountPill` (`components/ui/count-pill.tsx`) is the filled count: `signal-red` fill, `on-signal` 9px mono bold digits, `radius-tag`, shared by the header bell and the tab bar. `HeaderStatusChip` (`components/layout/header-status-chip.tsx`) sits on every tab root and says live (`gain-green` edge), neutral (`ink-3` edge) or incoming (`signal-red` edge). Overlapping tags (`FilmBadge`, `HudTag`, participant `StatusBadge`) fold into one tag with tones. `Badge` (`components/ui/badge.tsx`, admin members) already is that tag since WP4: the `MetaTag` look with tones `default` (`hairline-strong` border, `ink`), `secondary` (`plate` fill, `ink-2`), `destructive` (`negative`), `success` (`gain-green`, wins only) and `outline` (exactly `MetaTag`).

Cards (Status family): **MetaTag**, **LivePill** (with LiveDot), **CountPill** (with tab badges), **StatusChip** (the header status chip, `components/layout/header-status-chip.tsx`: a 28px frame in a 44px row, every live, offline, challenge, timekeeping and CONFIRM state) and **FilmStatus** (the app-wide upload strip and the Film status plate, `components/video-status/`).

#### Data and ELO

| Component | Path | Notes |
|---|---|---|
| `EloTile` | `components/ui/elo-system/elo-tile.tsx` | Sizes hero 96, large 64, medium 44, small 36; before/after; tone positive / negative / amber; optional 3px `signal-red` bottom bar |
| `RollingNumber` | `components/ui/elo-system/rolling-number.tsx` | The odometer roll (600ms, once per result); mobile only |
| `DeltaChip` | `components/ui/elo-system/delta-chip.tsx` | "▲ +14" pop after the roll; mobile only |
| `DeltaNumber` | `components/ui/elo-system/delta-number.tsx` | Static signed delta, s 12 / m 16 / l 28 |
| `RankRow` | `components/ui/elo-system/rank-row.tsx` | Ladder row; leader marked by a `signal-red` left rule; every rank numeral is data, the leader's in `ink` (WP2, R3 RK-1) |
| `ParticipantRow`, `DataRow` | `components/ui/elo-system/` | `DataRow` is unused on mobile |
| `Mono`, `StakesStrip`, `RatingBlock`, `StatusPlate` | `fight-ui.tsx` | Match-flow building blocks on `usePalette()` |

Cards (Data family): **EloTile**, **RollingNumber** (settled frame), **DeltaChip**, **ListRow** (the match, rank, participant, activity and notification rows: one row anatomy, gain and loss color only on numbers).

#### Navigation

`EloTabBar` (`components/layout/elo-tab-bar.tsx`): five tabs (Home, Arena, Film, Rankings, Profile; the third tab's label is FILM, while the feature, its route `matches` and the specs call it Matches) on `panel`, 18px lucide icons, `tab-label` text (`ink` active, `ink-3` inactive), a 2px `signal-red` top edge on the active tab, tab select bounce. The web bottom bar (`NAV_TABS` in `apps/web/components/layout/nav-config.ts`) keeps four tabs: Home, Arena, Rankings, Profile. `ArenaTabIcon` (`components/layout/arena-tab-icon.tsx`) draws lucide `Swords` as two blade halves so it can carry heat: live embers, countable embers (1 to 3 pending), blade clash. Headers are one system of two slot layouts on the same 56px `panel` bar: `AppHeader` (pushed screens) and `BrandHeader` (every tab root: the wordmark, a rule and the athlete's rating, which opens Your numbers).

Cards (Navigation family): **TabBar** (with the Arena icon's live ember and countable embers), **AppHeader** (the pushed-screen header and the tab-root `BrandHeader`; the status chip has its own card), **Chip** (shipped in WP2: selected = `plate-bright`, `hairline-strong`, `ink`) and **SectionHeader** (the section title row: MetaTag title with an optional View all, the Arena and Mat Board labels, and the Film tab's month header).

#### Surfaces

`Plate` (71 sites, `components/ui/elo-system/plate.tsx`) is the surface: `plate` fill, 1px `hairline` border, `radius-plate`, `space-4` padding, and a left rail (1px default; 3px `signal-red` accent, `gain-green` live and win, `negative` loss). `StripShell` is its compact Arena strip on `panel` with `radius-tag` and a 3px rail (`signal-red` when someone wants you). `AfterglowEdge` cools a new incoming challenge strip's 2px bottom edge from heat to hairline over 2000ms. `OnAirStrip` (`components/arena/on-air-strip.tsx`) is the green ON AIR tally and heartbeat trace in the Arena body.

Cards: **Plate** and **YourNumbersSheet** (the sheet behind the header rating, `components/layout/your-numbers-sheet.tsx`) in the Surfaces family; **OnAirStrip** and **ChallengeStrip** (incoming, afterglow edge cooled) form the Arena family.

#### Feedback and loading

`toast` + `BrandToast` (`components/ui/toast.tsx`, 89 calls) is canonical: `plate` fill, `hairline-strong` border, `radius-plate`, a 3px left rule (success `ink`, deliberately not green; error `signal-red`; info `ink-3`), `toast-title` plus `body-12`, no shadow. The skeleton set (`components/ui/skeleton/skeleton.tsx`) runs one shared 1400ms shimmer clock. Skeleton bars (`SkeletonBlock`) are `plate-bright` (`bg-surface-4`), one tier above their host plate (`Plate`, `SkeletonPlate`, the rank and participant rows), with an `ink` band at 8% opacity, so they read at rest and under Reduce Motion (WP6, bead jits-3eeg.7). Banners (offline, update, upload progress, queue status) have no shared shell yet. Since WP4 the offline banner is a `panel` bar with a `hairline-strong` bottom edge and mono caps `ink` copy (R3 SC-1), the update banner is a `panel` card with a `hairline-strong` border, `ink` text and a `secondary` RESTART `Button`, and the critical update modal sits on `void` with `ink` / `ink-2` text (R3 SC-2).

Cards (Feedback family): **Toast**, **Skeleton**, **EmptyState** (with the error state: ghost the real surface, one action, an error never looks like empty) and **Banner** (the offline banner, the milestone banner, the timekeeper banners and the Home action cards).

#### Inputs and overlays

`SearchSelect` is the canonical picker; `NativeSelect` (`components/ui/native-select.tsx`) is a thin wrapper of it for the profile-setup gym field (no free text). `FormSheet` (`components/ui/form-sheet.tsx`) is the gorhom sheet around a short form (the highlight feedback form, the report and block sheets): dynamic height, keyboard aware, no swipe or backdrop close while a submit is busy, the shared chrome. Every gorhom sheet (Share Profile through the shadcn `Sheet`, the notifications panel, the highlight pre-share and feedback sheets) shares one chrome from `components/ui/sheet.tsx` (WP1): `useSheetChrome()` gives the `panel` fill, `radius-sheet` top corners with a square bottom, a `hairline` top edge, the 30x4 `ink-3` handle, a background with no VoiceOver stop and the Reduce-Motion-aware present; `SheetBackdrop` is the `on-media-scrim` backdrop. `SheetTitle` and `DialogTitle` are DM Sans 700 14px caps, tracking 1.68px, `ink`, role header; descriptions are Inter 13px `ink-2`; `DialogContent` is a `panel` card with a `hairline` border and `radius-sheet`. Every modal backdrop is the one scrim: `bg-on-media-scrim` in classes, `ON_MEDIA.scrim` in style props. A dismissable backdrop is a labeled button and a sibling of the card, never its parent (so VoiceOver reaches the card's controls). `AuthFormField` and `EloField` fold into one form field (WP3/WP5 follow-ups); both edge a focused input in `ink-2` (since WP2), and an error in `negative`. `Switch` has the one neutral look since WP2 (R3 ST-1): `switchColors()` gives an `ink` track when on, `ink-3` when off and a `void` thumb, and the face-off record toggle shares it.

**Sheets are the default modal.** A centered dialog is the documented exception for two cases (R3 SH-5, decided in WP1): a blocking prompt that must be answered and is not dismissed by a backdrop tap (the incoming challenge prompt by decision jits-02vo.3 with `radius-sheet`; `StartBlockedSheet`; `GoLiveLocationSheet`, which gates the system location prompt), and a short read-only overlay with no actions (`CompareStatsModal`, through `Dialog`). Anything else with actions or a list is a sheet.

Cards: **Sheet** (Surfaces family, shipped in WP1, 8px top corners); **FormField** (with Switch: `EloField` / `EloTextInput` and `AuthFormField`) and **SearchSelect** (with the gym row) form the Forms family.

#### Avatars and identity

`Avatar32` (`components/ui/elo-system/avatar-32.tsx`): a 28px square on device, `radius-tag`, `hairline-strong` border, photo or "F·L" initials in mono bold 10px on `plate-bright`. `Wordmark`: "ELO RATED" in Bebas Neue, sm 18 / md 22 / lg 48 / hero 72. `ErMark`: the animated E·R lettermark (same vector as `splash.svg`).

Card (Identity family): **Avatar**.

#### Media and highlights

Reels and match film. `ReelTile` and `ReelCarousel` (`components/reels/`) are the highlight lane on Home and the Film tab: a portrait poster tile with a 2px ring that is `unseen-ring` (`ink`) while a reel is unwatched and drops once it is watched (never Signal Red), a building state with a shimmer, and the reel ring pulse when a tile lands as ready. The Stories viewer (`components/highlight-viewer/stories/` and the viewer chrome around it) is the full-screen highlights viewer: always dark on the on-media tokens, segmented progress bars, a cube turn between reels, hold to pause, swipe down to close into the tile. `MatchFeedCard` (`components/matches/match-feed-card.tsx`) is the Film tab's full-width match card: the media frame with a square play glyph and a status badge, then the outcome tag, opponent, delta and date.

Cards (Media family): **ReelTile** (with the reel carousel), **StoriesViewer** (the viewer's chrome) and **MatchFeedCard**.

#### Match flow

Built from `fight-ui.tsx` and `fight-tokens.ts` on `usePalette()` and `ON_MEDIA` / `BROADCAST`. The face-off countdown (`components/match-flow/countdown/countdown.tsx`) slams Bebas numerals over the camera with a `signal-red` bar draining to a red GO. The live HUD (clock slab, athlete bar, HUD tags, hold-to-end) is the over-media layer. The verdict shows the odometer roll, the delta chip and, on a submission win, "the tap": three `signal-red` tick marks.

Cards (Match flow family): **Countdown**, **RatingMoment** (verdict rating card with the tap marks).

#### Signup G·K kit (mobile only)

Built for the new signup flow (epic jits-643p, spec `specs/signup-gk/spec.md` section 9) and not shipped until that flow goes live behind its flag; none has a web twin (spec PM12). Every piece reads kit tokens only and draws in both themes.

| Component | Path | Notes |
|---|---|---|
| `StepBar` | `components/ui/elo-system/step-bar.tsx` | 48pt: 44pt back chevron (`ink-2`, label "Back"; hidden on step 1, a `leading` slot takes it), `WizardPips` (`signal-red` done and current, decision 12), mono "N of 4" capped at 1.3x |
| `WizardPips` | `components/profile-setup/wizard-progress.tsx` | The pip track (`progressbar`), shared by the old `WizardProgress` (look unchanged) and `StepBar` |
| `PinnedCtaBar` | `components/ui/elo-system/pinned-cta-bar.tsx` | `panel` fill, `hairline` top edge, padding 14/16; rides above the keyboard via `useKeyboardHeight` (`lib/layout/use-keyboard-height.ts`: iOS will-events on the keyboard curve, Android did-events under edge-to-edge) |
| `InsetFormGroup`, `InsetFormRow` | `components/ui/elo-system/inset-form-group.tsx` | `plate` card, `hairline` edge, radius 4; rows 52pt with a 112pt label column; `hairline-faint` dividers inset 14 |
| `SegmentedControl` | `components/ui/elo-system/segmented-control.tsx` | 44pt segments, the selected state of decision 9, radiogroup of radios with `checked`, `select` haptic |
| `GroupErrorLine` | `components/ui/elo-system/group-error-line.tsx` | CircleAlert 16 + Inter 500 callout in `negative`; alert role, announced on iOS |
| `ConsentBlock` | `components/onboarding/consent-block.tsx` (+ `consent-row.tsx`, `consent-waiver.tsx`, `consent-copy.ts`) | Waiver plate with the Section 5 link, two required boxes (`ink-3` edge, decision 21), missed state in `negative`, focus to the first unticked box; `ConsentVersionLine` for the pinned bar |
| `PushPrimingCard` | `components/onboarding/push-priming-card.tsx` | `plate` card, 44pt bell box, title header; actions live in the PinnedCtaBar |
| `PhotoAvatar` | `components/onboarding/photo-avatar.tsx` | 112pt square, initials on `plate-bright` with a camera mark, Google source line (the G keeps Google's colors), ghost Change photo / Remove / Add photo |
| `ThemeSwitch` | `components/ui/elo-system/theme-switch.tsx` | Built in slice S3: Auto / Light / Dark, 136 x 34, radiogroup "Appearance"; default Auto (decision 20); tracks `theme_changed` (required `surface` prop: `welcome` on Welcome) |

The `components/ui/elo-system/` pieces (`StepBar`, `PinnedCtaBar`, `InsetFormGroup`/`InsetFormRow`, `SegmentedControl`, `GroupErrorLine`, `ThemeSwitch`) are exported from its `index.ts`; the `components/onboarding/` pieces are imported by path.

Cards: **StepBar** (Navigation), **PinnedCtaBar** (Actions), **InsetFormGroup**, **SegmentedControl**, **GroupErrorLine**, **ConsentBlock**, **ThemeSwitch** (Forms), **PushPrimingCard** (Surfaces), **PhotoAvatar** (Identity).

### Canonical kit set

The 41 cards in `components/`, by family (the `group` on each card). The cover (`components/Cover/`) is a preview only and is not counted.

| Family | Card | RN source |
|---|---|---|
| Actions | Button (WP3: primary, secondary, ghost, destructive outline in `negative`; rest, pressed, disabled, busy) | `components/ui/elo-system/button.tsx` |
| Actions | OutlineAction | `components/arena/strip-primitives.tsx` |
| Status | MetaTag | `components/ui/elo-system/meta-tag.tsx` |
| Status | LivePill (with LiveDot) | `components/ui/elo-system/live-pill.tsx` |
| Status | CountPill (with tab badges) | `components/ui/count-pill.tsx`, `elo-tab-bar.tsx` |
| Status | StatusChip (the header status chip) | `components/layout/header-status-chip.tsx`, `lib/arena/header-chip-model.ts` |
| Status | FilmStatus (upload strip and Film status plate) | `components/video-status/upload-strip.tsx`, `film-status-plate.tsx` |
| Data | EloTile | `components/ui/elo-system/elo-tile.tsx` |
| Data | RollingNumber (settled frame) | `components/ui/elo-system/rolling-number.tsx` |
| Data | DeltaChip | `components/ui/elo-system/delta-chip.tsx` |
| Data | ListRow (match, rank, participant, activity and notification rows) | `components/match-card.tsx`, `components/ui/elo-system/rank-row.tsx`, `participant-row.tsx`, `components/dashboard/activity-feed-item.tsx`, `components/notifications/notification-item.tsx` |
| Navigation | TabBar (Arena icon live ember and countable embers) | `components/layout/elo-tab-bar.tsx`, `arena-tab-icon.tsx` |
| Navigation | AppHeader (pushed screens and the tab-root BrandHeader) | `components/layout/app-header.tsx`, `brand-header.tsx` |
| Navigation | Chip (shipped, WP2; selected: `plate-bright`, `hairline-strong`, `ink`) | `components/ui/elo-system/chip.tsx` |
| Navigation | SectionHeader | MetaTag section titles, the Arena and Mat Board section labels, the Film tab month header |
| Surfaces | Plate | `components/ui/elo-system/plate.tsx` |
| Surfaces | Sheet (shipped, WP1: 8px top corners) | `components/ui/sheet.tsx` (`useSheetChrome()`) and the direct sheets |
| Surfaces | YourNumbersSheet | `components/layout/your-numbers-sheet.tsx`, `lib/rating/your-numbers.ts` |
| Feedback | Toast | `components/ui/toast.tsx` |
| Feedback | Skeleton | `components/ui/skeleton/skeleton.tsx` |
| Feedback | EmptyState (with the error state) | `components/film-room/film-room-states.tsx`, `components/arena/arena-plates.tsx`, `components/error-boundary.tsx` |
| Feedback | Banner (offline, milestone, timekeeper, Home action cards) | `components/offline-banner.tsx`, `components/milestones/milestone-banner.tsx`, `components/dashboard/timekeeper-banners.tsx`, `practice-offer-card.tsx` |
| Forms | FormField (with Switch) | `components/profile-setup/elo-form-field.tsx`, `components/auth/auth-form-field.tsx`, `components/ui/switch.tsx` |
| Forms | SearchSelect (with the gym row) | `components/ui/search-select.tsx`, `components/profile-setup/gym-picker.tsx` |
| Media | ReelTile (with the reel carousel) | `components/reels/reel-tile.tsx`, `reel-carousel.tsx` |
| Media | StoriesViewer (the viewer's chrome) | `components/highlight-viewer/stories/` |
| Media | MatchFeedCard | `components/matches/match-feed-card.tsx`, `match-feed-media.tsx`, `match-feed-meta.tsx` |
| Identity | Avatar | `components/ui/elo-system/avatar-32.tsx` |
| Arena | OnAirStrip | `components/arena/on-air-strip.tsx` |
| Arena | ChallengeStrip (incoming, afterglow edge cooled) | `components/arena/mat-board.tsx`, `afterglow-edge.tsx` |
| Match flow | Countdown | `components/match-flow/countdown/countdown.tsx` |
| Match flow | RatingMoment (verdict rating card and the tap) | `components/match-flow/verdict/rating-moment.tsx` |
| Actions | PinnedCtaBar (signup, mobile only) | `components/ui/elo-system/pinned-cta-bar.tsx` |
| Navigation | StepBar (signup, mobile only) | `components/ui/elo-system/step-bar.tsx` |
| Surfaces | PushPrimingCard (signup, mobile only) | `components/onboarding/push-priming-card.tsx` |
| Forms | InsetFormGroup (signup, mobile only) | `components/ui/elo-system/inset-form-group.tsx` |
| Forms | SegmentedControl (signup, mobile only) | `components/ui/elo-system/segmented-control.tsx` |
| Forms | GroupErrorLine (signup, mobile only) | `components/ui/elo-system/group-error-line.tsx` |
| Forms | ConsentBlock (signup, mobile only) | `components/onboarding/consent-block.tsx` |
| Forms | ThemeSwitch (Welcome, mobile only) | `components/ui/elo-system/theme-switch.tsx` |
| Identity | PhotoAvatar (signup, mobile only) | `components/onboarding/photo-avatar.tsx` |

### Web parity

`components/ui/elo-system/` exists on both platforms and must stay in parity (jits_web `CLAUDE.md:117`). Web has avatar-32, chip, data-row, delta-number, elo-tile, live-dot, live-pill, meta-tag, outcome-tag, participant-row, plate, rank-row, wordmark. Mobile only: `RollingNumber`, `DeltaChip`, `ErMark`, the splash set, every fight and Arena strip primitive. Gaps: web `EloTile` lacks `tone`, `playKey`, `meta` and the roll; web `LivePill` / `LiveDot` lack `pace`, `onDark` and the shared tempo clock.

## Conformance

How far the shipped mobile app is from this system, and what is left. **Status: the audit of 2026-10-02 (63 findings) has been closed by work packages WP1 to WP7, shipped in OTA `c54b2861` ("Design system conformance") and later releases. Four follow-up beads remain open: jits-3eeg.9, .10, .11 and .12 (see Work packages).**

Source: a read-only audit of `apps/mobile` at jits_web 69e2e7f (481 non-test files) against the brand, motion, typography and accessibility rules. **63 distinct findings: 8 high, 25 medium, 30 low.** Every finding is tracked in beads under the kit epic jits-3eeg (`jits-3eeg.*`). Each work package changed pixels on the "Current app" boards of the ELO RATED Native Screens canvas, so each was followed by a `/canvas-sync` pass after release.

### What conforms, and what keeps it that way

- The haptics vocabulary is clean: the only direct `expo-haptics` calls are the sanctioned ones (the offline-queue Light impact and the launch splash lock beats).
- No `LayoutAnimation`; every Reanimated animation maps to a registry row and reads `useReduceMotion`; ambient loops pause in the background.
- No drop shadows or elevation in product UI (the toast zeroes them; the splash halo is the one sanctioned exception).
- `setInterval` is used for data polling and countdown text only, never for animation.

Guard tests hold the closed work in place; each fails the suite when a rule is broken again:

| Guard | What it stops |
|---|---|
| `__tests__/components/legacy-shadcn-guard.test.ts` | Any legacy shadcn color class (`text-primary`, `bg-card`, `border-border` and friends) coming back |
| `__tests__/components/ui/color-semantics-guard.test.ts` | A new red or green line that is not on the reviewed allowlist |
| `__tests__/components/ui/one-button-guard.test.ts` | A 0.6 dim outside the three reviewed ones (the one disabled style is `opacity-disabled`) |
| `__tests__/components/ui/modal-chrome-guard.test.ts` | A gorhom sheet without the shared chrome (`useSheetChrome()`), an RN `Modal` with a literal animation instead of `useModalAnimation()`, or a backdrop with its own black |
| `__tests__/components/ui/typography-guard.test.ts` | Any size, tracking or untabular mono count rising above the baseline |
| `__tests__/lib/motion/motion-rule-guard.test.ts` | The WP6 Motion Rule fixes coming back (JS-thread width animation, `setState` animation loops, an ungated loop) |
| `__tests__/lib/tokens-mirror-drift.test.ts` | This kit's `tokens.json` or the web `tokens.css` disagreeing with `lib/tokens.ts` |

### Findings by category (the baseline)

The counts as the audit found them on 2026-10-02, kept as the baseline the work packages closed.

| Category | High | Medium | Low |
|---|---|---|---|
| Hardcoded colors and literals | 0 | 1 | 9 |
| Color semantics (red, green, amber, heat) | 2 | 6 | 3 |
| Typography | 2 | 5 | 5 |
| Radius, shadow, spacing | 1 | 1 | 3 |
| Motion Rule | 0 | 5 | 4 |
| Press feedback and disabled states | 2 | 3 | 1 |
| Accessibility | 1 | 1 | 3 |
| Legacy shadcn, dead code, stale docs | 0 | 3 | 2 |
| **Total** | **8** | **25** | **30** |

The fifteen top fixes the audit named (the 15px gorhom sheet radius, Signal Red on data, Gain Green as generic success, the CTA family without press scale, system-font dialog and sheet titles, the legacy `Button`, the error boundary's unlabeled buttons, JS-thread width animation in the live match, the red offline banner, missing `tabular-nums`, unregistered modal transitions, decorative red, the splash `setState` odometer and endless glow, amber with no token, and inputs with no accessible name) are all closed.

### Work packages

| Bead | Package | Covers | What changed | Status |
|---|---|---|---|---|
| jits-3eeg.1 | The kit itself | | This design system, its tokens and component cards | Closed |
| jits-3eeg.2 | WP1 Sheet and modal chrome | SH-1 to SH-5, MO-5, A1-1 backdrops | One shared sheet background and handle with `radius-sheet` top corners; brand type in sheet and dialog titles; one `on-media-scrim` backdrop; a "Sheet / modal present" registry row and a Reduce-Motion-aware modal animation helper | Closed |
| jits-3eeg.3 | WP2 Color semantics sweep | CO-1, CO-2, CO-6, CO-7, ST-1 to ST-3, ST-6, MF-5, MF-8, PR-1, PR-2, PR-6, RK-1, SC-6, FR-1, FR-2 | Red only on CTAs and negatives, green only on gains, wins and live; neutral spinners; one selected state (`plate-bright` + `hairline-strong` + check); neutral Switch track; a grep guard test | Closed |
| jits-3eeg.4 | WP3 One Button, one press feedback | BT-1 to BT-7, SC-3 | A unified `Button` on `PressableScale` (primary, secondary, ghost, destructive, glass), one disabled style (`opacity-disabled`); auth, practice and viewer buttons migrated; `StatePressable` on 25 rows and toggles without feedback | Closed |
| jits-3eeg.5 | WP4 Retire the legacy shadcn layer | LG-1 to LG-3, SC-1, SC-2, ST-8, TY-5, MF-9 | Deleted unused primitives; restyled Badge, the offline banner, the update banner and modal; removed the legacy token keys, `brandOrange` included (Arena heat reads `heatOrange` since WP7) | Closed |
| jits-3eeg.6 | WP5 Type scale and numeric typography | TY-1 to TY-4, TY-6, PR-3, PR-4, MF-3, MF-6, MF-7, FR-7, ST-4, ST-5, AR-1, AR-6, A1-3 | Named size and tracking steps (the Typography styles), a scale-driven mono label, `tabular-nums` on every number, tracking on every caps label, the 10px floor | Closed |
| jits-3eeg.7 | WP6 Motion Rule hygiene | MF-2, SP-1 to SP-4, MO-4, MO-6, MF-11, FR-3, FR-4 | Hold-to-end and time-up on Reanimated `scaleX`; the splash odometer via `RollingNumber`; the splash glow plays once; `useReduceMotion()` everywhere; literal durations named; shimmer restored in Film Room and the highlight viewer | Closed |
| jits-3eeg.8 | WP7 Tokens, on-media, labels, doc truth | CO-3, CO-4, CO-5, AR-4, SP-5, SC-4, SC-5, FR-6, MF-10, A1-2, A1-4, D-1 to D-7 | An amber `attention` token in `tokens.ts`; the heat sub-palette; one on-media source behind `ON_MEDIA` and `BROADCAST`; labels on 7 inputs and switches; the docs brought in line with this kit | Closed |
| jits-3eeg.9 | On-media text on tag fills (P3) | A1-4 follow-up | Move the text-on-tag sites (`hud-tag`, `match-hero`, `verdict-hero`, `player-controls`, `angle-switcher`, `countdown`; the old `poster-card` has been deleted) onto `on-media-badge`, then redraw the live HUD, Film Room and countdown boards | Open |
| jits-3eeg.10 | Fold the match-flow Mono into the kit Mono (P4) | | The match flow's `fight-ui` `Mono` becomes the kit `Mono` (`components/ui/elo-system/mono.tsx`), so the typography guard's Mono-held-at-zero covers the match flow | Open |
| jits-3eeg.11 | Header status chip tracking (P4) | | Caps tracking on the header status chip's copy, once its width estimate (`estimateChipWidth`, `lib/arena/header-chip-model.ts`) models tracked mono advances | Open |
| jits-3eeg.12 | On-device checks for OTA `c54b2861` (P1) | | The conformance OTA checked on real phones (splash in light theme, hold-to-end and time-up drain, offline banner, sheets and modals under Reduce Motion, every Button variant, Dynamic Type on dense screens) | Open |

Order, as it ran: WP3 landed before WP4, because WP4 deleted what WP3 replaced. The decisions in the README (amber scope, the selected state, circular elements) were settled before WP2 and WP5 finalized; Bebas numerals and avatar shape are still open there.

### Known code drift (do not copy)

The shipped code still has a few spots that break this system. They are recorded here so nobody draws from them; draw the kit's version instead.

- **Round play buttons and check badges** still ship in a few places (listed in [Decisions](#decisions), item 15). The kit draws them square at `radius-plate` or `radius-tag`.

#### Fixed on development, ships with the next OTA (fix/design-conformance-drift)

These were drift in the shipped app. The fixes are on development and reach users with the next OTA; until then the installed app still shows the old look.

- **The SearchSelect sheet's close control** (`components/ui/search-select.tsx`): the visible "Done" label is `ink-2` text instead of red text (`text-cta`). Its accessibility label changed from "Close" to "Done" so it matches the visible label (WCAG 2.5.3).
- **The Film tab's empty and error panel action** (`components/film-room/film-room-states.tsx`, Try again, Show all, Search older matches): `ink` text instead of a red mono text link.
- **The Film tab's filter chips** (`components/film-room/filter-chips.tsx`): the selected chip takes the kit Chip's selected treatment (`plate-bright` fill, `hairline-strong` edge, `ink` label; unselected `plate`, `hairline-strong`, `ink-2`) instead of the inverted `ink` fill with `void` text ([Decisions](#decisions), item 14). The row keeps its own 36pt mono chip.
- **Draw deltas in rows and on match detail** (`match-card.tsx`, `matches/match-feed-meta.tsx`, `ui/elo-system/delta-number.tsx` through `profile/history-row-action.tsx` and `admin/no-match-video-row.tsx`, `match-detail/match-verdict.tsx`): a draw's negative delta is amber (`attention`) instead of loss red ([Decisions](#decisions), item 18, extended 2026-12-15).

### Finding IDs

Finding IDs (SH, BT, HO, AR, RK, PR, MF, FR, ST, SC, SP, LG, CO, TY, MO, RA, A1, D) are stable and quoted in the beads and in this kit's other sections. The full per-file list lives with the kit's recon (R3).

## Legacy (retired, WP4)

The pre-redesign shadcn layer was retired from the mobile app by bead jits-3eeg.5 (WP4, closed), after WP3 landed the unified Button. It was never part of this system: its colors were not kit tokens and were not contrast-gated. `__tests__/components/legacy-shadcn-guard.test.ts` fails if a deleted primitive, a legacy color class or the legacy CSS-variable plumbing comes back.

### Legacy colors

Removed. The legacy keys are gone from `apps/mobile/lib/tokens.ts`, the legacy `cssVarColors` and `lightVars` entries from `tailwind.config.js`, and the legacy variables from `lib/theme/theme-provider.tsx` `buildVars`, so a legacy class (`bg-background`, `text-foreground`, `text-muted-foreground`, `bg-primary`, `bg-destructive`, `border-input` and friends) no longer resolves to a color. The last three keys (`background`, `primary`, `muted`), which only `components/ui/switch.tsx` read, left `ColorTokens` once WP2 moved the Switch onto ELO tokens; `__tests__/components/legacy-shadcn-guard.test.ts` fails if one comes back. What each retired key became, for reading old code and the web shadcn layer:

- `background` to `void`; `secondary` to `panel`; `card` and `popover` to `plate`; `muted` to `plate-bright`.
- `foreground`, `cardForeground`, `popoverForeground` and `secondaryForeground` to `ink`; `mutedForeground` to `ink-2` or `ink-3`.
- `primary`, `accent`, `destructive`, `ring` and `deepRed` to `signal-red` for fills and `negative` for text; `primaryForeground`, `accentForeground` and `destructiveForeground` to `on-signal` (white on red was 3.54:1).
- `success` to `gain-green`, only for gains, wins and live (`successForeground` has no replacement).
- `border` to `hairline`; `input` to `hairline-strong`.
- `gold` to `attention`; `brandOrange` to `heat-orange` (`heatOrange` / `bg-heat-orange`, the same value, added by WP7).

**Naming trap.** On mobile `text-primary` was the LEGACY brand red (`--primary`), while web's `--text-primary` is the ink. ELO ink on mobile is `text-ink`. Never write `text-primary`. The same collision exists in web Tailwind, where the shadcn layer still lives.

### Legacy components

Deleted by WP4: the `Card` family (use `Plate`), `Input` (it had no callers; text inputs use the ELO form fields), `Label`, `Separator` (a 1px `hairline` view), the round `Avatar` (it contradicted the square `Avatar32`), `Select` (use `SearchSelect`), `Tabs` (use `Chip` rows), `OnlineIndicator`, and the legacy `Button` (every caller is on the unified `Button`, `components/ui/elo-system/button.tsx`, WP3, the update banner last). Kept or restyled:

| Component | Path | Fate |
|---|---|---|
| `Badge` | `components/ui/badge.tsx` | Kept, restyled (WP4): the `MetaTag` look (`radius-tag`, 1px border, 10px mono caps) with tones `default` (`hairline-strong`, `ink`), `secondary` (`plate` fill, `ink-2`), `destructive` (`negative`), `success` (`gain-green`, kept for win badges) and `outline` (exactly `MetaTag`). One caller (admin members) |
| `Dialog` | `components/ui/dialog.tsx` | Kept: brand titles since WP1 (Compare Stats) |
| `Sheet` | `components/ui/sheet.tsx` | Kept: the one sheet shell, and home of `useSheetChrome()` / `SheetBackdrop` (WP1) |
| `Switch` | `components/ui/switch.tsx` | Kept: the one app switch (also the face-off "Record from my phone" toggle since WP4, R3 MF-9); since WP2 on ELO tokens with a neutral track (`switchColors()`: `ink` on, `ink-3` off, `void` thumb), no legacy tokens |
| `OfflineBanner` | `components/offline-banner.tsx` | Restyled (WP4): `panel` bar, `hairline-strong` bottom edge, mono caps `ink` copy, Reanimated slide on `duration.fast`, still under Reduce Motion |
| Update banner and modal | `components/updates/*` | Restyled (WP4): the banner is a `panel` card with a `hairline-strong` border, `ink` text and a `secondary` RESTART `Button`; the critical modal sits on `void` with `ink` / `ink-2` text and the primary `Button` |

The system-font weight classes (`font-semibold`, `font-medium`, `text-xs` without a brand family) lived in these atoms; React Native cannot synthesize weights from the custom fonts, so they rendered in the system font (R3 TY-5). They left with the deleted files and the restyles.

`components/ui/` also holds two newer primitives that are not legacy: `FormSheet` (`form-sheet.tsx`, the gorhom sheet around a short form such as the highlight feedback, report and block sheets) and `NativeSelect` (`native-select.tsx`, a thin wrapper of `SearchSelect` for the profile-setup gym field). See Components.

### Retired brand assets

- The old "E with ascending bars and a gold peak" mark, `apps/web/public/logo.svg` (red `#bf1212` rounded-square ground), is retired. The E·R lettermark replaced it on 2026-06-08.
- The `#bf1212` splash background is retired; the splash is `void` (`#0D0F14`, `app.json:43,98`).
- The app-icon explorations in `design/icon-options/batch1..batch10` are history, not assets.
- The old screen files (`apps/web/public/design/native-screen-inventory.html`, `wireframe.html`) are stale and are not a source.

## Platform notes

Facts carried over from the previous DESIGN.md that are still true and are not part of the kit, checked against the code at the time of this change.

### Product identity

- **App name:** ELO RATED. **Bundle ID / package:** `com.elorated.mobile` (iOS and Android, `apps/mobile/app.json`). **URL scheme:** `elorated://`. **Universal links:** `elorated.com`.
- **Stacks:** `apps/web` is Next.js 16 with Tailwind; `apps/mobile` is Expo SDK 54 with NativeWind v4 and hand-written native primitives.
- **Dark mode is the default** for gym environments; light mode is supported on both platforms through the same semantic tokens.

### Theming mechanics

- **Web:** CSS variables in [apps/web/app/design-system/tokens.css](apps/web/app/design-system/tokens.css), dark on `:root, [data-theme="dark"]`, light overrides on `[data-theme="light"]`; the web layout emits both the class and `data-theme`. Web Tailwind defines no ELO color classes: web components read `var(--bg-*)`, `var(--text-*)` and friends inline. The shadcn HSL slots in `apps/web/app/globals.css` are the legacy layer.
- **Mobile:** two token maps (`lightTokens`, `darkTokens`) in [apps/mobile/lib/tokens.ts](apps/mobile/lib/tokens.ts) share one `ColorTokens` type. [apps/mobile/tailwind.config.js](apps/mobile/tailwind.config.js) maps every semantic class to `var(--token)`, seeds light values on `:root` with an `addBase` plugin, and sets `darkMode: "class"` (needed so NativeWind's `setColorScheme()` works for the in-app Light / Dark / System toggle). `ThemeProvider` (`apps/mobile/lib/theme/theme-provider.tsx`) applies the active map with `vars()` on a root View; the app forces dark before first paint and restores a stored preference. No `dark:` variants are used on components.
- **Non-className APIs** (RN `Switch`, gorhom `BottomSheet`, `ActivityIndicator`) read the runtime map through `useThemedTokens()`; the match flow reads `usePalette()`.

### Layout shell

- **Web** ([apps/web/components/layout/](apps/web/components/layout/)): `AppHeader` is a sticky bar, `--shell-header-h` 56px plus the safe-area inset, on `--bg-secondary` with a `--border-hairline` bottom rule. `BottomNavBar` shows the four tabs from `nav-config.ts` (Home, Arena, Rankings, Profile) with lucide icons and a 2px `--accent-cta` top border on the active tab; desktop uses `sidebar-rail.tsx` (`--shell-rail-w` 232px). `PageContainer` is a `max-w-md` (28rem) column with `px-4` and bottom padding clearing the nav and the safe area. `apps/web/app/(app)/layout.tsx` mounts the global notifications provider and the online-presence, deployment-check, push-registration and Arena bootstraps.
- **Mobile:** the root `apps/mobile/app/_layout.tsx` mounts the error boundary, theme, auth and offline banner; the tab bar lives in `apps/mobile/app/(app)/(tabs)/_layout.tsx`; `athlete/[id]`, `match/[matchId]` and `settings` push on top of the tabs.
- **Wake lock:** the live match step keeps the screen awake via `expo-keep-awake`.

### Web interaction patterns

- Press feedback: tappable elements scale to 98% and drop to 90% opacity on active (`globals.css:143`).
- `.stagger-children` staggers list entries 60ms apart on first mount (`globals.css:147-160`); `animate-page-in` is a 300ms, 6px rise. The Motion Rule's tiers and rules apply to web as well.

### Shadcn primitives

- Web `apps/web/components/ui/` is shadcn/ui, managed by `npx shadcn@latest add <component>` and not edited by hand; the custom `success` variant on `badge` is the one exception and must survive regeneration.
- Mobile `apps/mobile/components/ui/` holds hand-written equivalents that are retiring (see [Legacy](#legacy-retired-wp4)).

### Domain components

| Component | Web | Mobile |
|---|---|---|
| `MatchCard` (opponent, outcome tag, ELO delta) | `apps/web/components/domain/match-card.tsx` | `apps/mobile/components/match-card.tsx` |
| `ProfileHeader` | `apps/web/components/domain/profile-header.tsx` | `apps/mobile/components/profile/profile-header.tsx` |
| `ProfileQuickStats` | | `apps/mobile/components/profile/profile-quick-stats.tsx` |
| `CompetitorHeader` (athlete page header, 72px mono ELO) | | `apps/mobile/components/athlete/competitor-header.tsx` |
| `HeadToHeadCard` | | `apps/mobile/components/athlete/head-to-head-card.tsx` |
| `StatOverview` (2x2 headline stats) | `apps/web/components/domain/stat-overview.tsx` | |
| `CompareStatsModal` (side by side; weight in lbs) | `apps/web/components/domain/compare-stats-modal.tsx` | `apps/mobile/components/compare-stats-modal.tsx` |
| `RecentActivitySection` (chip filters) | `apps/web/components/domain/recent-activity-section.tsx` | `apps/mobile/components/dashboard/recent-activity-section.tsx` |
| `NotificationBell` + panel | `apps/web/components/domain/notification-bell.tsx` | `apps/mobile/components/notifications/` |
| `ShareProfileSheet` | `apps/web/components/domain/share-profile-sheet.tsx` | `apps/mobile/components/share-profile-sheet.tsx` |
| `SessionCard`, `GymCard`, `LobbyActiveIndicator`, `ChallengeSheet`, `ChallengeResponseSheet` | `apps/web/components/domain/` (web only; sessions and gyms are web-only now) | |
| `ErrorBoundary` (retry and sign out, forwards to Sentry) | | `apps/mobile/components/error-boundary.tsx` |
| Match flow: the wizard, steps (`wait`, `weight`, `ready`, `live`, `end`, `result`, `confirm`, `summary`), `CameraOverlay`, `UploadProgressBanner`, `QueueStatusBanner` | | `apps/mobile/components/match-flow/` |

### In-app design hub (web)

The web app serves `/design` ([apps/web/app/design/](apps/web/app/design/)): `style-guide`, `ui-kit`, `elo-system`, `app-icon-concepts`, `board`, `web-layouts`, `screens`, `screens/native` and `wireframe`. These pages show web concepts and history. For the mobile app, this document and the Native Screens canvas are the design source; the static `apps/web/public/design/native-screen-inventory.html` and `wireframe.html` (served by `/design/screens/native` and `/design/wireframe`) are stale and must not be used as a source. `apps/web/public/design/tokens.css` is a copy of the canonical web tokens file and differs only in its dark selector.

### Where to find things

| Need | Location |
|---|---|
| Token source of truth | [apps/mobile/lib/tokens.ts](apps/mobile/lib/tokens.ts) |
| Kit tokens (this system) | [design/system/project/tokens.json](design/system/project/tokens.json) |
| Web token mirror | [apps/web/app/design-system/tokens.css](apps/web/app/design-system/tokens.css) |
| Mobile class wiring | [apps/mobile/tailwind.config.js](apps/mobile/tailwind.config.js) |
| Match-flow and on-media palettes | `apps/mobile/lib/theme/palette.ts`, `apps/mobile/components/match-flow/live/broadcast-tokens.ts` |
| Motion tokens and haptics | `apps/mobile/lib/motion/` |
| ELO primitives | `apps/mobile/components/ui/elo-system/`, `apps/web/components/ui/elo-system/` |
| Arena components | `apps/mobile/components/arena/` |
| Shells | `apps/mobile/components/layout/`, `apps/web/components/layout/` |
| Font loading | `apps/mobile/app/_layout.tsx` (expo-font), `apps/web/app/layout.tsx` (next/font) |
| Logo sources | `design/icon-options/er-lettermark/` (E·R lettermark SVGs), rendered PNGs in `apps/mobile/assets/` |
| Screens | the "ELO RATED Native Screens" canvas, with `design/native-screens/` for drift tracking |
