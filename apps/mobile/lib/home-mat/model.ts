/**
 * The pure model of the Home "On the mat now" strip (spec 028, section 5.2):
 * who is shown, how they relate to the viewer, and which of the strip's
 * states is drawn.
 */
import type { HomeMat, HomeMatLocation, HomeMatPerson, HomeMatRelation } from "@jits/shared/api/home-mat";
import { isOnTheMat } from "@/lib/arena/mat-board";

/** `askable`: the system prompt can still be shown. `blocked`: only Settings can turn it on. */
export type NearbyPermission = "granted" | "askable" | "blocked" | "unknown";

/** What the location ask offers: the system prompt, or the phone's settings. */
export type AskKind = "turn_on" | "settings";

/**
 * What the quiet row may claim. `near`: nearby athletes were checked too.
 * `known`: only friends and gym-mates were. `unknown`: the read or presence
 * failed, so nothing is claimed.
 */
export type NobodyReason = "near" | "known" | "unknown";

export type HomeMatView =
  | { kind: "loading" }
  | { kind: "people"; people: HomeMatPerson[]; ask: AskKind | null }
  | { kind: "one"; person: HomeMatPerson }
  | { kind: "ask"; ask: AskKind }
  | { kind: "nobody"; reason: NobodyReason };

/** The most faces the row shows; the server may list more than this. */
export const HOME_MAT_MAX_SHOWN = 24;

/**
 * The people the server listed who are in the lobby right now, in server
 * order, capped AFTER the presence filter so a stale live flag cannot crowd
 * out someone who is there.
 */
export function peopleOnMat(
  people: readonly HomeMatPerson[],
  presentIds: ReadonlySet<string>,
  selfId: string,
): HomeMatPerson[] {
  return people.filter((p) => isOnTheMat(p.athlete_id, presentIds, selfId)).slice(0, HOME_MAT_MAX_SHOWN);
}

export function askKind(input: {
  nearbyAsk: boolean;
  location: HomeMatLocation | null;
  permission: NearbyPermission;
  dismissed: boolean;
}): AskKind | null {
  const { nearbyAsk, location, permission, dismissed } = input;
  if (!nearbyAsk || dismissed || location !== "none") return null;
  if (permission === "askable") return "turn_on";
  if (permission === "blocked") return "settings";
  return null;
}

export interface HomeMatViewInput {
  /** The last good answer still usable, or null. */
  data: HomeMat | null;
  /** The last read failed. */
  failed: boolean;
  /** The lobby set, or null while presence is unknown. */
  presentIds: ReadonlySet<string> | null;
  /** Presence has been unknown for too long to keep waiting. */
  presenceFailed: boolean;
  selfId: string;
  nearbyAsk: boolean;
  permission: NearbyPermission;
  dismissed: boolean;
  /** A location reading may still add people: an empty list is not final yet. */
  holding?: boolean;
}

export function buildHomeMatView(input: HomeMatViewInput): HomeMatView {
  const { data, failed, presentIds, presenceFailed, selfId, nearbyAsk, permission, dismissed } = input;
  if (!data) return failed ? { kind: "nobody", reason: "unknown" } : { kind: "loading" };
  // An empty list needs no presence: there is nobody it could confirm.
  if (data.people.length > 0 && !presentIds) {
    return presenceFailed ? { kind: "nobody", reason: "unknown" } : { kind: "loading" };
  }
  const people = presentIds ? peopleOnMat(data.people, presentIds, selfId) : [];
  const ask = askKind({ nearbyAsk, location: data.location, permission, dismissed });
  if (people.length === 0) {
    if (input.holding) return { kind: "loading" };
    if (ask) return { kind: "ask", ask };
    return { kind: "nobody", reason: data.location === "nearby" ? "near" : "known" };
  }
  if (people.length === 1 && !ask) return { kind: "one", person: people[0] };
  return { kind: "people", people, ask };
}

export function firstNameOf(person: HomeMatPerson): string {
  return person.first_name?.trim() || person.display_name.trim().split(/\s+/)[0] || "Athlete";
}

export function fullNameOf(person: HomeMatPerson): string {
  const joined = [person.first_name, person.last_name]
    .map((part) => part?.trim())
    .filter(Boolean)
    .join(" ");
  return person.display_name.trim() || joined || "Athlete";
}

const RELATION_LABEL: Record<HomeMatRelation, string> = {
  friend: "Friend",
  gym_mate: "Gym-mate",
  nearby: "Nearby",
};

const RELATION_SPOKEN: Record<HomeMatRelation, string> = {
  friend: "your friend",
  gym_mate: "from your gym",
  nearby: "nearby",
};

export function relationLabel(relation: HomeMatRelation): string {
  return RELATION_LABEL[relation];
}

/** "Ana Silva, your friend, on the mat. Open" */
export function faceSpokenLabel(person: HomeMatPerson): string {
  return `${fullNameOf(person)}, ${RELATION_SPOKEN[person.relation]}, on the mat. Open`;
}
