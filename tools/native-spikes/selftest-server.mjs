#!/usr/bin/env node
/**
 * Self-test of spike-server.mjs's judging logic (no stack, no phone): the
 * lock period of verify (review F2, F4, R2-1), the verdict (R2-1: a process
 * that ended while locked, without --unlocked-at, is NOT MEASURABLE, exit 2)
 * and the token check (F7).
 * Usage: node tools/native-spikes/selftest-server.mjs   (exit 0 when every case behaves)
 */
import { judge, lockPeriod, newToken, tokenOk } from "./spike-server.mjs";

const S = 1_000;
const T = 1_800_000_000_000;
const ev = (atS, state) => ({ at: T + atS * S, msg: `appstate ${state}` });
const phone = (events, extra = {}) => ({ uploadStartedAtMs: T, events, relaunchedAtMs: null, ...extra });

const complete = { stored: { size: 10, md5: "m", sha256: "s" }, expected: { size: 10, md5: "m", sha256: "s" } };
const relayLog = [
  { kind: "start", at: T },
  { kind: "progress", at: T + 60 * S, bytes: 2 },
  { kind: "progress", at: T + 1090 * S, bytes: 10 },
];

const cases = [
  {
    name: "a 30 s blip then a 700 s lock: the long lock counts (F4)",
    got: () => lockPeriod(phone([ev(5, "background"), ev(35, "active"), ev(60, "background"), ev(760, "active")]), null),
    want: (r) => r.lock?.seconds === 700 && r.unmeasurable === null,
  },
  {
    name: "a background period that began before the upload is clipped to the start",
    got: () => lockPeriod(phone([ev(-100, "background"), ev(650, "active")]), null),
    want: (r) => r.lock?.seconds === 650 && r.lock.from === T,
  },
  {
    name: "a period that ended before the upload started is ignored",
    got: () => lockPeriod(phone([ev(-100, "background"), ev(-50, "active")]), null),
    want: (r) => r.lock === null,
  },
  {
    name: "an open period (process ended) with no bound is NOT MEASURABLE, never 'until now' (F2, F4)",
    got: () => lockPeriod(phone([ev(10, "background")]), null),
    want: (r) => r.lock === null && typeof r.unmeasurable === "string",
  },
  {
    name: "process ended, landing and relaunch known, no --unlocked-at: NOT MEASURABLE, never ended at the landing (R2-1)",
    got: () => lockPeriod(phone([ev(10, "background")], { relaunchedAtMs: T + 1500 * S }), T + 1100 * S),
    want: (r) => r.lock === null && typeof r.unmeasurable === "string" && /landing/.test(r.unmeasurable) && /relaunch/.test(r.unmeasurable),
  },
  {
    name: "process ended, relaunch only, no --unlocked-at: NOT MEASURABLE, never ended at the relaunch (R2-1)",
    got: () => lockPeriod(phone([ev(10, "background")], { relaunchedAtMs: T + 900 * S }), null),
    want: (r) => r.lock === null && typeof r.unmeasurable === "string",
  },
  {
    name: "process ended: the owner's unlock time ends the lock, even after the landing",
    got: () => lockPeriod(phone([ev(10, "background")], { relaunchedAtMs: T + 1500 * S }), T + 400 * S, T + 700 * S),
    want: (r) => r.lock?.seconds === 690 && r.lock.endSource === "owner unlock time" && r.lock.open === true && r.unmeasurable === null,
  },
  {
    name: "an unlock time before the period began does not end it",
    got: () => lockPeriod(phone([ev(10, "background")]), T + 1100 * S, T + 5 * S),
    want: (r) => r.lock === null && typeof r.unmeasurable === "string",
  },
  {
    name: "a short closed lock plus an unbounded open one is NOT MEASURABLE, not a plain FAIL",
    got: () => lockPeriod(phone([ev(10, "background"), ev(70, "active"), ev(80, "background")]), null),
    want: (r) => r.lock?.seconds === 60 && typeof r.unmeasurable === "string",
  },
  {
    name: "no upload start in the log is NOT MEASURABLE",
    got: () => lockPeriod({ events: [ev(1, "background")] }, null),
    want: (r) => r.lock === null && typeof r.unmeasurable === "string",
  },
  {
    name: "verdict: process ended while locked, object complete, landing known, no --unlocked-at -> NOT MEASURABLE (R2-1)",
    got: () => {
      const p = phone([ev(10, "background")], { relaunchedAtMs: T + 1500 * S, file: { md5: "m" }, result: null });
      const { lock, unmeasurable } = lockPeriod(p, T + 1100 * S);
      return judge({ ...complete, phone: p, lock, unmeasurable, relay: relayLog, landedAt: T + 1100 * S });
    },
    want: (r) => r.verdict === "NOT MEASURABLE" && r.checks.B2_locked_10_min === null && r.checks.B1_object_complete === true,
  },
  {
    name: "verdict: the same run with --unlocked-at 20 min later -> PASS with B4 missing",
    got: () => {
      const p = phone([ev(10, "background")], { relaunchedAtMs: T + 1500 * S, file: { md5: "m" }, result: null });
      const { lock, unmeasurable } = lockPeriod(p, T + 1100 * S, T + 1200 * S);
      return judge({ ...complete, phone: p, lock, unmeasurable, relay: relayLog, landedAt: T + 1100 * S });
    },
    want: (r) => r.verdict === "PASS" && r.checks.B4_app_saw_completion === false,
  },
  {
    name: "verdict: unlocked after 5 min -> FAIL (B2), not saved by the later landing",
    got: () => {
      const p = phone([ev(10, "background")], { relaunchedAtMs: T + 1500 * S, file: { md5: "m" }, result: null });
      const { lock, unmeasurable } = lockPeriod(p, T + 1100 * S, T + 300 * S);
      return judge({ ...complete, phone: p, lock, unmeasurable, relay: relayLog, landedAt: T + 1100 * S });
    },
    want: (r) => r.verdict === "FAIL" && r.checks.B2_locked_10_min === false,
  },
  {
    name: "verdict: a wrong object is FAIL even when the lock is not measurable",
    got: () => {
      const p = phone([ev(10, "background")], { file: { md5: "m" } });
      const { lock, unmeasurable } = lockPeriod(p, null);
      return judge({ ...complete, stored: { size: 1, md5: "x", sha256: "y" }, phone: p, lock, unmeasurable, relay: [], landedAt: null });
    },
    want: (r) => r.verdict === "FAIL",
  },
  {
    name: "token: right one (any case, spaces) passes; wrong, missing or longer ones fail",
    got: () => {
      const t = newToken();
      return { t, ok: [tokenOk(t, t), tokenOk(t, ` ${t.toUpperCase()} `)], bad: [tokenOk(t, "x"), tokenOk(t, undefined), tokenOk(t, null), tokenOk(t, `${t}a`)] };
    },
    want: (r) => r.t.length === 6 && r.ok.every(Boolean) && r.bad.every((b) => !b),
  },
];

let ok = true;
for (const c of cases) {
  const r = c.got();
  const pass = c.want(r);
  ok &&= pass;
  console.log(`${pass ? "ok" : "UNEXPECTED"} ${c.name}${pass ? "" : `: ${JSON.stringify(r)}`}`);
}
process.exit(ok ? 0 : 1);
