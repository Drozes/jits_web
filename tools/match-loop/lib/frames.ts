/**
 * The screenshot pass (plan 7.7): the board frames of VISUAL-CONFORMANCE.md's
 * checklist, and the pure helpers `collect-frames.ts` uses to gather the
 * frames a `--frames` run saved (`ctx.frame`) into one evidence folder.
 */

/** Every frame of VISUAL-CONFORMANCE.md's screenshot checklist, by board (P-TKS-01 to 08), with its short title. */
export const FRAME_CHECKLIST: Record<string, Record<string, string>> = {
  "P-TKS-01": {
    "1": "Challenge sent, pre-pick",
    "2": "Who's timing? (finder)",
    "2b": "Edit, over 5.0 lbs",
    "3": "The queue",
    "3b": "Another path (said no, no answer, Ask again)",
    "3c": "Filming not set up",
    "4": "Seated",
    "5": "Seat fails",
    "6": "Nobody here",
    "7": "0:00 decision",
  },
  "P-TKS-02": {
    "1": "Asked, consent not current",
    "2": "Asked, consent current",
    "2b": "Standby banner on Home",
    "2c": "Released toast or banner",
    "2d": "Released, header chip state",
    "3": "Camera and microphone step",
    "3b": "Microphone denied",
    "4": "Home reopen banner",
    "5": "Challenge prompt",
  },
  "P-TKS-03": {
    "1": "One tap Ready",
    "1b": "First time (switch OFF)",
    "1c": "Low space",
    "1d": "Upload cap",
    "2": "Ready",
    "2c": "Edit refused",
    "3": "Everyone ready",
    "4": "Ready cleared (UPDATED)",
    "5": "Timekeeper away",
    "5b": "Can't film yet",
    "6": "Race at start",
    "7": "Two-athlete countdown (10 s)",
  },
  "P-TKS-04": {
    "1": "Flag is a link",
    "2": "Question sheet",
    "3": "Flagged panel",
    "4": "Flagged waits",
    "5": "Flagger decides",
    "6": "Timekeeper during the hold",
    "7": "No contest (weight dispute)",
    "8": "Two-athlete no-answer card",
  },
  "P-TKS-05": {
    "1": "Waiting",
    "2": "Updated weight",
    "3": "Both ready",
    "4": "Athlete side of AWAY",
    "5": "Camera off exit",
    "6": "Consent fallback",
  },
  "P-TKS-06": {
    "1": "Live, new layout",
    "2": "PAUSED · SYNCING",
    "3": "Synced PAUSED",
    "4": "NOT SYNCED with rollback",
    "5": "TIME moment",
    "6": "Pause refused after time up",
    "7": "Athlete filming",
    "7b": "Athlete filming off",
  },
  "P-TKS-07": {
    "1": "Record",
    "2": "Time up",
    "3": "Other finish sheet",
    "4": "Winner verdict",
    "5": "Loser verdict",
    "6": "Defended kicker",
    "7": "Done mid-upload",
    "8": "Done confirm sheet",
    "8b": "Film up, not live going in",
    "9": "Background-upload variant",
    "10": "Edit sheet",
  },
  "P-TKS-08": {
    "1": "Winner push",
    "2": "Arrival from the push",
    "3": "One-time Instagram sheet",
    "4": "Share sheet",
    "5": "Endcard frame",
    "6": "Timekeeper first look push",
    "7": "Loser reel",
    "8": "Settings, TIMEKEEPING section",
  },
};

/** Whether `frame` (`P-TKS-03/1`) is a checklist frame (pure). */
export function isChecklistFrame(frame: string): boolean {
  const [board, id] = frame.split("/");
  return !!board && !!id && !!FRAME_CHECKLIST[board]?.[id];
}

/** Every checklist frame id, in board order (pure). */
export function checklistFrames(): string[] {
  return Object.entries(FRAME_CHECKLIST).flatMap(([board, frames]) => Object.keys(frames).map((id) => `${board}/${id}`));
}

/** One saved frame as `collect-frames.ts` reads it from a run's result.json. */
export interface SavedFrame {
  frame: string;
  path: string;
  note?: string;
  /** The scenario run that saved it (`TS-01@timekeeper`). */
  scenario: string;
}

/** The evidence file name of a saved frame (pure): `P-TKS-03-1[-note]--TS-19@challenger.png`. */
export function frameFileName(f: SavedFrame): string {
  const safe = (s: string) => s.replace(/[^a-z0-9@-]+/gi, "_");
  return `${safe(f.frame.replace("/", "-"))}${f.note ? `-${safe(f.note)}` : ""}--${safe(f.scenario)}.png`;
}

/**
 * The index of a collected set (pure): every checklist frame as captured
 * (its files) or not reached, then any saved frame outside the checklist
 * (a typo in a scenario's `ctx.frame` id shows up here, never silently).
 */
export function frameIndex(saved: SavedFrame[], head: { runId: string; device: string; gitSha: string; stack: string }): string {
  const by = new Map<string, SavedFrame[]>();
  for (const f of saved) by.set(f.frame, [...(by.get(f.frame) ?? []), f]);
  const lines = [
    `# Screenshot set: ${head.device}`,
    "",
    `Run \`${head.runId}\` at harness \`${head.gitSha}\` on the ${head.stack} stack. Collected by \`tools/match-loop/collect-frames.ts\`.`,
    "",
    "| Frame | Title | Files |",
    "|---|---|---|",
  ];
  let captured = 0;
  for (const id of checklistFrames()) {
    const [board, frame] = id.split("/");
    const files = by.get(id) ?? [];
    if (files.length) captured++;
    lines.push(`| ${id} | ${FRAME_CHECKLIST[board][frame]} | ${files.length ? files.map((f) => `\`${frameFileName(f)}\``).join("<br>") : "not reached in this run"} |`);
  }
  const outside = saved.filter((f) => !isChecklistFrame(f.frame));
  lines.push("", `${captured} of ${checklistFrames().length} checklist frames captured.`);
  if (outside.length) {
    lines.push("", "Saved frames outside the checklist (check the scenario's frame id):", ...outside.map((f) => `- \`${frameFileName(f)}\` (${f.frame})`));
  }
  return lines.join("\n") + "\n";
}
