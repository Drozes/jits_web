import { describe, it, expect, vi } from "vitest";
import { removeProfilePhoto, uploadProfilePhoto } from "./profile-photo";

type Res = { data: unknown; error: unknown };

/** Minimal Supabase double: storage upload/remove plus the athletes update chain. */
function client(opts: { upload?: Res | Error; update?: Res | Error; remove?: Res | Error } = {}) {
  const upload = vi.fn(async () => {
    if (opts.upload instanceof Error) throw opts.upload;
    return opts.upload ?? { data: { path: "x" }, error: null };
  });
  const remove = vi.fn(async () => {
    if (opts.remove instanceof Error) throw opts.remove;
    return opts.remove ?? { data: [], error: null };
  });
  const storageFrom = vi.fn(() => ({ upload, remove }));
  const updates: unknown[] = [];
  const eqs: unknown[][] = [];
  const select = vi.fn(async () => {
    if (opts.update instanceof Error) throw opts.update;
    return opts.update ?? { data: [{ id: "ath-1" }], error: null };
  });
  const from = vi.fn(() => ({
    update: (payload: unknown) => {
      updates.push(payload);
      return {
        eq: (...args: unknown[]) => {
          eqs.push(args);
          return { select };
        },
      };
    },
  }));
  return {
    supabase: { from, storage: { from: storageFrom } } as never,
    upload,
    remove,
    storageFrom,
    from,
    updates,
    eqs,
  };
}

const body = new ArrayBuffer(8);

describe("uploadProfilePhoto", () => {
  it("upserts to the athlete's folder and saves a versioned key", async () => {
    const c = client();
    const res = await uploadProfilePhoto(c.supabase, {
      athleteId: "ath-1",
      body,
      contentType: "image/jpeg",
      size: 1000,
      now: () => 1234,
    });
    expect(res).toEqual({ ok: true, profilePhotoUrl: "ath-1/profile.jpg?v=1234" });
    expect(c.storageFrom).toHaveBeenCalledWith("athlete-photos");
    expect(c.upload).toHaveBeenCalledWith("ath-1/profile.jpg", body, {
      contentType: "image/jpeg",
      upsert: true,
      cacheControl: "3600",
    });
    expect(c.from).toHaveBeenCalledWith("athletes");
    expect(c.updates).toEqual([{ profile_photo_url: "ath-1/profile.jpg?v=1234" }]);
    expect(c.eqs).toEqual([["id", "ath-1"]]);
    expect(c.remove).not.toHaveBeenCalled();
  });

  it("removes a previous key with another extension, never an SSO URL or the same key", async () => {
    const a = client();
    await uploadProfilePhoto(a.supabase, {
      athleteId: "ath-1", body, contentType: "image/jpeg", previous: "ath-1/profile.png?v=1", now: () => 2,
    });
    expect(a.remove).toHaveBeenCalledWith(["ath-1/profile.png"]);

    const b = client();
    await uploadProfilePhoto(b.supabase, {
      athleteId: "ath-1", body, contentType: "image/jpeg", previous: "ath-1/profile.jpg?v=1",
    });
    await uploadProfilePhoto(b.supabase, {
      athleteId: "ath-1", body, contentType: "image/jpeg", previous: "https://lh3.googleusercontent.com/a/x=s96-c",
    });
    expect(b.remove).not.toHaveBeenCalled();
  });

  it("still succeeds when cleaning up the old key throws", async () => {
    const c = client({ remove: new Error("network") });
    const res = await uploadProfilePhoto(c.supabase, {
      athleteId: "ath-1", body, contentType: "image/webp", previous: "ath-1/profile.jpg", now: () => 5,
    });
    expect(res).toEqual({ ok: true, profilePhotoUrl: "ath-1/profile.webp?v=5" });
  });

  it("rejects unsupported types and oversized files before uploading", async () => {
    const c = client();
    const heic = await uploadProfilePhoto(c.supabase, { athleteId: "a", body, contentType: "image/heic" });
    expect(heic).toMatchObject({ ok: false, stage: "invalid" });
    const big = await uploadProfilePhoto(c.supabase, {
      athleteId: "a", body, contentType: "image/jpeg", size: 5 * 1024 * 1024 + 1,
    });
    expect(big).toMatchObject({ ok: false, stage: "invalid", message: expect.stringContaining("5 MB") });
    expect(c.upload).not.toHaveBeenCalled();
  });

  it("reports an upload error or throw without touching the row", async () => {
    const a = client({ upload: { data: null, error: { message: "new row violates row-level security policy" } } });
    expect(await uploadProfilePhoto(a.supabase, { athleteId: "a", body, contentType: "image/jpeg" })).toEqual({
      ok: false, stage: "upload", message: "new row violates row-level security policy",
    });
    expect(a.updates).toEqual([]);

    const b = client({ upload: new Error("Network request failed") });
    expect(await uploadProfilePhoto(b.supabase, { athleteId: "a", body, contentType: "image/jpeg" })).toMatchObject({
      ok: false, stage: "upload", message: "Network request failed",
    });
  });

  it("reports a failed or silently filtered row update", async () => {
    const a = client({ update: { data: null, error: { message: "boom" } } });
    expect(await uploadProfilePhoto(a.supabase, { athleteId: "a", body, contentType: "image/jpeg" })).toEqual({
      ok: false, stage: "save", message: "boom",
    });
    const b = client({ update: { data: [], error: null } });
    expect(await uploadProfilePhoto(b.supabase, { athleteId: "a", body, contentType: "image/jpeg" })).toMatchObject({
      ok: false, stage: "save",
    });
    const c = client({ update: new Error("offline") });
    expect(await uploadProfilePhoto(c.supabase, { athleteId: "a", body, contentType: "image/jpeg" })).toMatchObject({
      ok: false, stage: "save", message: "offline",
    });
  });
});

describe("removeProfilePhoto", () => {
  it("clears the column then deletes the uploaded object", async () => {
    const c = client();
    const res = await removeProfilePhoto(c.supabase, { athleteId: "ath-1", current: "ath-1/profile.jpg?v=3" });
    expect(res).toEqual({ ok: true, profilePhotoUrl: null });
    expect(c.updates).toEqual([{ profile_photo_url: null }]);
    expect(c.remove).toHaveBeenCalledWith(["ath-1/profile.jpg"]);
  });

  it("only clears the column for an SSO URL", async () => {
    const c = client();
    await removeProfilePhoto(c.supabase, { athleteId: "ath-1", current: "https://lh3.googleusercontent.com/a/x" });
    expect(c.updates).toEqual([{ profile_photo_url: null }]);
    expect(c.remove).not.toHaveBeenCalled();
  });

  it("does not delete the object when the column update fails", async () => {
    const c = client({ update: { data: null, error: { message: "nope" } } });
    const res = await removeProfilePhoto(c.supabase, { athleteId: "ath-1", current: "ath-1/profile.jpg" });
    expect(res).toEqual({ ok: false, stage: "remove", message: "nope" });
    expect(c.remove).not.toHaveBeenCalled();
  });
});
