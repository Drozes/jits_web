# FilmStatus

FilmStatus covers the two shipped surfaces that tell an athlete where their match film is: the **UploadStrip**, an app-wide one-line bar for clips leaving this phone, and the **FilmStatusPlate**, the `FILM STATUS` plate on match detail (also on the verdict and the timekeeper's film page) with a phase tag, a phase line and one row per camera angle.

## When to use

- UploadStrip: never placed by a screen. It mounts once, above the tab bar on the tabs and at the bottom of a pushed screen, whenever a clip from this phone is uploading, paused, waiting on consent or failed, and flashes `Match video uploaded` when one lands. Tapping it opens that match.
- FilmStatusPlate: match detail and the result verdict (title `Film` there), and the timekeeper's film page. One plate per match.
- Not for the feed: a MatchFeedCard shows the short film badge instead. Not for the compact line under the End, Result and Confirm steps (`Your angle: uploading`), which is its own text row.

## Anatomy

### UploadStrip

| Part | Spec |
|---|---|
| Shell | Full width, `panel` fill, 1px `hairline-strong` top border; the bottom safe area is added on pushed screens. |
| Row | 14 side padding, 10 gap: the pressable (flex 1, min 44 tall, 6 vertical padding, 8 gap), then Try again when offered. |
| Lead icon | 14. Upload, Pause, AlertTriangle, Minus or Check. `ink-2` while uploading or uploaded, else the tone color. |
| Label | Mono 700 10/13 (`micro`), tracking 1.68 (`caps-l`), uppercase, one line. `ink` while uploading or uploaded, else the tone color. |
| Helper | Inter 11/14 (`caption`), `ink-2`, at most two lines, 2 under the label. |
| Percent | `43%`: mono 700 12/16 (`small`), `ink`, tabular. Uploading only. |
| Details | `DETAILS`: mono 700 10/13, tracking 1.68, `ink`. A final failure only. |
| Chevron | ChevronRight 14, `ink-2`, when uploading or with Details. |
| Try again | Secondary Button, 44 tall (`plate` fill, 1px `hairline-strong`, DM Sans 700 14/18 uppercase, tracking 1.12, `ink`, 16 side padding, `radius-button`). |
| Track | Uploading: 2 tall under the row, `hairline-strong` track, `ink-2` fill. |

### FilmStatusPlate

| Part | Spec |
|---|---|
| Plate | `plate` fill, 1px `hairline`, `radius-plate` 4; padding 14 top, 14 sides, 2 bottom (12 with no rows); 8 gap. |
| Header | A row, space between, 10 gap. Title `FILM STATUS` (mono 700 10/13, tracking 2.52 `caps-xl`, `ink`, a header for screen readers). Phase tag: 20 tall, 7 side padding, `radius-tag`, 1px border, mono 700 10/13, tracking 1.68, uppercase, in the tone color; border `attention-rule` when waiting, the tone color when negative, else `hairline-strong`. |
| Phase line | Inter 500 14/18 (`callout`), `ink`; the helper under it, 4 apart, Inter 12/16 (`small`), `ink-2`. Read as one element. |
| Rows | 1px `hairline` rule above the first, 4 margin; rows divided by `hairline`. Each row: 12 vertical padding, 10 gap, aligned to the top. |
| Row glyph | 16 wide, 1 top padding, a 16 icon in the tone color: Upload (progress), Clock (waiting), Pause (paused), Check (done), AlertTriangle (negative), Minus (info). |
| Row label | DM Sans 700 13/17 (`body`), tracking 0.56 (`loose`), `ink`, uppercase, one line: `YOUR ANGLE`, `D. OKAFOR'S ANGLE`. Chips beside it, 7 apart: 18 tall, 5 side padding, `radius-tag`, 1px `hairline-strong`, mono 700 10/13, tracking 1.68, `ink-2`: `BEST ANGLE`, `TIMEKEEPER`. |
| Row tag | Mono 700 10/13, tracking 1.68, uppercase, the tone color: `READY TO WATCH`, `UPLOADING`, `WAITING FOR THEIR PHONE`, `DIDN'T UPLOAD`. |
| Row helper | Inter 12/16, `ink-2`. |
| Uploading row | The 2 tall track 3 under the helper (`ink-2` fill) and `43%` (mono 700 13/17, `ink-2`) centered on the right. |
| Watch row | A playable angle is one button (min 44 tall): duration (mono 500 12/16, `ink-2`) and ChevronRight 16 `ink-2`, 8 apart, on the right. |
| Watch row on match detail | Each playable row also carries Save: Watch (flex 1) then the Save control, 4 apart, centered, the row's rule under both. Save is 64 wide and 44 tall, a Download 20 icon in `ink-2` (a secondary control, never red), labelled `Save video to Photos`. While saving it shows a small spinner and `43%` (mono 11/14 `caption`, `ink-2`, tabular) at the same width and takes no second press. Only for an athlete of the match; the verdict and the timekeeper's film page pass no row action, so their playable rows are Watch alone. |
| Row action | Non-playable rows only, at most one, beside the row: secondary `Try again` (44), or a ghost Button (no fill, DM Sans 700 13/17 uppercase, `ink`, 8 side padding): `Discard recording`, `I didn't film this`, `Stop reminders`. |

Tone colors: progress `ink-2`, waiting and paused `attention`, done `ink-2`, negative `signal-red-text`, info `ink-3`.

## Props, variants, states

| UploadStrip state | Lead, label, helper | Right side |
|---|---|---|
| Uploading | Upload, `UPLOADING MATCH VIDEO` (`Uploading 2 match videos`) | `43%`, chevron, track |
| Paused | Pause, `UPLOAD PAUSED` in `attention` | Try again |
| Needs your OK | Pause, `NEEDS YOUR OK` in `attention`, `Allow AI processing to upload this clip.` | Try again |
| Didn't upload | AlertTriangle, `DIDN'T UPLOAD` in `signal-red-text`, `The upload didn't finish.` | Try again |
| Final failure | Minus, `DIDN'T UPLOAD` in `ink-3`, `The clip isn't on this phone anymore.` | `DETAILS`, chevron |
| Uploaded | Check, `MATCH VIDEO UPLOADED` | None |

| Plate phase | Tag (tone) | Line and helper |
|---|---|---|
| Recording | `RECORDING` (progress) | `Recording. Film uploads after the final whistle.` |
| Uploading | `UPLOADING` (progress) | `Your film is on its way.` / `Your highlight starts as soon as it's in.` |
| Analyzing | `ANALYZING` (waiting) | `Your film is in. Analyzing now.` |
| Waiting for an angle | `8:12 LEFT`, `ANY SECOND NOW` or `WAITING` (waiting) | `Waiting up to 10 min for D. Okafor's angle.` / `Your highlight uses it if it arrives. If not, we build it from what's in.` |
| Building | `BUILDING` (waiting) | `Building your highlight from 2 angles.` / `Usually 1 to 3 minutes. We'll let you know.` |
| Ready | `READY` or `FILM READY` (done) | `Film and highlight ready.` |
| No film | `NO VIDEO YET` or `NO FILM` (info) | `No film for this match.` / `No one recorded it. Turn on filming at the face-off next time.` |

## Copy

Literal from code. Strip: `Uploading match video`, `Upload paused`, `Needs your OK`, `Didn't upload`, `Match video uploaded`, `Details`, `Try again`. Plate title: `Film status` (`Film` on the verdict). Row labels: `Your angle`, `{Name}'s angle`; chips `Best angle`, `Timekeeper`. Row tags: `Not uploaded`, `Uploading`, `Paused`, `Needs your OK`, `Didn't upload`, `Processing`, `Analyzing`, `Ready to watch`, `Analysis failed · may still play`, `Not used`, `Waiting for your phone`, `Waiting for their phone`, `Not in your highlight`. Row helpers include `Your film keeps uploading if you leave the app.` (or `Keep ELO RATED open until your film uploads.`), `It uploads when ELO RATED is open on {name}'s phone.`, `The upload didn't finish.`, `The clip isn't on this phone anymore.`, `Allow AI processing to upload this clip.`. Save on match detail: `Save video to Photos`, `Saving video 43%` while saving, toast `Saved to Photos`. Copy is uppercased by the component, not in the strings.

## Tokens used

`panel`, `plate`, `hairline`, `hairline-strong`, `ink`, `ink-2`, `ink-3`, `attention`, `attention-rule`, `signal-red-text`; `radius-tag`, `radius-button`, `radius-plate`; type `mono` 500 and 700, `heading` 700, `body` 400 and 500; `size-hit` (44).

## Motion

No Motion registry row. Both surfaces change on real state only: the percent and the tracks follow upload progress, and the countdown tag counts down once a second while waiting. No shimmer, no pulse.

## Accessibility

- Strip: one button per state with its own label: `Uploading match video, 43 percent. Opens the match.`, `Upload paused. Opens the match.`, `Your match video needs your OK to upload. Opens the match.`, `Your match video didn't upload. Opens the match.`, `Your match video didn't upload. The clip isn't on this phone anymore. Details.`, `Match video uploaded.` Try again reads `Try again: upload match video`.
- Plate: the title is a header; the countdown tag is spoken in words (`8 minutes 12 seconds left`); the phase line and helper are one element.
- A non-playable row is one element; an uploading row has the progressbar role (0 to 100). A playable row is a button labelled `Watch your angle` or `Watch D. Okafor's angle` (plus `, Best angle`), with the tag and helper as its hint. On match detail the Save control beside it is its own button, never inside Watch: `Save video to Photos`, busy while saving and read as `Saving video 43%`.
- Every action is 44 tall; Discard is never red.

## Source

`apps/mobile/components/video-status/upload-strip.tsx`, `upload-strip-slots.tsx`, `film-status-plate.tsx`, `film-status-header.tsx`, `film-status-row.tsx`, `film-row-info.tsx`, `film-status-bits.tsx`; Save `apps/mobile/components/match-detail/film-save-button.tsx` (passed as `rowAction` by `apps/mobile/app/(app)/match-detail/[matchId].tsx`); models and copy `apps/mobile/lib/video/upload-strip.ts`, `film-status.ts`, `video-status-copy.ts`, `upload-copy.ts`, `use-upload-actions.ts`, Save copy `apps/mobile/lib/highlight-share/film-save.ts` (`FILM_SAVE_COPY`); Button `apps/mobile/components/ui/elo-system/button.tsx`.

## Web twin and parity

None. Uploads happen from the phone.

## Do and don't

- Do keep amber for waiting, paused and consent, and `signal-red-text` only for a failure that needs a retry.
- Do keep Try again secondary, Discard ghost and Save an `ink-2` icon: neither surface has a Signal Red fill.
- Do keep one action per non-playable row; a playable row on match detail pairs Watch with Save, as two separate buttons.
- Do let the phase tag carry the countdown; never add a second timer.
- Don't use Gain Green for ready or uploaded; those are `ink-2` checks.
- Don't place the strip on a screen yourself; it is mounted once by the layouts.
