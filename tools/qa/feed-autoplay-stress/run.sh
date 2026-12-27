#!/bin/bash
# 10 minute stress run of the Home feed's silent autoplay on a booted iOS
# simulator (see README.md). Usage: run.sh [minutes] [output-dir]
set -euo pipefail

MINUTES="${1:-10}"
OUT="${2:-$(mktemp -d "${TMPDIR:-/tmp}/feed-autoplay-stress.XXXXXX")}"
BUNDLE=com.elorated.mobile
mkdir -p "$OUT"

app_pid() {
  xcrun simctl spawn booted launchctl list | awk -v id="UIKitApplication:$BUNDLE" 'index($3, id) == 1 && $1 != "-" { print $1; exit }'
}

PID="$(app_pid)"
if [ -z "$PID" ]; then
  echo "Start the Debug app, sign in, then run this again." >&2
  exit 2
fi
xcrun simctl openurl booted "elorated://settings/feed-autoplay-stress"
echo "t_s,pid,footprint" >"$OUT/memory.csv"
echo "output: $OUT"

END=$((SECONDS + MINUTES * 60))
START=$SECONDS
TICK=0
while [ "$SECONDS" -lt "$END" ]; do
  sleep 10
  TICK=$((TICK + 1))
  NOW="$(app_pid)"
  if [ -z "$NOW" ] || [ "$NOW" != "$PID" ]; then
    echo "FAIL: the app died (pid $PID, now '${NOW:-none}') after $((SECONDS - START)) s" >&2
    exit 1
  fi
  MEM="$(footprint -p "$PID" 2>/dev/null | awk -F'Footprint: ' '/Footprint: / { print $2; exit }' | awk '{ print $1 " " $2 }')"
  echo "$((SECONDS - START)),$PID,$MEM" >>"$OUT/memory.csv"
  # Every minute a screenshot; every 90 s background and return.
  if [ $((TICK % 6)) -eq 0 ]; then
    xcrun simctl io booted screenshot "$OUT/shot-$((SECONDS - START)).png" >/dev/null 2>&1
  fi
  if [ $((TICK % 9)) -eq 0 ]; then
    xcrun simctl launch booted com.apple.Preferences >/dev/null
    sleep 5
    xcrun simctl launch booted "$BUNDLE" >/dev/null
  fi
done
echo "PASS: no crash in $MINUTES minutes. Check memory.csv is flat and the screenshots show no black card."
