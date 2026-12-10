/**
 * jits-6mk1.10: an OS reverse geocode becomes a na-cities label, or nothing.
 * Runs against the real bundled list (`@jits/shared/geo`).
 */
import { NA_CITIES } from "@jits/shared/geo";
import { foldPlace, matchPlaceToCity, matchPlacesToCity } from "@/lib/profile-setup/signup-location/match-city";

const m = (place: Parameters<typeof matchPlaceToCity>[0]) => matchPlaceToCity(place, NA_CITIES);

describe("matchPlaceToCity", () => {
  it("matches the iOS shape (region code, ISO country)", () => {
    expect(m({ city: "Toronto", region: "ON", country: "Canada", isoCountryCode: "CA" })).toBe("Toronto, ON, Canada");
    expect(m({ city: "Austin", region: "TX", country: "United States", isoCountryCode: "US" })).toBe("Austin, TX, USA");
  });

  it("matches the Android shape (region name)", () => {
    expect(m({ city: "Toronto", region: "Ontario", country: "Canada", isoCountryCode: "CA" })).toBe("Toronto, ON, Canada");
    expect(m({ city: "Austin", region: "Texas", isoCountryCode: "US" })).toBe("Austin, TX, USA");
    expect(m({ city: "Vancouver", region: "British Columbia", isoCountryCode: "CA" })).toBe("Vancouver, BC, Canada");
  });

  it("is accent, case and saint insensitive", () => {
    expect(m({ city: "Montreal", region: "Quebec", isoCountryCode: "CA" })).toBe("Montréal, QC, Canada");
    expect(m({ city: "MONTRÉAL", region: "Québec", isoCountryCode: "CA" })).toBe("Montréal, QC, Canada");
    expect(m({ city: "Saint Louis", region: "MO", isoCountryCode: "US" })).toBe("St. Louis, MO, USA");
  });

  it("knows the list's spelling of New York", () => {
    expect(m({ city: "New York", region: "NY", isoCountryCode: "US" })).toBe("New York City, NY, USA");
  });

  it("falls back to the country name when there is no ISO code", () => {
    expect(m({ city: "Calgary", region: "AB", country: "Canada" })).toBe("Calgary, AB, Canada");
    expect(m({ city: "Denver", region: "Colorado", country: "United States" })).toBe("Denver, CO, USA");
  });

  it("keeps same-name cities apart by region", () => {
    expect(m({ city: "Toronto", region: "OH", isoCountryCode: "US" })).toBe("Toronto, OH, USA");
    expect(m({ city: "London", region: "ON", isoCountryCode: "CA" })).toBe("London, ON, Canada");
  });

  it("is no match outside the US and Canada, for unknown cities and for missing parts", () => {
    expect(m({ city: "London", region: "England", country: "United Kingdom", isoCountryCode: "GB" })).toBeNull();
    expect(m({ city: "Nowheresville", region: "ON", isoCountryCode: "CA" })).toBeNull();
    expect(m({ city: null, region: "ON", isoCountryCode: "CA" })).toBeNull();
    expect(m({ city: "Toronto", region: null, isoCountryCode: "CA" })).toBeNull();
    expect(m({ city: "Toronto", region: "Atlantis", isoCountryCode: "CA" })).toBeNull();
    // A region code from the other country never crosses over.
    expect(m({ city: "Toronto", region: "ON", isoCountryCode: "US" })).toBeNull();
    expect(m({})).toBeNull();
  });

  it("takes the first matching result of several", () => {
    expect(
      matchPlacesToCity(
        [
          { city: null, region: "ON", isoCountryCode: "CA" },
          { city: "Toronto", region: "ON", isoCountryCode: "CA" },
        ],
        NA_CITIES,
      ),
    ).toBe("Toronto, ON, Canada");
    expect(matchPlacesToCity([], NA_CITIES)).toBeNull();
  });

  it("folds places the same way on both sides", () => {
    expect(foldPlace("  Sainte-Anne-de-Bellevue ")).toBe("sainte anne de bellevue");
    expect(foldPlace("St. John’s")).toBe("st johns");
  });
});
