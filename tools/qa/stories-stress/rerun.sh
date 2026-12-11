#!/usr/bin/env bash
# One-step rerun of the 5-minute stress test against a commit of jits_web.
#
#   tools/qa/stories-stress/rerun.sh <sha> [label] [minutes]
#
# 1. Checks the commit out (detached) in the QA worktree for fixes
#    (.worktrees/jits_web-qa-stress-fix), refusing a commit that changes native
#    code or config relative to the base build (then use build.sh full).
# 2. Re-bundles its JS into a copy of the Release base build (build.sh js),
#    installs it on the booted simulator, signs in as the QA viewer.
# 3. Runs stress.py with the baseline's seed, stopping at the first crash (no
#    relaunch loop, no new windows), and prints the summary.
set -euo pipefail
SHA="$1"; LABEL="${2:-fix-$SHA}"; MIN="${3:-5}"
HERE="$(cd "$(dirname "$0")" && pwd)"
REPO=/Users/msponagle/code/EloRated/jits_web
FIXWT=/Users/msponagle/code/EloRated/.worktrees/jits_web-qa-stress-fix
BASEWT=/Users/msponagle/code/EloRated/.worktrees/jits_web-qa-stress
BASE_APP="$BASEWT/apps/mobile/ios/build/dd/Build/Products/Release-iphonesimulator/ELORATED.app"
BASE_SHA=8fbae0e9
UDID=D8D2CA4D-9E09-4092-8F9C-034638C404D8
PY=/opt/homebrew/opt/python@3.14/bin/python3.14

git -C "$REPO" fetch -q origin 2>/dev/null || true
if git -C "$REPO" diff --quiet "$BASE_SHA" "$SHA" -- apps/mobile/package.json package-lock.json apps/mobile/app.json \
     apps/mobile/app.config.js apps/mobile/plugins apps/mobile/metro.config.js apps/mobile/babel.config.js apps/mobile/eas.json; then :; else
  echo "REFUSING js-only rebuild: $SHA changes native deps/config vs $BASE_SHA; run build.sh full on a worktree" >&2; exit 2
fi
[[ -d "$FIXWT" ]] || git -C "$REPO" worktree add --detach "$FIXWT" "$SHA"
OLD_LOCK="$(git -C "$FIXWT" rev-parse HEAD:package-lock.json)"
git -C "$FIXWT" checkout -q --detach "$SHA"
[[ "$(git -C "$FIXWT" rev-parse HEAD:package-lock.json)" == "$OLD_LOCK" && -d "$FIXWT/node_modules" ]] || (cd "$FIXWT" && npm ci >/dev/null 2>&1)

APP="$("$HERE/build.sh" js "$FIXWT" "$BASE_APP" | tail -1)"
xcrun simctl terminate "$UDID" com.elorated.mobile 2>/dev/null || true
xcrun simctl install "$UDID" "$APP"
xcrun simctl launch "$UDID" com.elorated.mobile >/dev/null
sleep 6
"$PY" "$HERE/signin.py" "$UDID"
cd "$HERE" && "$PY" stress.py --label "$LABEL" --minutes "$MIN" --seed 7 --udid "$UDID"
