/**
 * The Profile "TIMED / {n} MATCHES" row (TKS-N09; B-46, PM-TKS-11 item 2,
 * acceptance F07.x-b): on the athlete's OWN Profile stats only, hidden at 0,
 * while unread and on a failed read. Strings asserted by deck id.
 *
 * Source: apps/mobile/components/profile/timed-matches-row.tsx,
 * apps/mobile/components/profile/profile-quick-stats.tsx
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { render } from "@testing-library/react-native";

let mockCount: number | null = null;
jest.mock("@/lib/profile/use-timed-matches", () => ({ useTimedMatches: () => mockCount }));

import { TimedMatchesRow, TIMED_MATCHES_ROW_TEST_ID } from "@/components/profile/timed-matches-row";
import { ProfileQuickStats } from "@/components/profile/profile-quick-stats";
import { TIMEKEEPER_COPY } from "@/lib/match-flow/timekeeper-copy";

const COPY = TIMEKEEPER_COPY["TKS-N09"];
const STATS = { totalMatches: 4, winStreak: 1, bestWinStreak: 2, eloThisMonth: 0, winRate: 75 };

beforeEach(() => {
  mockCount = null;
});

describe("TimedMatchesRow (F07.x-b)", () => {
  it.each([1, 5, 120])("n = %i: TKS-N09 title and body, one accessible element", (n) => {
    mockCount = n;
    const s = render(<TimedMatchesRow />);
    const row = s.getByTestId(TIMED_MATCHES_ROW_TEST_ID);
    expect(s.getByText(COPY.title)).toBeTruthy();
    expect(s.getByTestId(`${TIMED_MATCHES_ROW_TEST_ID}-value`)).toHaveTextContent(COPY.body({ n: String(n) }));
    expect(row.props.accessible).toBe(true);
    // PM-TKS-88 m-12: spoken as TKS-N29 ("Timed {n} matches"), never the upper-case title read out.
    expect(row.props.accessibilityLabel).toBe(TIMEKEEPER_COPY["TKS-N29"]({ n: String(n) }));
    expect(row.props.accessibilityLabel).not.toBe(`${COPY.title} ${COPY.body({ n: String(n) })}`);
    // Mono tabular numerals for the count; never red or green (data is ink).
    const value = s.getByTestId(`${TIMED_MATCHES_ROW_TEST_ID}-value`);
    expect(value.props.className).toMatch(/\bfont-mono-bold\b/);
    expect(value.props.className).toMatch(/\btabular-nums\b/);
    expect(value.props.className).toMatch(/\btext-ink\b/);
    expect(value.props.className).not.toMatch(/cta|positive|negative|attention/);
  });

  it("negative: hidden while unread, at 0 and on a failed read (the hook answers null for all three)", () => {
    mockCount = null;
    const s = render(<TimedMatchesRow />);
    expect(s.queryByTestId(TIMED_MATCHES_ROW_TEST_ID)).toBeNull();
    expect(s.queryByText(COPY.title)).toBeNull();
  });

  it("no weight and no rating on the row (X-02)", () => {
    mockCount = 3;
    const s = render(<TimedMatchesRow />);
    expect(s.queryByText(/LBS|lbs|ELO|→/)).toBeNull();
  });
});

describe("ProfileQuickStats mounts the row (own Profile)", () => {
  it("draws the row under the stat tiles when there is a count", () => {
    mockCount = 5;
    const s = render(<ProfileQuickStats {...STATS} />);
    expect(s.getByTestId(TIMED_MATCHES_ROW_TEST_ID)).toBeTruthy();
    // The shipped tiles are unchanged.
    for (const label of ["Matches", "Win Rate", "Streak", "Best", "ELO/Mo"]) expect(s.getByText(label)).toBeTruthy();
  });

  it("negative: no row at 0 (or unread), the shipped tiles alone", () => {
    mockCount = null;
    const s = render(<ProfileQuickStats {...STATS} />);
    expect(s.queryByTestId(TIMED_MATCHES_ROW_TEST_ID)).toBeNull();
    expect(s.getByText("Matches")).toBeTruthy();
  });

  it("negative: never on another athlete's profile (only the Profile tab mounts the own-stats block)", () => {
    const APP = join(__dirname, "..", "..", "..");
    const files = (dir: string): string[] =>
      readdirSync(join(APP, dir)).flatMap((name) => {
        const rel = join(dir, name);
        if (statSync(join(APP, rel)).isDirectory()) return files(rel);
        return /\.(ts|tsx)$/.test(name) ? [rel] : [];
      });
    const mounts = ["app", "components"]
      .flatMap(files)
      .filter((rel) =>
        /["']@\/(?:components\/profile\/(?:profile-quick-stats|timed-matches-row)|lib\/profile\/use-timed-matches)["']/.test(
          readFileSync(join(APP, rel), "utf8"),
        ),
      )
      .filter((rel) => !/components\/profile\/(profile-quick-stats|timed-matches-row)\.tsx$/.test(rel));
    // The own Profile tab, and the timekeeper's own done screen (P-TKS-07 frame
    // 8b reads the same caller-only count); nothing else.
    const allowed = [
      join("app", "(app)", "(tabs)", "profile", "index.tsx"),
      join("components", "match-flow", "steps", "timekeeper-done.tsx"),
    ];
    expect(mounts.filter((rel) => !allowed.includes(rel))).toEqual([]);
    expect(mounts).toContain(allowed[0]);
    // Another athlete's profile (`app/(app)/athlete/**`) never reads it.
    expect(mounts.some((rel) => rel.startsWith(join("app", "(app)", "athlete")))).toBe(false);
  });
});
