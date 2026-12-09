#!/usr/bin/env node
/**
 * Self-test of measure-audio-cues.mjs on synthetic recordings (no phone):
 * a quicktime file with H.264 video and AAC audio (room noise at about -45
 * dBFS plus the spike's cue tones at known places), and a run log like the
 * spike screen writes. Each case has the verdict it must produce:
 *   pass           every cue present, 15 ms jitter, 30 ms true lateness   -> PASS
 *   late           one cue 180 ms late (jitter rule)                      -> FAIL (A3)
 *   uniform-late   every cue 250 ms late (absolute lateness rule)         -> FAIL (A3)
 *   margin-late    every cue 45 ms later (lower bound about 78 ms, over the
 *                  +50 ms edge that leaves room for the stop latency)     -> FAIL (A3)
 *   early          every cue 150 ms early (two-sided window)              -> FAIL (A3)
 *   dropout        2 s of digital silence and a lost cue                  -> FAIL (A1, A2)
 *   control        no tones, candidate control                            -> PASS
 *   control-stray  control with one stray 1 kHz beep (control rule)       -> FAIL (A2)
 * The extra cases came from review F5: without them, removing the lateness
 * rule or the control rule left the self-test green.
 * Usage: node tools/native-spikes/selftest-measure.mjs   (exit 0 when every case behaves)
 * Writes into a fresh folder under $TMPDIR and prints it.
 */
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { measure } from "./measure-audio-cues.mjs";

const SR = 48_000;
const T0 = 1_765_000_000_000;
const LEAD = 8_000;
const MATCH = 20_000;
const TAIL = 3_000;
const START_LATENCY_S = 0.2;

function plan() {
  const go = T0 + LEAD;
  return [
    { cue: "countdown_tick", plannedAtMs: go - 3000 },
    { cue: "countdown_tick", plannedAtMs: go - 2000 },
    { cue: "countdown_tick", plannedAtMs: go - 1000 },
    { cue: "countdown_go", plannedAtMs: go },
    { cue: "countdown_tick", probe: true, plannedAtMs: go + 10_000 },
    { cue: "time_up", plannedAtMs: go + MATCH },
  ];
}

const TONES = {
  countdown_tick: [{ f: 1000, at: 0, len: 0.15 }],
  countdown_go: [{ f: 1500, at: 0, len: 0.4 }],
  time_up: [
    { f: 2000, at: 0, len: 0.2 },
    { f: 2000, at: 0.3, len: 0.2 },
    { f: 2000, at: 0.6, len: 0.2 },
  ],
};

function makeCase(dir, name, { tones, shiftMs = {}, allShiftMs = 0, zero = null, drop = [], strayS = [] }) {
  const durS = (LEAD + MATCH + TAIL) / 1000 - START_LATENCY_S;
  const n = Math.floor(durS * SR);
  const x = new Float32Array(n);
  let seed = 12345;
  for (let i = 0; i < n; i++) {
    seed = (seed * 1103515245 + 12345) >>> 0;
    x[i] = ((seed / 0xffffffff) * 2 - 1) * 0.006;
  }
  const cues = plan();
  if (tones) {
    cues.forEach((c, idx) => {
      if (drop.includes(idx)) return;
      const jitter = ((idx * 7) % 31) - 15;
      const onset = (c.plannedAtMs - T0) / 1000 - START_LATENCY_S + 0.03 + (jitter + allShiftMs + (shiftMs[idx] ?? 0)) / 1000;
      for (const t of TONES[c.cue]) {
        const a = Math.floor((onset + t.at) * SR);
        const len = Math.floor(t.len * SR);
        for (let i = 0; i < len && a + i < n; i++) x[a + i] += 0.5 * Math.sin((2 * Math.PI * t.f * i) / SR);
      }
    });
  }
  for (const at of strayS) {
    const a = Math.floor(at * SR);
    for (let i = 0; i < Math.floor(0.15 * SR) && a + i < n; i++) x[a + i] += 0.5 * Math.sin((2 * Math.PI * 1000 * i) / SR);
  }
  if (zero) for (let i = Math.floor(zero[0] * SR); i < Math.floor(zero[1] * SR); i++) x[i] = 0;
  const pcm = Buffer.alloc(n * 2);
  for (let i = 0; i < n; i++) pcm.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(x[i] * 32767))), i * 2);
  const raw = join(dir, `${name}.pcm`);
  writeFileSync(raw, pcm);
  const video = join(dir, `${name}.mov`);
  execFileSync("ffmpeg", [
    "-v", "error", "-y",
    "-f", "lavfi", "-i", `testsrc=size=320x568:rate=30:duration=${durS}`,
    "-f", "s16le", "-ar", String(SR), "-ac", "1", "-i", raw,
    "-c:v", "libx264", "-preset", "ultrafast", "-c:a", "aac", "-b:a", "128k", "-shortest", video,
  ]);
  const log = {
    kind: "audio-cue-spike",
    version: 1,
    runId: `selftest-${name}`,
    options: { candidate: tones ? "expo-av" : "control", matchMs: MATCH, reapplyAfterStart: true, hapticsOn: true },
    device: { modelName: "synthetic", osVersion: "n/a" },
    recordCalledAtMs: T0,
    stopCalledAtMs: T0 + LEAD + MATCH + TAIL,
    cues: cues.map((c) => ({ ...c, probe: !!c.probe, calledAtMs: c.plannedAtMs + 4, returnedAtMs: c.plannedAtMs + 9, error: null })),
    hapticCalls: [],
  };
  return { video, log };
}

const dir = mkdtempSync(join(tmpdir(), "spike-selftest-"));
const cases = [
  { name: "pass", spec: { tones: true }, expect: { verdict: "PASS" } },
  { name: "late", spec: { tones: true, shiftMs: { 3: 180 } }, expect: { verdict: "FAIL", A3_timing: false, A1_continuity: true } },
  { name: "uniform-late", spec: { tones: true, allShiftMs: 250 }, expect: { verdict: "FAIL", A1_continuity: true, A2_presence: true, A3_timing: false } },
  { name: "margin-late", spec: { tones: true, allShiftMs: 45 }, expect: { verdict: "FAIL", A1_continuity: true, A2_presence: true, A3_timing: false } },
  { name: "early", spec: { tones: true, allShiftMs: -150 }, expect: { verdict: "FAIL", A1_continuity: true, A2_presence: true, A3_timing: false } },
  { name: "dropout", spec: { tones: true, zero: [9.0, 11.0], drop: [4] }, expect: { verdict: "FAIL", A1_continuity: false, A2_presence: false } },
  { name: "control", spec: { tones: false }, expect: { verdict: "PASS", A2_presence: true } },
  { name: "control-stray", spec: { tones: false, strayS: [12.0] }, expect: { verdict: "FAIL", A1_continuity: true, A2_presence: false } },
];
let ok = true;
for (const c of cases) {
  const { video, log } = makeCase(dir, c.name, c.spec);
  const r = measure(video, log);
  const got = { verdict: r.verdict, ...r.checks };
  const bad = Object.entries(c.expect).filter(([k, v]) => got[k] !== v);
  ok &&= bad.length === 0;
  console.log(
    `${bad.length ? "UNEXPECTED" : "ok"} ${c.name}: ${r.verdict} ${JSON.stringify(r.checks)} max residual ${r.timing.maxResidualMs} ms, offset ${r.timing.offsetMs} ms, lateness >= ${r.timing.latenessLowerBoundMs} ms, missing ${r.timing.missing}, dropouts ${r.continuity.audioDropouts.length}`,
  );
}
console.log(`files: ${dir}`);
process.exit(ok ? 0 : 1);
