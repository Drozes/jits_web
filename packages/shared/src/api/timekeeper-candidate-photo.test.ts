import { describe, it, expect } from "vitest";
import { parseCandidateSections } from "./timekeeper";

// jr_be 20261212100200_profile_photo_in_cards adds profile_photo_url to every
// candidate card; an older backend sends only avatar_url.
describe("timekeeper candidate cards: profile photo", () => {
  it("reads profile_photo_url when present and keeps avatar_url", () => {
    const out = parseCandidateSections({
      ok: true,
      recent: [{ athlete_id: "a", display_name: "Ana", profile_photo_url: "a/profile.jpg?v=1", avatar_url: "a/avatars/1.png" }],
      here_now: [],
      friends: [{ athlete_id: "b", display_name: "Bea", profile_photo_url: "https://lh3.googleusercontent.com/a/x=s96-c", avatar_url: null }],
    });
    expect(out?.recent[0]).toMatchObject({ profilePhotoUrl: "a/profile.jpg?v=1", avatarUrl: "a/avatars/1.png" });
    expect(out?.friends[0]).toMatchObject({ profilePhotoUrl: "https://lh3.googleusercontent.com/a/x=s96-c", avatarUrl: null });
  });

  it("is null when the key is absent (old backend) or not a string", () => {
    const out = parseCandidateSections({
      ok: true,
      recent: [{ athlete_id: "a", display_name: "Ana", avatar_url: "a/avatars/1.png" }],
      here_now: [{ athlete_id: "c", display_name: "Cal", profile_photo_url: 7 }],
      friends: [],
    });
    expect(out?.recent[0]).toMatchObject({ profilePhotoUrl: null, avatarUrl: "a/avatars/1.png" });
    expect(out?.hereNow[0].profilePhotoUrl).toBeNull();
  });
});
