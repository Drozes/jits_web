#!/usr/bin/env bash
# Regenerates the spike's cue sounds (apps/mobile/dev-spikes/native/assets/).
# 44.1 kHz mono 16-bit WAV (no encoder priming, so no codec delay in the
# timing), near full scale (-1 dBFS), 5 ms fade in, 10 ms fade out.
# Each cue has its own frequency so the measurement can tell them apart:
#   cue-tick.wav  1000 Hz, 150 ms         (countdown ticks, probe ticks)
#   cue-go.wav    1500 Hz, 400 ms         (GO)
#   cue-end.wav   2000 Hz, 3 x 200 ms, 100 ms apart (time-up)
set -euo pipefail
cd "$(dirname "$0")/../../apps/mobile/dev-spikes/native/assets"
q=(-hide_banner -loglevel error -y)
ffmpeg "${q[@]}" -f lavfi -i "sine=frequency=1000:sample_rate=44100:duration=0.15" \
  -af "afade=t=in:d=0.005,afade=t=out:st=0.14:d=0.01,volume=0.89" -ac 1 -c:a pcm_s16le cue-tick.wav
ffmpeg "${q[@]}" -f lavfi -i "sine=frequency=1500:sample_rate=44100:duration=0.4" \
  -af "afade=t=in:d=0.005,afade=t=out:st=0.39:d=0.01,volume=0.89" -ac 1 -c:a pcm_s16le cue-go.wav
ffmpeg "${q[@]}" -f lavfi -i "aevalsrc='0.89*sin(2*PI*2000*t)*lt(mod(t\,0.3)\,0.2)':s=44100:d=0.8" \
  -af "afade=t=in:d=0.005" -ac 1 -c:a pcm_s16le cue-end.wav
ls -l cue-*.wav
