import { describe, expect, it, vi } from "vitest";
import { getHomeMat, parseHomeMat, HOME_MAT_TIMEOUT_MS } from "./home-mat";

const person = (over: Record<string, unknown> = {}) => ({
  athlete_id: "a1",
  display_name: "Ana Silva",
  first_name: "Ana",
  last_name: "Silva",
  profile_photo_url: "a1/photo.jpg",
  current_elo: 1520,
  gym_name: "Mat Club",
  relation: "friend",
  ...over,
});

describe("parseHomeMat", () => {
  it("keeps the server order and every contract field", () => {
    const res = parseHomeMat({
      ok: true,
      location: "nearby",
      people: [person(), person({ athlete_id: "a2", relation: "gym_mate" }), person({ athlete_id: "a3", relation: "nearby" })],
    });
    expect(res?.location).toBe("nearby");
    expect(res?.people.map((p) => [p.athlete_id, p.relation])).toEqual([
      ["a1", "friend"],
      ["a2", "gym_mate"],
      ["a3", "nearby"],
    ]);
    expect(res?.people[0]).toEqual(person());
  });

  it("drops rows with no id or an unknown relation, and repeats", () => {
    const res = parseHomeMat({
      ok: true,
      location: "off",
      people: [person(), person(), person({ athlete_id: null }), person({ athlete_id: "a9", relation: "rival" }), null],
    });
    expect(res?.people).toHaveLength(1);
  });

  it("turns missing optional values into null", () => {
    const res = parseHomeMat({
      ok: true,
      location: "none",
      people: [person({ first_name: null, profile_photo_url: "", current_elo: "1500", gym_name: undefined })],
    });
    expect(res?.people[0]).toMatchObject({ first_name: null, profile_photo_url: null, current_elo: null, gym_name: null });
  });

  it("reads an unknown location as off", () => {
    expect(parseHomeMat({ ok: true, location: "somewhere", people: [] })?.location).toBe("off");
  });

  it("refuses anything that is not an answer", () => {
    expect(parseHomeMat(null)).toBeNull();
    expect(parseHomeMat({ ok: false, code: "nope" })).toBeNull();
    expect(parseHomeMat({ ok: true, location: "off" })).toBeNull();
  });
});

describe("getHomeMat", () => {
  it("calls the RPC with no arguments and parses it", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: { ok: true, location: "off", people: [] }, error: null });
    const res = await getHomeMat({ rpc } as never);
    expect(rpc).toHaveBeenCalledWith("get_home_mat", {});
    expect(res).toEqual({ ok: true, data: { location: "off", people: [] } });
    expect(HOME_MAT_TIMEOUT_MS).toBeGreaterThan(0);
  });

  it("returns a failure, never throwing", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: null, error: { message: "no function", code: "PGRST202" } });
    const res = await getHomeMat({ rpc } as never);
    expect(res.ok).toBe(false);
    const thrown = vi.fn().mockRejectedValue(new Error("offline"));
    expect((await getHomeMat({ rpc: thrown } as never)).ok).toBe(false);
  });
});
