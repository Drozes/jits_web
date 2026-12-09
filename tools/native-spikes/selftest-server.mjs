#!/usr/bin/env node
/**
 * Self-test of spike-server.mjs's judging logic (no stack, no phone): the
 * lock period of verify (review F2, F4) and the token check (F7).
 * Usage: node tools/native-spikes/selftest-server.mjs   (exit 0 when every case behaves)
 */
import { lockPeriod, newToken, tokenOk } from "./spike-server.mjs";

const S = 1_000;
const T = 1_800_000_000_000;
const ev = (atS, state) => ({ at: T + atS * S, msg: `appstate ${state}` });
const phone = (events, extra = {}) => ({ uploadStartedAtMs: T, events, relaunchedAtMs: null, ...extra });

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
    name: "an open period ends at the earliest bound: the landing before the relaunch",
    got: () => lockPeriod(phone([ev(10, "background")], { relaunchedAtMs: T + 1500 * S }), T + 1100 * S),
    want: (r) => r.lock?.seconds === 1090 && r.lock.endSource === "object landed" && r.lock.open === true,
  },
  {
    name: "an open period ends at the relaunch when there is no landing",
    got: () => lockPeriod(phone([ev(10, "background")], { relaunchedAtMs: T + 400 * S }), null),
    want: (r) => r.lock?.seconds === 390 && r.lock.endSource === "relaunch of the app",
  },
  {
    name: "the owner's unlock time wins when it is the earliest",
    got: () => lockPeriod(phone([ev(10, "background")], { relaunchedAtMs: T + 1500 * S }), T + 1400 * S, T + 700 * S),
    want: (r) => r.lock?.seconds === 690 && r.lock.endSource === "owner unlock time",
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
