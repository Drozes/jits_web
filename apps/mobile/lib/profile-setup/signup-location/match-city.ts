/**
 * Signup location card (jits-6mk1.10, spec gym-signup-private-gyms "Addendum:
 * location at signup"): turn one OS reverse geocode into a label of the
 * bundled offline US + Canada list (`@jits/shared/geo`, `"City, Region,
 * Country"`). Pure: no I/O, no storage.
 *
 * The OS geocoders disagree on shape: iOS usually gives the region as a code
 * ("ON", "CA"), Android usually as a name ("Ontario", "California"), and
 * either may write the city with or without accents. So the region is mapped
 * to the dataset's two-letter code, the country comes from the ISO code (the
 * country name is a fallback), and cities compare accent-, case- and
 * punctuation-insensitively ("Montreal" finds "Montréal", "Saint Louis" finds
 * "St. Louis"). Anything outside the US and Canada, or a city the list does
 * not carry, is no match (the caller opens the City search instead).
 */

/** The fields of expo-location's `LocationGeocodedAddress` this needs. */
export interface GeocodedPlace {
  city?: string | null;
  region?: string | null;
  country?: string | null;
  isoCountryCode?: string | null;
}

type Country = "USA" | "Canada";

const US_STATES: Record<string, string> = {
  alabama: "AL", alaska: "AK", arizona: "AZ", arkansas: "AR", california: "CA",
  colorado: "CO", connecticut: "CT", delaware: "DE", "district of columbia": "DC",
  florida: "FL", georgia: "GA", hawaii: "HI", idaho: "ID", illinois: "IL",
  indiana: "IN", iowa: "IA", kansas: "KS", kentucky: "KY", louisiana: "LA",
  maine: "ME", maryland: "MD", massachusetts: "MA", michigan: "MI",
  minnesota: "MN", mississippi: "MS", missouri: "MO", montana: "MT",
  nebraska: "NE", nevada: "NV", "new hampshire": "NH", "new jersey": "NJ",
  "new mexico": "NM", "new york": "NY", "north carolina": "NC",
  "north dakota": "ND", ohio: "OH", oklahoma: "OK", oregon: "OR",
  pennsylvania: "PA", "puerto rico": "PR", "rhode island": "RI",
  "south carolina": "SC", "south dakota": "SD", tennessee: "TN", texas: "TX",
  utah: "UT", vermont: "VT", virginia: "VA", washington: "WA",
  "washington dc": "DC", "washington d c": "DC", "west virginia": "WV",
  wisconsin: "WI", wyoming: "WY",
};

const CA_PROVINCES: Record<string, string> = {
  alberta: "AB", "british columbia": "BC", "colombie britannique": "BC",
  manitoba: "MB", "new brunswick": "NB", "nouveau brunswick": "NB",
  "newfoundland and labrador": "NL", "terre neuve et labrador": "NL",
  newfoundland: "NL", "northwest territories": "NT",
  "territoires du nord ouest": "NT", "nova scotia": "NS",
  "nouvelle ecosse": "NS", nunavut: "NU", ontario: "ON",
  "prince edward island": "PE", "ile du prince edouard": "PE", quebec: "QC",
  saskatchewan: "SK", yukon: "YT", "yukon territory": "YT",
};

const US_CODES = new Set(Object.values(US_STATES));
const CA_CODES = new Set(Object.values(CA_PROVINCES));

/** Lower case, accents and punctuation removed, single spaces. */
export function foldPlace(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[‘’'`.]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** City comparison key: also folds "Saint"/"Ste" style prefixes to one form. */
function cityKey(city: string): string {
  return foldPlace(city)
    .replace(/^saint /, "st ")
    .replace(/^sainte /, "ste ")
    .replace(/ saint /g, " st ");
}

/**
 * Geocoder city names that the list writes differently. Keyed and valued by
 * {@link cityKey} form, per region code.
 */
const CITY_ALIASES: Record<string, Record<string, string>> = {
  NY: { "new york": "new york city" },
  // The list's label is "Washington, DC, USA" (key "washington"); some
  // geocoders write the city as "Washington D.C." (key "washington dc").
  DC: { "washington dc": "washington" },
};

/** Geocoders report Puerto Rico as its own country (ISO PR); the list files it under USA, region PR. */
function isPuertoRico(place: GeocodedPlace): boolean {
  return place.isoCountryCode?.trim().toUpperCase() === "PR";
}

function countryOf(place: GeocodedPlace): Country | null {
  const iso = place.isoCountryCode?.trim().toUpperCase();
  if (iso === "US" || iso === "PR") return "USA";
  if (iso === "CA") return "Canada";
  if (iso) return null;
  const name = place.country ? foldPlace(place.country) : "";
  if (name === "united states" || name === "united states of america" || name === "usa" || name === "us") return "USA";
  if (name === "canada") return "Canada";
  return null;
}

function regionCode(region: string | null | undefined, country: Country): string | null {
  if (!region) return null;
  const codes = country === "USA" ? US_CODES : CA_CODES;
  const upper = region.trim().toUpperCase();
  if (codes.has(upper)) return upper;
  const names = country === "USA" ? US_STATES : CA_PROVINCES;
  return names[foldPlace(region)] ?? null;
}

type Index = Map<string, string>;
const indexes = new WeakMap<readonly string[], Index>();

/** `"<region>|<country>|<city key>"` to label, built once per list. */
function indexFor(labels: readonly string[]): Index {
  let idx = indexes.get(labels);
  if (idx) return idx;
  idx = new Map();
  for (const label of labels) {
    const parts = label.split(", ");
    if (parts.length < 3) continue;
    const country = parts[parts.length - 1];
    const region = parts[parts.length - 2];
    const city = parts.slice(0, parts.length - 2).join(", ");
    const key = `${region}|${country}|${cityKey(city)}`;
    // First label wins on a fold collision (the list is sorted).
    if (!idx.has(key)) idx.set(key, label);
  }
  indexes.set(labels, idx);
  return idx;
}

/**
 * The list label for a geocoded place, or null when there is no exact
 * city + region + country match (no fuzzy guess: a wrong city is worse than
 * the search).
 */
export function matchPlaceToCity(place: GeocodedPlace, labels: readonly string[]): string | null {
  const country = countryOf(place);
  if (!country) return null;
  const region = isPuertoRico(place) ? "PR" : regionCode(place.region, country);
  const city = place.city?.trim();
  if (!region || !city) return null;
  const idx = indexFor(labels);
  const key = cityKey(city);
  const direct = idx.get(`${region}|${country}|${key}`);
  if (direct) return direct;
  const alias = CITY_ALIASES[region]?.[key];
  return alias ? (idx.get(`${region}|${country}|${alias}`) ?? null) : null;
}

/** The first of several geocoder results that matches (the OS may return more than one). */
export function matchPlacesToCity(places: readonly GeocodedPlace[], labels: readonly string[]): string | null {
  for (const p of places) {
    const label = matchPlaceToCity(p, labels);
    if (label) return label;
  }
  return null;
}
