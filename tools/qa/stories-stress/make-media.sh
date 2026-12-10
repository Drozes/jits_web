#!/usr/bin/env bash
# Generates N synthetic highlight reels and posters that look like production
# reels to the player (1080x1920 H.264 High, 30 fps, AAC stereo, faststart) and
# have a bright, flat, per-reel colour in the centre of the frame, so a black
# centre in a screenshot always means "no video and no poster drawn".
# No real footage is used. Output: .media/reel-XX.mp4 and .media/poster-XX.jpg
set -euo pipefail
N="${1:-12}"
DUR="${DUR:-24}"
cd "$(dirname "$0")"
mkdir -p .media
COLORS=(0xE63946 0xF4A261 0xE9C46A 0x8AC926 0x2A9D8F 0x4CC9F0 0xB5179E 0xFF70A6 0xC0C0C0 0xFFD700 0x40E0D0 0xFF8C42 0x9D4EDD 0x70E000 0xF15BB5 0x00BBF9)
for ((i = 1; i <= N; i++)); do
  idx=$(printf '%02d' "$i")
  c=${COLORS[$(( (i - 1) % ${#COLORS[@]} ))]}
  out=".media/reel-$idx.mp4"
  poster=".media/poster-$idx.jpg"
  if [[ ! -s "$out" ]]; then
    # Colour field with a moving test pattern in the top band (real decode work,
    # keeps the centre flat) and a 440 Hz + i tone.
    ffmpeg -hide_banner -loglevel error -y \
      -f lavfi -i "color=c=${c}:s=1080x1920:r=30:d=${DUR}" \
      -f lavfi -i "testsrc2=s=1080x480:r=30:d=${DUR}" \
      -f lavfi -i "sine=frequency=$((440 + i * 20)):sample_rate=48000:duration=${DUR}" \
      -filter_complex "[0:v][1:v]overlay=0:120:shortest=1,format=yuv420p[v]" \
      -map "[v]" -map 2:a -c:v libx264 -profile:v high -preset veryfast -b:v 6M -maxrate 8M -bufsize 12M \
      -g 30 -c:a aac -b:a 128k -ac 2 -movflags +faststart "$out"
  fi
  if [[ ! -s "$poster" ]]; then
    ffmpeg -hide_banner -loglevel error -y -ss 1 -i "$out" -frames:v 1 -q:v 3 "$poster"
  fi
  echo "$out $poster"
done
