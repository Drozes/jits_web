#!/usr/bin/env bash
# Points this worktree's Debug device build at the integration stack over the
# LAN (INTEG-STACK.md section 2, with the Mac's LAN address instead of
# 127.0.0.1). The values are embedded at NATIVE build time (app.config.js
# `extra`, read first by lib/env.ts), so run this BEFORE `expo run:ios`.
#
#   tools/native-spikes/device-env.sh            write apps/mobile/.env (the old one is kept as .env.pre-native-spike)
#   tools/native-spikes/device-env.sh --dry-run  print what it would write
#   tools/native-spikes/device-env.sh --restore  put the old .env back
#
# The anon key below is the Supabase CLI's local default publishable key
# (INTEG-STACK.md section 2): local only, not a secret.
set -euo pipefail
cd "$(dirname "$0")/../../apps/mobile"
ENV=.env
BACKUP=.env.pre-native-spike
if [[ "${1:-}" == "--restore" ]]; then
  [[ -f "$BACKUP" ]] && mv "$BACKUP" "$ENV" && echo "restored $ENV" || echo "no $BACKUP to restore"
  exit 0
fi
LAN="${LAN_HOST:-$(ipconfig getifaddr en0 || ipconfig getifaddr en1 || true)}"
[[ -n "$LAN" ]] || { echo "no LAN address found (set LAN_HOST=...)"; exit 1; }
BODY="# native spikes (tools/native-spikes/device-env.sh): integration stack over the LAN
EXPO_PUBLIC_SUPABASE_URL=http://${LAN}:55821
EXPO_PUBLIC_SUPABASE_ANON_KEY=sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH"
if [[ "${1:-}" == "--dry-run" ]]; then
  echo "$BODY"
  exit 0
fi
[[ -f "$ENV" && ! -f "$BACKUP" ]] && cp "$ENV" "$BACKUP"
printf '%s\n' "$BODY" > "$ENV"
echo "wrote apps/mobile/$ENV for http://${LAN}:55821 (old file: $BACKUP)"
