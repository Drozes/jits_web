#!/usr/bin/env bash
# Builds a RELEASE iOS simulator app (embedded Hermes bundle, OTA disabled,
# ad-hoc signed so SecureStore works) pointed at the LOCAL stack.
#
#   build.sh full   <worktree>            prebuild + pods + xcodebuild in <worktree>/apps/mobile
#   build.sh js     <worktree> <base.app> JS-only: re-bundle <worktree>'s JS into a copy of
#                                         <base.app> (same native code; use only when the
#                                         diff touches no native dependency or config)
#
# Prints the path of the built .app on the last line.
set -euo pipefail
MODE="$1"; WT="$(cd "$2" && pwd)"; MOBILE="$WT/apps/mobile"
HERE="$(cd "$(dirname "$0")" && pwd)"
UDID="${UDID:-$(xcrun simctl list devices booted -j | python3 -c 'import json,sys;print(next(d["udid"] for v in json.load(sys.stdin)["devices"].values() for d in v if d["state"]=="Booted"))')}"
LOGS="$HERE/.runs/build-logs"; mkdir -p "$LOGS"

# Local stack only: the well-known publishable key, never a real project.
printf 'EXPO_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321\nEXPO_PUBLIC_SUPABASE_ANON_KEY=sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH\n' > "$MOBILE/.env"
for f in "$MOBILE"/.env.local "$MOBILE"/.env.production; do
  [[ -f "$f" ]] && { echo "REFUSING: $f exists and could override the local stack env" >&2; exit 2; }
done
[[ -d "$WT/node_modules" ]] || (cd "$WT" && npm ci >"$LOGS/npm-ci.log" 2>&1)

disable_ota() { plutil -replace EXUpdatesEnabled -bool NO "$1" && plutil -replace EXUpdatesCheckOnLaunch -string NEVER "$1"; }

if [[ "$MODE" == "full" ]]; then
  cd "$MOBILE"
  CI=1 npx expo prebuild -p ios --no-install >"$LOGS/prebuild.log" 2>&1
  (cd ios && pod install >"$LOGS/pod.log" 2>&1)
  disable_ota "$(find ios -path ios/Pods -prune -o -name Expo.plist -print | head -1)"
  (cd ios && xcodebuild -workspace ELORATED.xcworkspace -scheme ELORATED -configuration Release -sdk iphonesimulator \
    -destination "id=$UDID" -derivedDataPath build/dd CODE_SIGN_IDENTITY=- CODE_SIGNING_ALLOWED=YES CODE_SIGNING_REQUIRED=NO \
    DEVELOPMENT_TEAM= COMPILER_INDEX_STORE_ENABLE=NO build >"$LOGS/xcodebuild.log" 2>&1)
  APP="$MOBILE/ios/build/dd/Build/Products/Release-iphonesimulator/ELORATED.app"
  grep -q "127.0.0.1:54321" "$APP/EXConstants.bundle/app.config" || { echo "app.config is not on the local stack" >&2; exit 3; }
  echo "$APP"
  exit 0
fi

if [[ "$MODE" == "js" ]]; then
  BASE="$3"
  OUT="$HERE/.runs/apps/$(git -C "$WT" rev-parse --short HEAD)"
  rm -rf "$OUT"; mkdir -p "$OUT/bundle"
  cp -R "$BASE" "$OUT/ELORATED.app"
  APP="$OUT/ELORATED.app"
  # The base build's own hermesc (same Hermes as the embedded framework).
  HERMESC="${HERMESC:-${BASE%%/build/dd/*}/Pods/hermes-engine/destroot/bin/hermesc}"
  # Same flags as react-native-xcode.sh for a Release Hermes build (--minify false, hermesc -O,
  # assets laid out from the bundle root as in the .app).
  (cd "$MOBILE" && npx expo export:embed --platform ios --dev false --minify false --reset-cache \
    --entry-file "$(node -e "require('expo/scripts/resolveAppEntry')" "$MOBILE" ios absolute | tail -n 1)" \
    --bundle-output "$OUT/bundle/main.jsbundle" --assets-dest "$OUT/bundle" >"$LOGS/export-embed.log" 2>&1)
  "$HERMESC" -emit-binary -max-diagnostic-width=80 -O -out "$APP/main.jsbundle" "$OUT/bundle/main.jsbundle"
  rm -rf "$APP/assets"; cp -R "$OUT/bundle/assets" "$APP/assets"
  disable_ota "$APP/Expo.plist"
  codesign --force --sign - --timestamp=none --preserve-metadata=entitlements "$APP" >/dev/null
  echo "$APP"
  exit 0
fi
echo "usage: build.sh full <worktree> | js <worktree> <base.app>" >&2; exit 1
