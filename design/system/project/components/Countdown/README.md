# Countdown

Countdown is the face-off 3-2-1 before the match clock: a full-screen Bebas Neue numeral over the camera preview and a 55% black scrim, a Signal Red bar draining to GO, the recording chip, the synced-clock caption and the face-off chip, all in the fixed on-media colors.

## Props, variants, states

| Prop | Values | Notes |
|---|---|---|
| `goAt` | epoch ms or null | GO on the countdown's clock (`now`); both phones time from the server's `started_at` (`COUNTDOWN_MS` 3000). Null while the countdown's length is not known yet: the hold frame, with the header and the caption but no numeral, no bar and no haptic. |
| `totalMs` | ms | The whole countdown: the bar's length and the numeral's cap. Default `COUNTDOWN_MS`; the long countdown passes the server's 10s. |
| `header` | string | The matchup over the numeral, `{A} VS {B}` (`TKS-174`, short names in caps), mono 700 10px tracking 2.52px `on-media-text`, centred at the top inset plus 56pt. Portrait long countdown only; absent, none. |
| `line` | string | `SET YOUR PHONE DOWN FACING THE MAT` (`TKS-176`), mono 700 10px tracking 2.52px `on-media-text`, between the bar and the caption. Portrait long countdown only; absent, none. |
| `caption` | string | Default `COUNTDOWN_CAPTION` `SYNCED TO SERVER CLOCK · BOTH PHONES`; timekeeper mode passes `SYNCED TO SERVER CLOCK · ALL PHONES` (`TK-L0`). |
| `chip` | node | Drawn in the face-off chip's place. Timekeeper mode passes a names-only VS plate (no rating, no weight); absent, the shipped face-off chip. |
| `now` | () => epoch ms | The clock `goAt` is on: the server clock estimate in timekeeper mode; absent, the device clock. |
| `recording` | boolean | Chip "REC ARMS AT GO" (`on-media-cta` border, `on-media-red` ring and text) or "NOT RECORDING" (`on-media-strong` border, `on-media-text3` ring, `on-media-text2` text). |
| `me`, `opponent` | athletes | Face-off chip names (`shortName`: "M. Park"; one word stays as is) and "ELO · WEIGHT LBS". |
| `myWeight`, `opponentWeight` | lbs or null | Rated weights from the challenge. |

Numeral: Bebas Neue at `clamp(96, 0.55 x window height, 240)`, `on-media-white`. Bar: 3px, `on-media-track` under an `on-media-cta` fill, 48pt from each side, 132pt above the bottom inset. Caption: mono 500 10px tracking 2.52px `on-media-text2`. Face-off chip: 56pt, `on-media-chip` fill, `on-media-chip-border`, 3px corners, a 4px `on-media-cta` square before "you", names DM Sans 700 15px `on-media-ink`, meta mono 11px `on-media-ink3`, "VS" Bebas 22 `on-media-ink-red`. Landscape drops the header, the line, the caption and the chip.

States: 3, 2, 1 (each slams in), GO (`GoFlash`: "GRAPPLE" in Bebas 116, `on-media-red`, over the live screen). The preview shows numeral 2 landed with the bar a little over half full; the camera feed is represented by a flat `on-media-ink` field. Names, ratings and weights are sample data.

## Tokens used

`on-media-scrim`, `on-media-white`, `on-media-cta`, `on-media-red`, `on-media-strong`, `on-media-tag`, `on-media-text2`, `on-media-text3`, `on-media-track`, `on-media-chip`, `on-media-chip-border`, `on-media-ink`, `on-media-ink3`, `on-media-ink-red`, `radius-tag`, `radius-button`; type `display`, `heading` 700, `mono` 500/700. On-media colors are fixed in both themes.

## Motion

Registry row **Countdown slam** (Moment): the countdown is 3s, except a two-athlete own-weight match in which a phone films, which counts the server's 10s (`countdown_seconds`; numerals 10 to 1, the same slam and tick per numeral) and holds a still frame (no numeral, no bar, no haptic) until it knows. Each numeral drops in from 1.6x (`SLAM_FROM_SCALE`) and lands in about 140ms (`SLAM_MS`, ease-out back 1.7) with a 100ms fade; the bar drains linearly over the whole countdown to GO; `countdownTick` (Heavy) per numeral and `countdownGo` at GO (fired by `LiveStage`). GO slams in the same way then fades over 700ms. Reduce Motion: numerals crossfade over `duration.fast` 240ms, the bar still drains (it is a timer), haptics kept.

## Source

`apps/mobile/components/match-flow/countdown/countdown.tsx` (`Countdown`, `GoFlash`, `numeralSize`, `COUNTDOWN_CAPTION`), `countdown/live-stage.tsx` (passes `totalMs`, `header`, `line`, the timekeeper plate and caption), `apps/mobile/lib/match-flow/timekeeper-copy-tks.ts` (`TKS-174`, `TKS-176`), `apps/mobile/lib/match-flow/timekeeper-copy.ts` (`TK-L0`), `apps/mobile/components/match-flow/faceoff/faceoff-top.tsx` (`FaceoffChip`), `apps/mobile/lib/theme/palette.ts` (`ON_MEDIA`).

## Web twin and parity

None: the countdown is mobile only.

## Do and don't

- Do use the on-media tokens for every color over camera or video, whatever the app theme.
- Do keep weights in lbs.
- Do drop rating and weight in timekeeper mode: the plate names the two athletes only.
- Don't change the countdown length; the match start is the server's.
- Don't drop the drain bar under Reduce Motion.
