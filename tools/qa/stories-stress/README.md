# Stories viewer stress test (iOS simulator)

A repeatable stress run for the "Flat Stories" highlight viewer: open the first
Home reel, then flick through reels for N minutes with taps, cube swipes at
varied speeds and fast double flicks, while recording crashes, memory, live
object counts, the screen, and black or blank faces. Built to reproduce the
runtime 1.1 rollback crash on `release/1.1-stories-viewer` (8fbae0e9) and to
verify `fix/stories-viewer-crash`.

Everything runs against the LOCAL Supabase stack (`127.0.0.1:54321`,
`supabase_db_jr_be`) with throwaway QA accounts and synthetic reels. No
production data, no OTA, no secrets read from disk.

## Requirements

- Xcode 26 with a booted iPhone simulator (written against "iPhone 17 Pro",
  iOS 26.3, 402x874 pt; gestures are given for a 390x844 pt screen and scaled).
- fb-idb installed for Python 3.14 (`/opt/homebrew/opt/python@3.14/bin/python3.14`;
  the `idb` CLI itself is broken on 3.14, the scripts use its client directly).
- `ffmpeg`, Docker with the jr_be local stack up (`supabase start` in jr_be).
- Node 22+, `npm ci` done in the worktree under test.

## Steps

```bash
cd tools/qa/stories-stress
PY=/opt/homebrew/opt/python@3.14/bin/python3.14

# 1. Data: 30 synthetic reels (1080x1920 H.264 30 fps + AAC, like production
#    reels; a flat bright colour per reel and a moving test band at the top).
node seed.mjs --count 30          # --clean removes the QA matches and objects

# 2. Build (Release, embedded Hermes bundle, OTA disabled, ad-hoc signed so
#    SecureStore works). Full native build of a worktree:
./build.sh full /path/to/worktree
#    or, for a JS-only change, re-bundle another worktree's JS into an existing build:
./build.sh js /path/to/other-worktree /path/to/base/ELORATED.app

# 3. Install once and sign in as the QA viewer (fresh install = signed out).
xcrun simctl install booted <ELORATED.app>
xcrun simctl launch booted com.elorated.mobile
$PY signin.py

# 4. Run (cold start, Home, first reel, 5 minutes).
$PY stress.py --label shipped --minutes 5 --seed 7
#    --app <ELORATED.app>  install first (then sign in again)
#    --heap-every 30       live object counts (0 disables; heap pauses the app ~2 s)
#    --xctrace allocations|leaks   also record an Instruments trace (heavy)
#    --relaunch-on-crash   keep going after a crash (default: stop at the first one;
#                          each crash also opens a macOS "quit unexpectedly" window)
```

One step for a JS-only fix commit (checks out the commit in
`.worktrees/jits_web-qa-stress-fix`, re-bundles it into the Release base build,
installs, signs in, runs 5 minutes with seed 7, stops at the first crash):

```bash
tools/qa/stories-stress/rerun.sh <sha> [label] [minutes]
```

Same `--seed` gives the same gesture sequence, so two builds can be compared
run against run.

## Output (`.runs/<stamp>-<label>/`, git-ignored)

- `summary.md`, `summary.json`: the headline numbers (crashes with the
  thrown-exception frames, memory first/last/peak/slope, heap counts, black
  episodes, poster hold after swipes back and forward).
- `screen.mp4`: the whole run. `analyse.py` reads it at 15 fps.
- `shots/`: a screenshot every 5 to 10 s (`p*.jpg`) and every post-gesture
  sample whose centre was black (`black-*.jpg`).
- `memory.csv` (`footprint`, every 5 s), `heap.csv` (`heap`, every 30 s:
  AVPlayerViewController subclasses, AVPlayerItem/AVPlayer internals,
  expo-video `VideoView`, CGImage, UIImage...), `events.jsonl`, `device.log`,
  `crashes/*.ips`.

Re-run the analysis alone with `python3 analyse.py <run dir> [black luma]`.

## How things are measured

- Crash: the app pid disappears. The oldest new `ELORATED*.ips` in
  `~/Library/Logs/DiagnosticReports` is copied and summarised (an uncaught
  NSException reports its `lastExceptionBacktrace`). By default the run stops
  there (time to first crash); with `--relaunch-on-crash` it relaunches and
  reports crashes per N minutes.
- Black face: in the recording, a frame where the box left or right of the
  centre (30 to 48% and 52 to 70% of the width, 45 to 60% of the height) has a
  mean luma under 30 while the viewer is up. Every seeded reel and poster is a
  bright colour there, so dark means neither a video frame nor a poster is
  drawn. Also checked on a screenshot taken right after each gesture.
- Poster hold: after a swipe or tap, the time until the moving test band at
  the top of the reel moves again (the poster is a still frame of the same
  reel). Measured from the gesture, so it includes the 0.3 to 0.5 s turn.
- Memory: simulator memory and jetsam differ from a device; compare slopes,
  not absolute sizes.

## Do not disturb the host

Use only the already-booted simulator; never `open -a Simulator`, boot other
devices or open the Instruments GUI (`xctrace` CLI only). A crashing simulator
app opens a macOS crash window on the host each time, hence stop-on-crash by
default.

## Local stack caveats (2026-12-09)

- The shared local stack's storage-api (v1.37.7) fails every upload with
  Postgres 42P10 (its `on conflict (name, bucket_id)` has no matching unique
  index in the migrated storage schema). `seed.mjs` therefore writes objects
  straight into the storage container's file backend plus a `storage.objects`
  row (`STORAGE_MODE=direct`, the default). `STORAGE_MODE=api` uses the
  Storage API once that is fixed.
- Rows are inserted as postgres with `session_replication_role = replica`, so
  no render, slice or push trigger fires.
- An unsigned simulator build cannot use the keychain (SecureStore fails with
  -34018 and the app sits on "Loading..."); `build.sh` signs ad hoc.
