/** Builders for `get_home_feed` rows (specs/home-feed 4.3) and parsed posts. */
import { toHomePost, type HomePost } from "@jits/shared/api/home-feed";

export interface RawPostSpec {
  id: string;
  /** Winner (or first of a draw), then the other. "me" is the viewer. */
  athletes?: [string, string];
  relation?: "own" | "timed_by_you" | "friend" | "gym_mate" | "other";
  day?: string;
  gym?: string | null;
  highlights?: number;
  outcome?: "win" | "draw";
  method?: string | null;
  elapsed?: number | null;
  delta?: number | null;
  unseen?: boolean;
  version?: number;
  alternates?: string[];
}

const NAMES: Record<string, [string, string]> = {
  me: ["Alex", "Mora"],
  pablo: ["Pablo", "Hurtado"],
  ali: ["Ali", "Aboutalebi"],
  sam: ["Sam", "Rhee"],
  derek: ["Derek", "Conter"],
};

export const fullName = (id: string) => (NAMES[id] ?? [id, "Athlete"]).join(" ");

function rawAthlete(id: string) {
  const [first, last] = NAMES[id] ?? [id, "Athlete"];
  return {
    athlete_id: id,
    display_name: `${first} ${last}`,
    first_name: first,
    last_name: last,
    profile_photo_url: null,
    is_viewer: id === "me",
  };
}

function rawReel(spec: RawPostSpec, highlightId: string) {
  const [a, b] = spec.athletes ?? ["pablo", "ali"];
  return {
    highlight_id: highlightId,
    match_id: spec.id,
    match_video_id: `v-${highlightId}`,
    version: spec.version ?? 1,
    duration_s: 24,
    storage_path: `${spec.id}/${a}/${highlightId}.mp4`,
    poster_path: `${spec.id}/${a}/${highlightId}.jpg`,
    ready_at: "2026-12-19T20:00:00Z",
    played_at: "2026-12-19T19:00:00Z",
    subject: { athlete_id: a, display_name: fullName(a) },
    opponent: { athlete_id: b, display_name: fullName(b) },
    unseen: spec.unseen ?? true,
    relation: spec.relation === "gym_mate" ? "other" : (spec.relation ?? "other"),
  };
}

export function rawPost(spec: RawPostSpec) {
  const [a, b] = spec.athletes ?? ["pablo", "ali"];
  const day = spec.day ?? "2026-12-19";
  const gym = spec.gym === undefined ? "10th Planet Etobicoke" : spec.gym;
  return {
    kind: "highlight",
    id: spec.id,
    relation: spec.relation ?? "other",
    session: {
      key: `${day}:${gym ?? "none"}`,
      day,
      gym: gym ? { id: `gym-${gym}`, name: gym, is_mine: false } : null,
      highlights: spec.highlights ?? 1,
    },
    outcome: spec.outcome ?? "win",
    athletes: [rawAthlete(a), rawAthlete(b)],
    method: spec.method === undefined ? "Rear naked choke" : spec.method,
    elapsed_s: spec.elapsed === undefined ? 231 : spec.elapsed,
    completed_at: `${day}T19:05:00Z`,
    own_elo_delta: spec.delta ?? null,
    reel: rawReel(spec, `h-${spec.id}`),
    alternates: (spec.alternates ?? []).map((h) => rawReel(spec, h)),
  };
}

export function homePost(spec: RawPostSpec): HomePost {
  const post = toHomePost(rawPost(spec));
  if (!post) throw new Error("bad fixture");
  return post;
}

export interface RawPageSpec {
  posts?: RawPostSpec[];
  cursor?: Record<string, unknown> | null;
  hasGym?: boolean;
  scope?: "for_you" | "my_gym";
  enabled?: boolean;
}

export function rawPage(spec: RawPageSpec = {}) {
  return {
    enabled: spec.enabled ?? true,
    scope: spec.scope ?? "for_you",
    has_gym: spec.hasGym ?? true,
    items: (spec.posts ?? []).map(rawPost),
    next_cursor: spec.cursor ?? null,
  };
}
