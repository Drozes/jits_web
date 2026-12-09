#!/usr/bin/env bash
# Points this worktree's Debug device build at the integration stack over the
# LAN (INTEG-STACK.md section 2, with the Mac's LAN address instead of
# 127.0.0.1). The values are embedded at NATIVE build time (app.config.js
# `extra`, read first by lib/env.ts) and inlined by Metro, so run this BEFORE
# `expo run:ios`.
#
# Expo loads, for a Debug (development) run and in this order, the first file
# that defines a key winning: .env.development.local, .env.local,
# .env.development, .env (`@expo/env` getFiles("development")). So writing
# .env alone is not enough while .env.local sets the Supabase URL (it does in
# this worktree: the shared stack at 127.0.0.1:54321). This script:
#   1. moves every one of the three higher files that defines either Supabase
#      key aside, as <file>.pre-native-spike;
#   2. rewrites .env with the two keys replaced (every other line kept; the old
#      .env is kept as .env.pre-native-spike);
#   3. reads the result back through @expo/env exactly as Expo will, and fails
#      unless the effective URL is the LAN one.
#
#   tools/native-spikes/device-env.sh            do it
#   tools/native-spikes/device-env.sh --dry-run  print the plan and the effective values now and after, change nothing
#   tools/native-spikes/device-env.sh --restore  put every moved or rewritten file back
#
# LAN_HOST=<ip or name.local> overrides the address (default: en0, then en1).
# The anon key below is the Supabase CLI's local default publishable key
# (INTEG-STACK.md section 2): local only, not a secret.
# Never publish an OTA from this worktree before --restore.
set -euo pipefail
cd "$(dirname "$0")/../../apps/mobile"
MODE="${1:-apply}"
case "$MODE" in apply|--dry-run|--restore) ;; *) echo "usage: device-env.sh [--dry-run|--restore]"; exit 2 ;; esac
if [[ "$MODE" != "--restore" ]]; then
  LAN="${LAN_HOST:-$(ipconfig getifaddr en0 || ipconfig getifaddr en1 || true)}"
  [[ -n "$LAN" ]] || { echo "no LAN address found (set LAN_HOST=...)"; exit 1; }
else
  LAN=""
fi
MODE="$MODE" LAN="$LAN" node - <<'NODE'
const fs = require("fs");
const path = require("path");
const os = require("os");
const { parseProjectEnv } = require("@expo/env");

const dir = process.cwd();
const mode = process.env.MODE;
const SUFFIX = ".pre-native-spike";
const KEYS = ["EXPO_PUBLIC_SUPABASE_URL", "EXPO_PUBLIC_SUPABASE_ANON_KEY"];
const SHADOWING = [".env.development.local", ".env.local", ".env.development"];
const ANON = "sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH";
const url = `http://${process.env.LAN}:55821`;

const effective = (root) => {
  const env = parseProjectEnv(root, { mode: "development", silent: true }).env;
  return { url: env.EXPO_PUBLIC_SUPABASE_URL ?? "(unset)", key: env.EXPO_PUBLIC_SUPABASE_ANON_KEY ? "set" : "(unset)" };
};
const definesKey = (file) =>
  fs.existsSync(file) && fs.readFileSync(file, "utf8").split("\n").some((l) => KEYS.some((k) => new RegExp(`^\\s*(export\\s+)?${k}=`).test(l)));
const newEnvBody = (old) => {
  const kept = (old ?? "").split("\n").filter((l) => !KEYS.some((k) => new RegExp(`^\\s*(export\\s+)?${k}=`).test(l)));
  while (kept.length && kept[kept.length - 1] === "") kept.pop();
  return [...kept, "", "# native spikes (tools/native-spikes/device-env.sh): integration stack over the LAN", `${KEYS[0]}=${url}`, `${KEYS[1]}=${ANON}`, ""].join("\n");
};

if (mode === "--restore") {
  let n = 0;
  for (const f of [...SHADOWING, ".env"]) {
    const backup = path.join(dir, f + SUFFIX);
    if (fs.existsSync(backup)) {
      fs.renameSync(backup, path.join(dir, f));
      console.log(`restored ${f}`);
      n++;
    }
  }
  if (!n) console.log("nothing to restore");
  console.log(`effective EXPO_PUBLIC_SUPABASE_URL now: ${effective(dir).url}`);
  process.exit(0);
}

const toMove = SHADOWING.filter((f) => definesKey(path.join(dir, f)));
const envFile = path.join(dir, ".env");
const oldEnv = fs.existsSync(envFile) ? fs.readFileSync(envFile, "utf8") : null;
const before = effective(dir);

if (mode === "--dry-run") {
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), "device-env-"));
  for (const f of [...SHADOWING, ".env"]) {
    const src = path.join(dir, f);
    if (fs.existsSync(src) && !toMove.includes(f) && f !== ".env") fs.copyFileSync(src, path.join(scratch, f));
  }
  fs.writeFileSync(path.join(scratch, ".env"), newEnvBody(oldEnv));
  const after = effective(scratch);
  fs.rmSync(scratch, { recursive: true, force: true });
  console.log(`would move aside: ${toMove.length ? toMove.join(", ") : "nothing"}`);
  console.log(`would rewrite .env with ${KEYS[0]}=${url}`);
  console.log(`effective ${KEYS[0]} now: ${before.url}`);
  console.log(`effective ${KEYS[0]} after: ${after.url} (anon key ${after.key})`);
  process.exit(after.url === url ? 0 : 1);
}

for (const f of toMove) {
  const backup = path.join(dir, f + SUFFIX);
  if (fs.existsSync(backup)) {
    console.error(`${f + SUFFIX} already exists: run --restore first`);
    process.exit(1);
  }
}
if (oldEnv !== null && !fs.existsSync(envFile + SUFFIX)) fs.copyFileSync(envFile, envFile + SUFFIX);
for (const f of toMove) {
  fs.renameSync(path.join(dir, f), path.join(dir, f + SUFFIX));
  console.log(`moved ${f} aside (${f + SUFFIX})`);
}
fs.writeFileSync(envFile, newEnvBody(oldEnv));
const after = effective(dir);
console.log(`effective ${KEYS[0]} (as @expo/env reads it for a Debug run): ${after.url} (anon key ${after.key})`);
if (after.url !== url) {
  console.error(`expected ${url}: something else still defines it; run --restore and check the env files`);
  process.exit(1);
}
NODE
