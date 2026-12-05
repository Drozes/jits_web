/**
 * PM-TKS-1 (acceptance F07.4-f, B-21b): the verdict's dispute line
 * "COUNTS NOW · OPEN TO DISPUTE UNTIL {time} {day}" reads `dispute_locks_at`
 * (completed_at + 24 h) in the phone's local time; {day} is TODAY when the
 * lock is on the phone's current local date, TOMORROW otherwise; the line is
 * gone (null) once the window has closed or when the lock is unknown.
 * Instants are built from local dates, so the table holds in any time zone.
 */
import { DISPUTE_DAY, disputeLineParts, formatClockTime } from "@/lib/match-flow/match-extras";
import { TIMEKEEPER_COPY } from "@/lib/match-flow/timekeeper-copy";

const local = (y: number, mo: number, d: number, h: number, mi: number) => new Date(y, mo - 1, d, h, mi).getTime();
const iso = (ms: number) => new Date(ms).toISOString();

describe("formatClockTime", () => {
  it.each([
    [local(2026, 12, 5, 19, 12), "7:12 PM"],
    [local(2026, 12, 5, 0, 5), "12:05 AM"],
    [local(2026, 12, 5, 12, 0), "12:00 PM"],
    [local(2026, 12, 5, 9, 41), "9:41 AM"],
    [local(2026, 12, 5, 23, 59), "11:59 PM"],
  ])("%s reads %s", (ms, text) => {
    expect(formatClockTime(ms)).toBe(text);
  });
});

describe("disputeLineParts (PM-TKS-1)", () => {
  it("the board's sample: recorded 7:12 PM, read the same evening, locks 7:12 PM TOMORROW", () => {
    const recorded = local(2026, 12, 5, 19, 12);
    const parts = disputeLineParts(iso(recorded + 24 * 3_600_000), recorded + 60_000);
    expect(parts).toEqual({ time: "7:12 PM", day: DISPUTE_DAY.tomorrow });
    expect(TIMEKEEPER_COPY["TKS-313"](parts!)).toBe("COUNTS NOW · OPEN TO DISPUTE UNTIL 7:12 PM TOMORROW");
  });

  it("read the next day, before the lock: TODAY", () => {
    const lock = local(2026, 12, 6, 19, 12);
    expect(disputeLineParts(iso(lock), local(2026, 12, 6, 8, 0))).toEqual({ time: "7:12 PM", day: DISPUTE_DAY.today });
  });

  it("a lock just after midnight read late the evening before: TOMORROW", () => {
    const lock = local(2026, 12, 6, 0, 30);
    expect(disputeLineParts(iso(lock), local(2026, 12, 5, 23, 50))).toEqual({ time: "12:30 AM", day: DISPUTE_DAY.tomorrow });
  });

  it("negative: hidden once the window has closed (at and after the lock)", () => {
    const lock = local(2026, 12, 6, 19, 12);
    expect(disputeLineParts(iso(lock), lock)).toBeNull();
    expect(disputeLineParts(iso(lock), lock + 1)).toBeNull();
  });

  it("negative: hidden when the lock is unknown or unreadable", () => {
    expect(disputeLineParts(null)).toBeNull();
    expect(disputeLineParts("not a date")).toBeNull();
  });
});
