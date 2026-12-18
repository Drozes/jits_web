/**
 * A draw is not a loss (DESIGN.md Color, Open decision 18): wherever a row
 * knows the match was a draw, a negative rating delta is amber (`attention`),
 * a positive one stays Gain Green and a zero is neutral. Non-draw results are
 * unchanged (a loss's delta stays the negative red).
 *
 * Sources: apps/mobile/components/match-card.tsx,
 * components/ui/elo-system/delta-number.tsx,
 * components/profile/history-row-action.tsx,
 * components/match-detail/match-verdict.tsx,
 * components/admin/no-match-video-row.tsx
 */
import * as React from "react";
import { Text } from "react-native";
import { render } from "@testing-library/react-native";

jest.mock("expo-image", () => {
  const R = require("react");
  const RN = require("react-native");
  return { Image: (props: Record<string, unknown>) => R.createElement(RN.View, props) };
});
jest.mock("lucide-react-native", () => {
  const R = require("react");
  const RN = require("react-native");
  const stub = () => R.createElement(RN.View, {});
  return new Proxy({}, { get: (_t: Record<string, unknown>, prop: string) => (prop === "__esModule" ? true : stub) });
});

import { MatchCard } from "@/components/match-card";
import { DeltaNumber } from "@/components/ui/elo-system/delta-number";
import { HistoryRowAction } from "@/components/profile/history-row-action";
import { MatchVerdict } from "@/components/match-detail/match-verdict";
import { NoMatchVideoRowCard } from "@/components/admin/no-match-video-row";
import { usePalette, type Palette } from "@/lib/theme/palette";
import type { MatchDetailView, NoMatchVideoParticipant, NoMatchVideoRow } from "@jits/shared/api/queries";
import type { MatchOutcome } from "@jits/shared/constants";

const DATE = new Date().toISOString();

function card(result: MatchOutcome, eloDelta: number) {
  return render(<MatchCard opponentName="Mina Park" result={result} eloDelta={eloDelta} date={DATE} />);
}

/** Every Text class under a rendered tree, joined. */
function classesOf(u: ReturnType<typeof render>): string {
  return u.UNSAFE_getAllByType(Text).map((t) => String(t.props.className ?? "")).join(" ");
}

function palette(): Palette {
  let p: Palette | null = null;
  function Probe() {
    p = usePalette();
    return null;
  }
  render(<Probe />);
  return p as unknown as Palette;
}

describe("MatchCard delta", () => {
  it("a draw's negative delta is attention amber, never negative red", () => {
    const cls = card("draw", -3).getByTestId("match-card-delta").props.className;
    expect(cls).toMatch(/\btext-attention\b/);
    expect(cls).not.toMatch(/\btext-negative\b/);
  });

  it("a draw's positive delta stays gain green; a zero draw is ink-3", () => {
    expect(card("draw", 4).getByTestId("match-card-delta").props.className).toMatch(/\btext-positive\b/);
    expect(card("draw", 0).getByTestId("match-card-delta").props.className).toMatch(/\btext-ink-3\b/);
  });

  it("non-draw results are unchanged: a loss is negative red, a win is gain green", () => {
    const loss = card("loss", -12).getByTestId("match-card-delta").props.className;
    expect(loss).toMatch(/\btext-negative\b/);
    expect(loss).not.toMatch(/\btext-attention\b/);
    expect(card("win", 15).getByTestId("match-card-delta").props.className).toMatch(/\btext-positive\b/);
  });
});

describe("DeltaNumber draw (history rows)", () => {
  it("draw: a negative value is amber, a positive value stays green", () => {
    const down = classesOf(render(<DeltaNumber value={-2} showSign draw />));
    expect(down).toMatch(/\btext-attention\b/);
    expect(down).not.toMatch(/\btext-negative\b/);
    expect(classesOf(render(<DeltaNumber value={5} showSign draw />))).toMatch(/\btext-positive\b/);
  });

  it("without draw a negative value is still negative red", () => {
    expect(classesOf(render(<DeltaNumber value={-2} showSign />))).toMatch(/\btext-negative\b/);
  });

  it("HistoryRowAction passes the draw through from the outcome", () => {
    expect(classesOf(render(<HistoryRowAction eloDelta={-2} eloAfter={1498} outcome="draw" />))).toMatch(/\btext-attention\b/);
    expect(classesOf(render(<HistoryRowAction eloDelta={-9} eloAfter={1491} outcome="loss" />))).toMatch(/\btext-negative\b/);
  });
});

describe("MatchVerdict delta", () => {
  function view(outcome: string, delta: number): MatchDetailView {
    return {
      match: { status: "completed", result: outcome === "draw" ? "draw" : "points", submission_name: null, finish_time_seconds: null, completed_at: DATE, started_at: DATE },
      opponent: { display_name: "Mina Park" },
      me: { outcome, elo_delta: delta, elo_before: 1500, elo_after: 1500 + delta },
    } as unknown as MatchDetailView;
  }

  function color(u: ReturnType<typeof render>): string {
    return Object.assign({}, ...[].concat(u.getByTestId("match-elo-delta").props.style)).color;
  }

  it("a draw's negative delta is amber; a loss's is red", () => {
    const p = palette();
    expect(color(render(<MatchVerdict view={view("draw", -3)} />))).toBe(p.amber);
    expect(color(render(<MatchVerdict view={view("loss", -10)} />))).toBe(p.red);
    expect(color(render(<MatchVerdict view={view("draw", 6)} />))).toBe(p.win);
  });
});

describe("Admin no-match row participant delta", () => {
  function participant(id: string, outcome: string | null, delta: number | null): NoMatchVideoParticipant {
    return { athlete_id: id, display_name: `Athlete ${id}`, outcome, elo_before: 1500, elo_after: delta == null ? null : 1500 + delta, elo_delta: delta };
  }

  function row(participants: NoMatchVideoParticipant[]): NoMatchVideoRow {
    return {
      key: "v1",
      video_id: "v1",
      match_id: "m1",
      uploaded_by: "a1",
      uploader_name: "Uploader",
      video_status: "ready",
      video_created_at: DATE,
      analyzed_at: DATE,
      no_match_reason: null,
      match_type: "ranked",
      match_status: "completed",
      match_result: null,
      match_completed_at: DATE,
      participants,
      verdict_id: null,
      verdict_storage_path: null,
      superseded: null,
      current_match_detected: null,
      verdict_count: null,
      no_match_count: null,
    } as unknown as NoMatchVideoRow;
  }

  it("a draw participant's negative delta is attention amber, never negative red", () => {
    const u = render(<NoMatchVideoRowCard row={row([participant("a", "draw", -3), participant("b", "draw", 3)])} />);
    const down = String(u.getByText("-3").props.className);
    expect(down).toMatch(/\btext-attention\b/);
    expect(down).not.toMatch(/\btext-negative\b/);
    expect(String(u.getByText("+3").props.className)).toMatch(/\btext-positive\b/);
  });

  it("a loss participant's negative delta stays negative red", () => {
    const u = render(<NoMatchVideoRowCard row={row([participant("a", "win", 9), participant("b", "loss", -9)])} />);
    const loss = String(u.getByText("-9").props.className);
    expect(loss).toMatch(/\btext-negative\b/);
    expect(loss).not.toMatch(/\btext-attention\b/);
  });
});
