# ChallengeStrip

ChallengeStrip is the Mat Board's one-line challenge row: a panel-tier strip with a 3px left rail (Signal Red when someone wants you, ink-3 otherwise), a mono caps line with the live countdown, an OutlineAction, and on incoming challenges a 2px afterglow edge that cools once.

## Props, variants, states

Built from `StripShell` (`rail`: `red` or `neutral`, `edge`, `testID`) and `StripLine`, in these strips:

| Strip | Rail | Line | Action |
|---|---|---|---|
| `IncomingStrip` | red | "ALEX WANTS TO ROLL · 8:41", plus " · +2" for more fresh challenges | OPEN ("Open challenge") |
| `WaitingStrip` | neutral | "WAITING · ALEX · 8:12" (read "Waiting for Alex"; inline strings in `mat-board.tsx`, the same copy as `waitingForText`) | CANCEL ("Cancel challenge", inline; same as `CANCEL_CHALLENGE` used by WaitingPlate and the sent screen), disabled while cancelling |
| `OfferStrip`, `AwayStrip`, `ConfirmStrip`, invite `BookedStrip` | per state | | |

Shell: at least 48px tall, 10.5px gap, padding 5.25px top and bottom, 10.5px left, 7px right, 1px `hairline` border, 2px corners. Line: JetBrains Mono 700 11px caps `ink`, tabular, one line; the head truncates first. Text scales up to `MAX_SCALE` 1.3. The countdown ticks once a second while the tab is focused (`M:SS`).

**WaitingStrip optional slots** (independent of each other):

- `closeBand`: when the challenge went to someone online and close rather than on the same mat, a second line inside the strip, under the mono line: `Possibly on a different mat · < 3 km` (the label is the distance band). Inter 12/16 (`font-body text-small`) `ink-2`, 1.75px above, at most two lines; VoiceOver reads "Possibly on a different mat, {distance} away." It never blocks anything.
- `helper`: content under the strip. A string draws as Inter 13/17 (`font-body text-body`) `ink-2`, 3.5px left inset, 5.25px below the strip; a node sits in a 10.5px-top wrapper (timekeeper mode uses it for the pre-pick list).

States: incoming hot (first frame of a new challenge), incoming cooling, incoming cooled (settled), waiting, waiting with the different-mat line, waiting with cancel disabled.

**Sibling plates on the Mat Board** (`arena-plates.tsx`; not strips, drawn as a `Plate` with a 3px `ink-3` left rail, `DEGRADED_RAIL`, never Signal Red):

- `InfoPlate`: a gentle notice with nothing to answer, for example the incoming challenge's "Maybe a different mat". Title JetBrains Mono 700 10px caps, tracking 2.52px, `ink-2`; body Inter 13/17 `ink-2`, 3.5px below; read by VoiceOver as one element.
- `RosterErrorPlate`: the roster read failed (distinct from an empty roster). Title `Couldn't load` (same mono style), body "We couldn't reach the lobby, so this list is not showing who is actually here." in Inter 13/17 `ink`, then an outline `Retry` button.

**ClosestMatchCard** (the Mat Board's single red CTA card, `mat-board.tsx`) shows the viewer's rating only, as `You 1512` beside the "Closest match" label. It shows no rating stakes (no win or loss amounts) in either mode (timekeeper spec 2.3).

## Tokens used

`panel`, `hairline`, `signal-red` (rail; afterglow red), `ink-3` (neutral rail, degraded plate rail), `ink` (line), `ink-2` (different-mat line, helper), `hairline-strong` (action), `plate-bright` (cooled edge), `heat-orange` (afterglow core), `radius-tag`, `stroke-rail` 3px, `stroke-edge` 2px; type `mono` 700, `heading` 700.

## Motion

Registry row **Challenge afterglow** (Moment): the 2px bottom edge starts hot (`heat-orange` over `signal-red`) and cools to the `plate-bright` line over 2000ms (`AFTERGLOW_MS`), linear; the orange core fades in the first half, the red lingers (ease-out). Timed from the earlier of the challenge's `created_at` and the first draw in this app run, so a re-render, remount or old challenge shows it cooled; silent (the prompt sheet already fires `challengeArrived`). Reduce Motion: cooled at once. The OutlineAction has **Press scale**. The first preview row is the settled (cooled) frame; the hot frame is shown for reference.

## Source

`apps/mobile/components/arena/strip-primitives.tsx` (`StripShell`, `OutlineAction`, `MAX_SCALE`), `apps/mobile/components/arena/mat-board.tsx` (`StripLine`, `IncomingStrip`, `WaitingStrip`, `OfferStrip`, `ClosestMatchCard`), `apps/mobile/components/arena/arena-plates.tsx` (`InfoPlate`, `RosterErrorPlate`, `DEGRADED_RAIL`, `CANCEL_CHALLENGE`, `waitingForText`), `apps/mobile/components/arena/afterglow-edge.tsx`.

## Web twin and parity

None.

## Do and don't

- Do use the red rail only for "someone wants you"; it is a rail, never a CTA.
- Do keep the line to one row; let the name truncate before the countdown.
- Don't replay the afterglow on remount; it is once per challenge id.
- Don't use heat colors outside the Arena.
- Don't put rating stakes (win or loss amounts) on the Closest match card or a strip.
- Don't draw a degraded or info plate with a red rail; the rail is `ink-3`.
