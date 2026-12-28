/**
 * Strings of the Home "On the mat now" strip and its sheets. Every claim is
 * checked against what the code does: a browse reading is sent only while the
 * app is open, and never puts the viewer on anyone else's mat.
 */
import type { AskKind, NobodyReason } from "./model";

export const HOME_MAT_COPY = {
  header: "On the mat now",
  arena: "Arena",
  headerSpoken: "On the mat now. Open the Arena",
  openArenaSuffix: "Open the Arena",
  invite: "Invite",
  inviteSpoken: "Invite a training partner",
  onePerson: (firstName: string) => `${firstName} is on the mat`,
  askTitle: "See who is on the mat near you",
  askBody: "Nobody you know is on right now.",
  turnOn: "Turn on nearby",
  openSettingsAsk: "Turn on in Settings",
  notNow: "Not now",
  square: {
    turn_on: {
      top: "Nearby",
      bottom: "Turn on",
      spoken: "Turn on nearby. See athletes on the mat near you",
    },
    settings: {
      top: "Nearby",
      bottom: "Settings",
      spoken: "Location is off for ELO RATED. How to turn it on in Settings",
    },
  } satisfies Record<AskKind, { top: string; bottom: string; spoken: string }>,
  close: "Close",
  askSheet: {
    title: "Turn on nearby",
    lead: "See who is live near you",
    leadBody: "Anyone on the mat close by, not only your friends and your gym.",
    privateTitle: "Looking does not show you to anyone",
    privateBody: "Others see you only when you go live.",
    openTitle: "Only while the app is open",
    openBody: "We never check it in the background.",
    continue: "Continue",
    next: "Your phone asks you next.",
  },
  settingsSheet: {
    title: "Location is off",
    body: "Turn on location for ELO RATED in your phone's settings to see athletes on the mat near you.",
    open: "Open Settings",
  },
  faceSheet: {
    rating: "Rating",
    profile: "Open profile",
    arena: "Open the Arena",
  },
} as const;

/** The quiet row. The `unknown` line claims nothing about who is on. */
export const NOBODY_COPY: Record<NobodyReason, string> = {
  near: "Nobody you know or near you is on the mat",
  known: "Nobody you know is on the mat",
  unknown: "See who is on the mat",
};
