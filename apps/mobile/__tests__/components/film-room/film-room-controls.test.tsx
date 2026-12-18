/**
 * Film tab controls follow the kit (DESIGN.md Color, Open decision 14):
 * the state panel's text action is ink (red text is only for negatives), and
 * the result / opponent filter chips take the kit Chip's selected state
 * (plate-bright + hairline-strong + ink label; unselected plate + ink-2),
 * never the old inverted ink fill.
 *
 * Sources: apps/mobile/components/film-room/film-room-states.tsx,
 * components/film-room/filter-chips.tsx
 */
import * as React from "react";
import { fireEvent, render } from "@testing-library/react-native";
import { FilmRoomEmpty, FilmRoomError } from "@/components/film-room/film-room-states";
import { FilterChips, filterChipColors } from "@/components/film-room/filter-chips";
import { paletteFor, usePalette, type Palette } from "@/lib/theme/palette";

function flat(style: unknown): Record<string, unknown> {
  return Object.assign({}, ...[].concat(style as never).flat(Infinity as 1).filter(Boolean));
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

describe("state panel action", () => {
  it("Try again is ink, not red, with its caps style and 44 pt slop", () => {
    const p = palette();
    const onRetry = jest.fn();
    const u = render(<FilmRoomError onRetry={onRetry} />);
    const label = u.getByTestId("film-room-error-action");
    expect(label).toHaveTextContent("Try again");
    expect(flat(label.props.style).color).toBe(p.text);
    expect(flat(label.props.style).color).not.toBe(p.red);
    expect(label.props.className).toMatch(/\buppercase\b/);
    expect(label.props.className).toMatch(/\bfont-mono-bold\b/);
    const button = u.getByRole("button", { name: "Try again" });
    expect(button.props.hitSlop).toEqual({ top: 14, bottom: 14, left: 8, right: 8 });
    fireEvent.press(button);
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("Show all and Search older matches are ink too", () => {
    const p = palette();
    const all = render(<FilmRoomEmpty filtered onClear={jest.fn()} />);
    expect(flat(all.getByTestId("film-room-empty-filtered-action").props.style).color).toBe(p.text);
    all.unmount();
    const older = render(<FilmRoomEmpty filtered onClear={jest.fn()} onLoadOlder={jest.fn()} />);
    expect(older.getByTestId("film-room-empty-filtered-action")).toHaveTextContent("Search older matches");
    expect(flat(older.getByTestId("film-room-empty-filtered-action").props.style).color).toBe(p.text);
  });
});

describe("filter chips", () => {
  function chips(outcome: "all" | "win" | "loss" | "draw", opponentId: string | null = null) {
    return render(
      <FilterChips
        filter={{ outcome, opponentId } as never}
        opponentName={opponentId ? "Mina Park" : null}
        onOutcome={jest.fn()}
        onOpenOpponents={jest.fn()}
      />,
    );
  }

  it("the kit treatment in both themes: selected plate-bright + strong edge + ink, unselected plate + strong edge + ink-2", () => {
    for (const scheme of ["dark", "light"] as const) {
      const p = paletteFor(scheme);
      expect(filterChipColors(p, true)).toEqual({ fill: p.panel, edge: p.strong, label: p.text });
      expect(filterChipColors(p, false)).toEqual({ fill: p.plate, edge: p.strong, label: p.text2 });
      for (const on of [true, false]) {
        const c = filterChipColors(p, on);
        expect([c.fill, c.edge, c.label]).not.toContain(p.red);
        expect([c.fill, c.edge, c.label]).not.toContain(p.cta);
      }
    }
  });

  it("renders the selected chip with the kit state, never inverted, and keeps accessibility and slop", () => {
    const p = palette();
    const u = chips("loss");
    const on = u.getByTestId("film-filter-loss");
    const off = u.getByTestId("film-filter-all");
    expect(on.props.accessibilityState).toMatchObject({ selected: true });
    expect(off.props.accessibilityState).toMatchObject({ selected: false });
    expect(on.props.hitSlop).toEqual({ top: 4, bottom: 4 });
    const onStyle = flat(on.props.style);
    expect(onStyle).toMatchObject({ backgroundColor: p.panel, borderColor: p.strong, height: 36 });
    expect(onStyle.backgroundColor).not.toBe(p.text);
    expect(flat(off.props.style)).toMatchObject({ backgroundColor: p.plate, borderColor: p.strong });
    expect(flat(u.getByText("Losses").props.style).color).toBe(p.text);
    expect(flat(u.getByText("All").props.style).color).toBe(p.text2);
  });

  it("the opponent chip takes the same selected state once an opponent is picked", () => {
    const p = palette();
    const u = chips("all", "op-1");
    const opp = u.getByTestId("film-filter-opponent");
    expect(opp.props.accessibilityState).toMatchObject({ selected: true });
    expect(opp.props.accessibilityRole).toBe("button");
    expect(flat(opp.props.style)).toMatchObject({ backgroundColor: p.panel, borderColor: p.strong });
    expect(flat(u.getByText("vs Mina Park ▾").props.style).color).toBe(p.text);
  });
});
