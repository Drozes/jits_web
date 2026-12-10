import { describe, expect, it, vi } from "vitest";
import { createGym } from "./mutations";

describe("createGym (jits-6mk1.1)", () => {
  it("inserts exactly {name, city}: the trigger fills the keys, and old backends reject unknown columns", async () => {
    const single = vi.fn().mockResolvedValue({ data: { id: "g1" }, error: null });
    const select = vi.fn(() => ({ single }));
    const insert = vi.fn(() => ({ select }));
    const from = vi.fn(() => ({ insert }));
    const r = await createGym({ from } as never, { name: "Ronin BJJ", city: "Toronto" });
    expect(from).toHaveBeenCalledWith("gyms");
    expect(insert).toHaveBeenCalledWith({ name: "Ronin BJJ", city: "Toronto" });
    expect(select).toHaveBeenCalledWith("id");
    expect(r).toEqual({ ok: true, data: { id: "g1" } });
  });
});
