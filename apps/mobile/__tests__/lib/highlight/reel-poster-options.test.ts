/**
 * Poster decode size (jits-19w7.3 C3, QA memory follow-up): a poster is
 * decoded at the screen's points times at most 2, so a 3x phone never holds
 * a full 1080x1920 decode per face.
 */
import { Dimensions, PixelRatio } from "react-native";

jest.mock("@/lib/supabase/client", () => ({ supabase: {} }));
import { posterLoadOptions } from "@/lib/highlight/reel-prefetch";

describe("posterLoadOptions", () => {
  afterEach(() => jest.restoreAllMocks());

  it("caps the decode at 2x the screen's points on a 3x phone", () => {
    jest.spyOn(Dimensions, "get").mockReturnValue({ width: 393, height: 852, scale: 3, fontScale: 1 });
    jest.spyOn(PixelRatio, "get").mockReturnValue(3);
    expect(posterLoadOptions()).toEqual({ maxWidth: 786, maxHeight: 1704 });
  });

  it("keeps the screen's own density below 2x", () => {
    jest.spyOn(Dimensions, "get").mockReturnValue({ width: 360, height: 800, scale: 1.5, fontScale: 1 });
    jest.spyOn(PixelRatio, "get").mockReturnValue(1.5);
    expect(posterLoadOptions()).toEqual({ maxWidth: 540, maxHeight: 1200 });
  });
});
