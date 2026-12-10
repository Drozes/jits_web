import { describe, expect, it, vi } from "vitest";
import { getAllGyms } from "./queries";

describe("getAllGyms (jits-6mk1.1)", () => {
  it("lists only listed (active) gyms, with their status, by name", async () => {
    const calls: [string, unknown[]][] = [];
    const rows = [{ id: "g1", name: "Ronin BJJ", city: "Toronto", status: "active" }];
    const builder: Record<string, unknown> = {};
    for (const m of ["select", "eq"]) {
      builder[m] = (...a: unknown[]) => {
        calls.push([m, a]);
        return builder;
      };
    }
    builder.order = (...a: unknown[]) => {
      calls.push(["order", a]);
      return Promise.resolve({ data: rows, error: null });
    };
    const from = vi.fn(() => builder);
    const out = await getAllGyms({ from } as never);
    expect(from).toHaveBeenCalledWith("gyms");
    expect(calls).toEqual([
      ["select", ["id, name, city, status"]],
      ["eq", ["status", "active"]],
      ["order", ["name"]],
    ]);
    expect(out).toEqual(rows);
  });
});
