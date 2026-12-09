/**
 * GENERATED from COPY-DECK.json by
 * design/native-screens/proposals/2026-11-30-timekeeper-simplified/tools/gen-copy-ids.mjs
 * (CONTRACT.md part 2 section 9.1). Do not edit by hand: the deck is the PM's;
 * change it and rerun the script. `timekeeper-copy.ts` spreads these ids into
 * `TIMEKEEPER_COPY`; `copy-deck-conformance.test.ts` renders each one against
 * the deck.
 *
 * A placeholder is a key of one object argument (the deck's name before any
 * modifier, in camel case). Values are strings the caller has already
 * formatted (`formatLbs` for weights, one decimal; `formatCountdown` for
 * `{m:ss}`); `:upper` placeholders are upper-cased here. Strings keep the
 * deck's source case: draw an `upper` entry with the uppercase style.
 */

const up = (s: string) => s.toUpperCase();
/** The shipped description of a failed timekeeper-mode press (`SHIPPED_COPY.checkConnection`). */
export const CHECK_CONNECTION = "Check your connection and try again.";

export const TKS_COPY = {
  /** S001 NEW; P-TKS-01/1 */
  "TKS-001": "Arena",
  /** S002 NEW; P-TKS-01/1 */
  "TKS-002": "CHALLENGE",
  /** S003 NEW; P-TKS-01/1 */
  "TKS-003": "CHALLENGE SENT",
  /** S009 CHANGED; replaces TK-AR2; P-TKS-01/1 */
  "TKS-009": "Pick your timekeeper now.",
  /** S010 NEW; P-TKS-01/1 */
  "TKS-010": (p: { athleteB: string }) => `We ask them the moment ${p.athleteB} accepts.`,
  /** S011 NEW; P-TKS-01/1, P-TKS-01/2, P-TKS-01/6 */
  "TKS-011": "RECENT TIMEKEEPERS",
  /** S013 NEW; P-TKS-01/1, P-TKS-01/2, P-TKS-01/3, P-TKS-01/3b, P-TKS-01/3c, P-TKS-01/4, P-TKS-01/5 */
  "TKS-013": "ON THE MAT",
  /** S014 NEW; P-TKS-01/1, P-TKS-01/3, P-TKS-01/3c */
  "TKS-014": (p: { n: string }) => `TIMED ${p.n} OF YOUR MATCHES`,
  /** S018 NEW; P-TKS-01/1 */
  "TKS-018": "OFFLINE",
  /** S019 CHANGED; replaces TK-P6; P-TKS-01/1, P-TKS-01/2, P-TKS-01/3b, P-TKS-01/6 */
  "TKS-019": "HERE NOW",
  /** S020 NEW; P-TKS-01/1, P-TKS-01/2, P-TKS-01/3b, P-TKS-01/6 */
  "TKS-020": "UPDATES LIVE",
  /** S022 NEW; P-TKS-01/1 */
  "TKS-022": (p: { timekeeper: string; athleteB: string }) => `QUEUED: ${up(p.timekeeper)} · ASKED WHEN ${up(p.athleteB)} ACCEPTS`,
  /** S025 CHANGED; replaces TK-P1; P-TKS-01/2, P-TKS-01/3, P-TKS-01/3b, P-TKS-01/3c, P-TKS-01/4, P-TKS-01/5, P-TKS-01/6 */
  "TKS-025": "FIND A TIMEKEEPER",
  /** S026 CHANGED; replaces TK-P2; P-TKS-01/2, P-TKS-01/3, P-TKS-01/3b, P-TKS-01/3c, P-TKS-01/6 */
  "TKS-026": "Who's timing?",
  /** S027 NEW; P-TKS-01/2, P-TKS-01/3, P-TKS-01/3c, P-TKS-01/6 */
  "TKS-027": "Pick up to 3. We ask them one at a time.",
  /** S028 NEW; P-TKS-01/2 */
  "TKS-028": (p: { athleteB: string }) => `You challenged, you pick. ${p.athleteB} can ask too.`,
  /** S029 CHANGED; replaces TK-W1; P-TKS-01/2, P-TKS-01/3, P-TKS-01/3b, P-TKS-01/3c, P-TKS-01/6 */
  "TKS-029": (p: { m: string }) => `${p.m} TO FIND A TIMEKEEPER`,
  /** S030 NEW; P-TKS-01/2, P-TKS-01/3, P-TKS-01/3b, P-TKS-01/3c, P-TKS-01/4, P-TKS-01/5 */
  "TKS-030": "YOUR WEIGHT",
  /** S032 NEW; P-TKS-01/2, P-TKS-01/3, P-TKS-01/3b, P-TKS-01/3c, P-TKS-01/4, P-TKS-01/5 */
  "TKS-032": "YOU CONFIRM IT WITH READY",
  /** S033 NEW; P-TKS-01/2, P-TKS-01/3, P-TKS-01/3b, P-TKS-01/3c, P-TKS-01/4, P-TKS-01/5, P-TKS-03/1, P-TKS-03/1b, P-TKS-03/1c, P-TKS-03/1d, P-TKS-03/2, P-TKS-03/3, P-TKS-03/4, P-TKS-03/5, P-TKS-03/5b, P-TKS-04/1, P-TKS-04/2 */
  "TKS-033": "Not my weight? Edit",
  /** S034 NEW; P-TKS-01/2, P-TKS-01/4 */
  "TKS-034": (p: { n: string; m: string; athleteB: string }) => `TIMED ${p.n} OF YOUR MATCHES · ${p.m} OF ${up(p.athleteB)}'S`,
  /** S037 NEW; P-TKS-01/2 */
  "TKS-037": "YOUR FRIEND",
  /** S038 NEW; P-TKS-01/2, P-TKS-01/6 */
  "TKS-038": "NOT NEARBY",
  /** S039 NEW; P-TKS-01/2 */
  "TKS-039": (p: { n: string; athleteB: string; k: string }) => `${p.n} OF YOUR 2 PICKS · ${up(p.athleteB)} CAN ADD ${p.k}`,
  /** S040 CHANGED; replaces TK-P7; P-TKS-01/2 */
  "TKS-040": (p: { timekeeper: string; n: string }) => `Ask ${p.timekeeper} + ${p.n}`,
  /** S041 NEW; P-TKS-01/2b, P-TKS-03/2c */
  "TKS-041": "Your weight for this match",
  /** S042 NEW; P-TKS-01/2b */
  "TKS-042": (p: { athleteB: string }) => `${p.athleteB} sees the new weight. It counts for this match only; your profile weight doesn't change.`,
  /** S043 NEW; P-TKS-01/2b */
  "TKS-043": "YOUR WEIGHT FOR THIS MATCH",
  /** S045 NEW; P-TKS-01/2b */
  "TKS-045": "BIG CHANGE",
  /** S046 NEW; P-TKS-01/2b */
  "TKS-046": (p: { from: string; to: string; d: string }) => `${p.from} to ${p.to} lbs: that's ${p.d} lbs less. Save?`,
  /** S047 NEW; P-TKS-01/2b */
  "TKS-047": (p: { w: string }) => `Save ${p.w} lbs`,
  /** S048 NEW; P-TKS-01/2b */
  "TKS-048": "Fix it",
  /** S049 NEW; P-TKS-01/3, P-TKS-01/3b, P-TKS-01/3c, P-TKS-01/5 */
  "TKS-049": "Asking one at a time",
  /** S050 NEW; P-TKS-01/3, P-TKS-01/3c */
  "TKS-050": "1:00 each. If they say no or don't answer, we ask the next one.",
  /** S051 NEW; P-TKS-01/3, P-TKS-01/3c */
  "TKS-051": "SEEN",
  /** S053 NEW; P-TKS-01/3, P-TKS-01/3c, P-TKS-01/4, P-TKS-01/5 */
  "TKS-053": "QUEUED",
  /** S055 NEW; P-TKS-01/3, P-TKS-01/3c, P-TKS-01/4, P-TKS-01/5 */
  "TKS-055": (p: { athleteB: string }) => `${up(p.athleteB)}'S PICK · SAME GYM`,
  /** S056 NEW; P-TKS-01/3 */
  "TKS-056": "WHILE YOU WAIT",
  /** S057 NEW; P-TKS-01/3 */
  "TKS-057": "Warm up. Lock your phone if you like: we'll buzz you when someone says yes.",
  /** S058 NEW; P-TKS-01/3b */
  "TKS-058": (p: { athleteA: string }) => `${p.athleteA} is picking a timekeeper. You can ask someone too.`,
  /** S060 NEW; P-TKS-01/3b */
  "TKS-060": (p: { a: string; b: string; n: string }) => `${p.a} said no. ${p.b} didn't answer. ${p.n} places free.`,
  /** S061 NEW; P-TKS-01/3b */
  "TKS-061": (p: { n: string; athleteA: string; m: string }) => `TIMED ${p.n} OF ${up(p.athleteA)}'S MATCHES · ${p.m} OF YOURS`,
  /** S062 NEW; P-TKS-01/3b */
  "TKS-062": "SAID NO",
  /** S063 NEW; P-TKS-01/3b */
  "TKS-063": "NO ANSWER",
  /** S064 NEW; P-TKS-01/3b */
  "TKS-064": "Ask again",
  /** S065 NEW; P-TKS-01/3b */
  "TKS-065": "YOUR PICK · SAME GYM",
  /** S066 NEW; P-TKS-01/3b, P-TKS-01/5 */
  "TKS-066": "SENT",
  /** S068 NEW; P-TKS-01/3b */
  "TKS-068": (p: { hereNow: string }) => `Add ${p.hereNow}`,
  /** S069 NEW; P-TKS-01/3c */
  "TKS-069": "Film your matches too",
  /** S070 NEW; P-TKS-01/3c */
  "TKS-070": "Set it up now while you wait, so your phone is ready to film at the face-off. We ask for the camera and mic once.",
  /** S071 NEW; P-TKS-01/3c */
  "TKS-071": "Set up filming",
  /** S074 CHANGED; replaces TK-P23; P-TKS-01/4 */
  "TKS-074": (p: { timekeeper: string }) => `${p.timekeeper} is timing`,
  /** S075 NEW; P-TKS-01/4 */
  "TKS-075": "Every match is filmed, so either of you can dispute the result.",
  /** S076 CHANGED; replaces TK-P19; P-TKS-01/4, P-TKS-03/5, P-TKS-03/5b, P-TKS-05/4 */
  "TKS-076": "Ask someone else instead",
  /** S077 NEW; P-TKS-01/4 */
  "TKS-077": "Next up",
  /** S078 NEW; P-TKS-01/4 */
  "TKS-078": (p: { bench: string; timekeeper: string }) => `${p.bench} is on standby until ${p.timekeeper} is ready.`,
  /** S079 NEW; P-TKS-01/4, P-TKS-02/2b */
  "TKS-079": "STANDBY",
  /** S080 NEW; P-TKS-01/4, P-TKS-02/3b */
  "TKS-080": "OPENING THE FACE-OFF",
  /** S081 CHANGED; replaces TK-P21; P-TKS-01/5 */
  "TKS-081": (p: { timekeeper: string; bench: string }) => `${p.timekeeper} can't film. We asked ${p.bench}.`,
  /** S082 NEW; P-TKS-01/5 */
  "TKS-082": "You both stay ready. Nothing to tap.",
  /** S084 NEW; P-TKS-01/6 */
  "TKS-084": "PULL TO REFRESH",
  /** S085 NEW; P-TKS-01/6 */
  "TKS-085": "SEARCH RESULTS",
  /** S087 NEW; P-TKS-01/6 */
  "TKS-087": "MEMBER",
  /** S088 NEW; P-TKS-01/6 */
  "TKS-088": "Nobody who timed for you is here.",
  /** S089 CHANGED; replaces TK-P13; P-TKS-01/6 */
  "TKS-089": "Nobody nearby is live right now.",
  /** S090 NEW; P-TKS-01/6 */
  "TKS-090": "Nobody here? When the clock runs out you can keep looking for 5 more minutes.",
  /** S091 NEW; P-TKS-01/6, P-TKS-03/2c */
  "TKS-091": "Leave match",
  /** S092 NEW; P-TKS-01/7 */
  "TKS-092": "0:00 TO FIND A TIMEKEEPER",
  /** S093 NEW; P-TKS-01/7 */
  "TKS-093": "No timekeeper yet",
  /** S094 NEW; P-TKS-01/7 */
  "TKS-094": "Keep looking for 5 more minutes, or cancel. A cancelled match won't count for either of you.",
  /** S095 NEW; P-TKS-01/7 */
  "TKS-095": "Keep looking (+5:00)",
  /** S096 NEW; P-TKS-01/7, P-TKS-04/8 */
  "TKS-096": "Cancel match",
  /** S097 NEW; P-TKS-02/1, P-TKS-02/2 */
  "TKS-097": (p: { athleteA: string }) => `${up(p.athleteA)} ASKED YOU`,
  /** S100 NEW; P-TKS-02/1, P-TKS-02/2 */
  "TKS-100": (p: { n: string }) => `${p.n} MIN MATCH`,
  /** S101 CHANGED; replaces TK-T2; P-TKS-02/1, P-TKS-02/2 */
  "TKS-101": "Film in portrait, run the clock, record the result. About 15 minutes, including the upload. Keep the app open until the upload finishes.",
  /** S106 NEW; P-TKS-02/1 */
  "TKS-106": "Accept and film",
  /** S107 NEW; P-TKS-02/1 */
  "TKS-107": "To timekeep, you need to allow this. Decline if you'd rather not.",
  /** S109 NEW; P-TKS-02/2b */
  "TKS-109": (p: { timekeeper: string }) => `${p.timekeeper} is timing. You're next if ${p.timekeeper} can't.`,
  /** S110 NEW; P-TKS-02/2c */
  "TKS-110": "Not needed this time",
  /** S111 NEW; P-TKS-02/2c */
  "TKS-111": "The athletes went with someone else. Thanks for being up for it. You're still live, so you can be asked for the next match.",
  /** S113 NEW; P-TKS-02/2d */
  "TKS-113": "You were away from ELO RATED for more than 30 s before the start, so we asked the next person. Nothing counts against you.",
  /** S114 NEW; P-TKS-02/2d, P-TKS-07/8b */
  "TKS-114": "Go live",
  /** S115 NEW; P-TKS-02/3, P-TKS-02/3b */
  "TKS-115": (p: { athleteA: string; athleteB: string }) => `YOU'RE TIMING ${up(p.athleteA)} VS ${up(p.athleteB)}`,
  /** S116 NEW; P-TKS-02/3 */
  "TKS-116": "Allow the camera and microphone so the match can start on time.",
  /** S117 NEW; P-TKS-02/3 */
  "TKS-117": "You film the match in portrait, with sound. Your phone asks twice now: camera, then microphone.",
  /** S118 NEW; P-TKS-02/3 */
  "TKS-118": "YOUR PHONE IS ASKING",
  /** S119 NEW; P-TKS-02/3b */
  "TKS-119": "Camera on. Microphone off.",
  /** S120 NEW; P-TKS-02/3b */
  "TKS-120": "You'll film without sound. Fine to start.",
  /** S121 NEW; P-TKS-02/3b */
  "TKS-121": "To film with sound next time, allow the microphone for ELO RATED in Settings after the match.",
  /** S122 NEW; P-TKS-02/4 */
  "TKS-122": (p: { m: string }) => `TIMEKEEPER REQUEST · ${p.m}`,
  /** S123 NEW; P-TKS-02/4 */
  "TKS-123": (p: { athleteA: string }) => `${p.athleteA} asked you to timekeep`,
  /** S124 NEW; P-TKS-02/4 */
  "TKS-124": "Open",
  /** S127 NEW; P-TKS-02/5 */
  "TKS-127": (p: { athleteA: string }) => `Accept and we ask ${p.athleteA}'s timekeeper pick straight away. You can add one too.`,
  /** S128 NEW; P-TKS-02/5 */
  "TKS-128": "Leave any time before the start; nothing counts.",
  /** S130 NEW; P-TKS-03/1, P-TKS-03/1b, P-TKS-03/1c, P-TKS-03/1d, P-TKS-03/2, P-TKS-03/3, P-TKS-03/4, P-TKS-03/5, P-TKS-03/5b, P-TKS-04/1, P-TKS-04/2, P-TKS-04/3, P-TKS-04/4, P-TKS-04/5, P-TKS-04/8, P-TKS-05/4 */
  "TKS-130": "FACE-OFF",
  /** S132 NEW; P-TKS-03/1, P-TKS-03/1b, P-TKS-03/1c, P-TKS-03/1d, P-TKS-03/2, P-TKS-03/3, P-TKS-03/4, P-TKS-03/5, P-TKS-03/5b, P-TKS-04/1, P-TKS-04/2, P-TKS-04/3, P-TKS-04/4, P-TKS-04/5, P-TKS-04/8, P-TKS-05/4 */
  "TKS-132": "OPPONENT",
  /** S133 NEW; P-TKS-03/1, P-TKS-03/1b, P-TKS-03/1c, P-TKS-03/1d, P-TKS-03/2, P-TKS-03/3, P-TKS-03/4, P-TKS-03/5, P-TKS-03/5b, P-TKS-04/1, P-TKS-04/2, P-TKS-04/3, P-TKS-04/4, P-TKS-04/5, P-TKS-05/4 */
  "TKS-133": "TIMED BY",
  /** S134 NEW; P-TKS-03/1, P-TKS-03/1b, P-TKS-03/1c, P-TKS-03/1d, P-TKS-03/2, P-TKS-03/3, P-TKS-03/4, P-TKS-03/5, P-TKS-03/5b, P-TKS-04/1, P-TKS-04/2, P-TKS-04/3, P-TKS-04/4, P-TKS-04/5, P-TKS-04/8, P-TKS-05/4 */
  "TKS-134": "THEIR STATED WEIGHT",
  /** S135 NEW; P-TKS-03/1, P-TKS-03/1b, P-TKS-03/1c, P-TKS-03/1d, P-TKS-03/2, P-TKS-03/3, P-TKS-03/5, P-TKS-03/5b */
  "TKS-135": (p: { athleteB: string; weightB: string }) => `${up(p.athleteB)} · ${p.weightB} LBS`,
  /** S136 NEW; P-TKS-03/1, P-TKS-03/1b, P-TKS-03/1c, P-TKS-03/1d, P-TKS-03/2, P-TKS-03/3, P-TKS-03/4, P-TKS-03/5, P-TKS-03/5b, P-TKS-04/1, P-TKS-04/2, P-TKS-04/3, P-TKS-04/4, P-TKS-05/4 */
  "TKS-136": "Opponent's weight looks off?",
  /** S138 NEW; P-TKS-03/1, P-TKS-03/1b, P-TKS-03/1c, P-TKS-03/4 */
  "TKS-138": "Film from your phone too",
  /** S139 NEW; P-TKS-03/1, P-TKS-03/4 */
  "TKS-139": "Prop your phone up, then tap Ready.",
  /** S141 NEW; P-TKS-03/1, P-TKS-03/1b, P-TKS-03/1c, P-TKS-03/1d */
  "TKS-141": (p: { timekeeper: string }) => `READY WHEN YOU ARE · ${up(p.timekeeper)} IS GETTING THE CAMERA UP`,
  /** S142 NEW; P-TKS-03/1, P-TKS-03/1b, P-TKS-03/1c, P-TKS-03/1d, P-TKS-03/4 */
  "TKS-142": (p: { weightA: string }) => `Ready at ${p.weightA} lbs`,
  /** S143 NEW; P-TKS-03/1b, P-TKS-03/1c */
  "TKS-143": "Two angles make a better highlight.",
  /** S144 NEW; P-TKS-03/1b */
  "TKS-144": "Turn it on and we ask for the camera and mic once.",
  /** S146 NEW; P-TKS-03/1d */
  "TKS-146": "YOUR PHONE ISN'T FILMING TODAY",
  /** S147 NEW; P-TKS-03/1d */
  "TKS-147": "You've hit today's upload limit. Your opponent's and the timekeeper's film still count.",
  /** S148 NEW; P-TKS-03/2 */
  "TKS-148": (p: { n: string }) => `${p.n} LBS UNDER PROFILE`,
  /** S149 NEW; P-TKS-03/2, P-TKS-03/3, P-TKS-03/5, P-TKS-03/5b, P-TKS-04/1, P-TKS-04/2, P-TKS-04/4, P-TKS-05/4 */
  "TKS-149": "YOUR PHONE FILMS THIS MATCH",
  /** S150 CHANGED; replaces capture copy: c:match-recorder-surface.tsx:137 "Preview only. Recording starts with the match."; P-TKS-03/2, P-TKS-03/3, P-TKS-03/5, P-TKS-03/5b, P-TKS-04/1, P-TKS-04/2, P-TKS-04/4, P-TKS-04/6, P-TKS-05/1, P-TKS-05/2, P-TKS-05/3, P-TKS-05/4, P-TKS-05/6 */
  "TKS-150": "Recording starts with the match.",
  /** S151 CHANGED; replaces SHIPPED_COPY.waitingFor; P-TKS-03/2, P-TKS-04/1, P-TKS-04/2, P-TKS-05/1 */
  "TKS-151": (p: { athleteB: string }) => `WAITING FOR ${up(p.athleteB)}`,
  /** S152 NEW; P-TKS-03/2, P-TKS-04/1, P-TKS-04/2 */
  "TKS-152": "Prop your phone up facing the mat.",
  /** S153 NEW; P-TKS-03/2c */
  "TKS-153": "WEIGHT LOCKED FOR THIS MATCH",
  /** S154 NEW; P-TKS-03/2c */
  "TKS-154": "You've changed your weight twice since Ready. That's the limit for one match.",
  /** S155 NEW; P-TKS-03/2c */
  "TKS-155": (p: { weightA: string }) => `If ${p.weightA} lbs is wrong, leave the match. Nothing counts before the start.`,
  /** S156 NEW; P-TKS-03/2c */
  "TKS-156": "Back to the face-off",
  /** S158 NEW; P-TKS-03/3 */
  "TKS-158": "The countdown starts on every phone.",
  /** S160 NEW; P-TKS-03/4 */
  "TKS-160": (p: { athleteB: string; lbs: string }) => `${p.athleteB} changed their weight to ${p.lbs} lbs. Check it, then tap Ready again.`,
  /** S161 NEW; P-TKS-03/4 */
  "TKS-161": "UPDATED",
  /** S162 NEW; P-TKS-03/4 */
  "TKS-162": "YOUR READY WAS CLEARED · TAP READY AGAIN",
  /** S163 NEW; P-TKS-03/5, P-TKS-05/4 */
  "TKS-163": "AWAY",
  /** S164 NEW; P-TKS-03/5, P-TKS-05/4 */
  "TKS-164": (p: { timekeeper: string; m: string }) => `WAITING FOR ${up(p.timekeeper)} · ${p.m} TO COME BACK`,
  /** S165 NEW; P-TKS-03/5, P-TKS-03/5b, P-TKS-05/4 */
  "TKS-165": "You stay ready.",
  /** S166 NEW; P-TKS-03/5b */
  "TKS-166": (p: { timekeeper: string }) => `${up(p.timekeeper)} CAN'T FILM YET · ASK SOMEONE ELSE`,
  /** S169 NEW; P-TKS-03/6, P-TKS-06/1, P-TKS-06/2, P-TKS-06/3, P-TKS-06/4, P-TKS-06/5, P-TKS-06/6, P-TKS-06/7, P-TKS-06/7b */
  "TKS-169": (p: { mm: string }) => `OF ${p.mm}`,
  /** S171 NEW; P-TKS-03/6 */
  "TKS-171": "THE MATCH STARTED. YOUR CHANGE DIDN'T SAVE.",
  /** S172 NEW; P-TKS-03/6 */
  "TKS-172": (p: { weightA: string; athleteB: string }) => `You're in at ${p.weightA} lbs, the weight ${p.athleteB} saw.`,
  /** S174 NEW; P-TKS-03/7 */
  "TKS-174": (p: { athleteA: string; athleteB: string }) => `${up(p.athleteA)} VS ${up(p.athleteB)}`,
  /** S176 NEW; P-TKS-03/7 */
  "TKS-176": "SET YOUR PHONE DOWN FACING THE MAT",
  /** S179 NEW; P-TKS-04/2 */
  "TKS-179": (p: { athleteB: string }) => `Question ${p.athleteB}'s weight?`,
  /** S180 NEW; P-TKS-04/2 */
  "TKS-180": (p: { athleteB: string; weightB: string }) => `${p.athleteB} stated ${p.weightB} lbs. They re-weigh once, then you decide. Nobody else rules on it.`,
  /** S181 NEW; P-TKS-04/2 */
  "TKS-181": "Ask them to re-weigh",
  /** S182 NEW; P-TKS-04/2 */
  "TKS-182": "Never mind",
  /** S183 NEW; P-TKS-04/2 */
  "TKS-183": "You get one flag this match.",
  /** S185 NEW; P-TKS-04/3 */
  "TKS-185": (p: { athleteA: string }) => `${p.athleteA} questioned your weight`,
  /** S186 NEW; P-TKS-04/3 */
  "TKS-186": (p: { athleteA: string }) => `Re-weigh once and enter it here, then ${p.athleteA} decides.`,
  /** S187 NEW; P-TKS-04/3 */
  "TKS-187": "Your weight now",
  /** S189 NEW; P-TKS-04/3 */
  "TKS-189": "Submit new weight",
  /** S190 NEW; P-TKS-04/3 */
  "TKS-190": (p: { w: string }) => `My weight is right: ${p.w} lbs`,
  /** S193 NEW; P-TKS-04/4 */
  "TKS-193": "YOU RE-WEIGHED",
  /** S194 NEW; P-TKS-04/4 */
  "TKS-194": (p: { athleteA: string }) => `${p.athleteA} is deciding.`,
  /** S195 NEW; P-TKS-04/4 */
  "TKS-195": "If they don't choose in 2:00, the match goes on at the weight you gave.",
  /** S196 NEW; P-TKS-04/5 */
  "TKS-196": "RE-WEIGHED",
  /** S197 NEW; P-TKS-04/5, P-TKS-04/8 */
  "TKS-197": "YOUR FLAG IS USED",
  /** S198 NEW; P-TKS-04/5 */
  "TKS-198": (p: { athleteB: string; w: string }) => `${p.athleteB} re-weighed: ${p.w} lbs`,
  /** S199 NEW; P-TKS-04/5 */
  "TKS-199": (p: { w: string }) => `WAS ${p.w} LBS`,
  /** S200 NEW; P-TKS-04/5 */
  "TKS-200": (p: { w: string }) => `NOW ${p.w} LBS`,
  /** S201 NEW; P-TKS-04/5 */
  "TKS-201": "Your call. No choice in 2:00 and the match goes on.",
  /** S202 NEW; P-TKS-04/5 */
  "TKS-202": "Weight's fine, continue",
  /** S203 NEW; P-TKS-04/5 */
  "TKS-203": "Still not right, cancel match",
  /** S205 NEW; P-TKS-04/6, P-TKS-05/1, P-TKS-05/3, P-TKS-05/6 */
  "TKS-205": "START WITHIN 10 MIN",
  /** S208 CHANGED; replaces TK-K9; P-TKS-04/6, P-TKS-05/1, P-TKS-05/2, P-TKS-05/3, P-TKS-05/6 */
  "TKS-208": "You always record",
  /** S209 NEW; P-TKS-04/6 */
  "TKS-209": "ON HOLD · WEIGHT CHECK",
  /** S211 NEW; P-TKS-04/6 */
  "TKS-211": "Nothing for you to do. Start unlocks when the check ends.",
  /** S215 NEW; P-TKS-04/7 */
  "TKS-215": (p: { athleteA: string }) => `${p.athleteA} cancelled after your re-weigh. This doesn't count against you.`,
  /** S216 NEW; P-TKS-04/7 */
  "TKS-216": "REASON",
  /** S217 NEW; P-TKS-04/7 */
  "TKS-217": "WEIGHT CHECK",
  /** S219 NEW; P-TKS-04/7 */
  "TKS-219": "NO CHANGE",
  /** S220 NEW; P-TKS-04/7 */
  "TKS-220": "VIDEO",
  /** S221 NEW; P-TKS-04/7 */
  "TKS-221": "NOT RECORDED",
  /** S223 NEW; P-TKS-04/8 */
  "TKS-223": (p: { athleteB: string }) => `${p.athleteB} didn't answer`,
  /** S224 NEW; P-TKS-04/8 */
  "TKS-224": (p: { w: string }) => `STATED ${p.w} LBS`,
  /** S225 NEW; P-TKS-04/8 */
  "TKS-225": "NO RE-WEIGH IN 2:00",
  /** S226 NEW; P-TKS-04/8 */
  "TKS-226": "Continue at the weight they stated, or cancel. No choice in 2:00 cancels the match; it counts against no one.",
  /** S227 NEW; P-TKS-04/8 */
  "TKS-227": (p: { w: string }) => `Continue at ${p.w} lbs`,
  /** S228 NEW; P-TKS-05/1, P-TKS-05/2, P-TKS-05/3, P-TKS-05/6 */
  "TKS-228": "Stay in the app. Away for more than 30 s, we ask someone else.",
  /** S230 NEW; P-TKS-05/2 */
  "TKS-230": (p: { athleteB: string; athleteA: string }) => `${up(p.athleteB)} UPDATED WEIGHT · ASK ${up(p.athleteA)} TO TAP READY`,
  /** S231 NEW; P-TKS-05/5 */
  "TKS-231": "YOU'RE NO LONGER TIMEKEEPING",
  /** S232 NEW; P-TKS-05/5 */
  "TKS-232": "Camera access is off, so you can't time this match.",
  /** S233 NEW; P-TKS-05/5 */
  "TKS-233": (p: { athleteA: string; athleteB: string }) => `We asked the next person in the queue. ${p.athleteA} and ${p.athleteB} stay ready. Nothing counts against you.`,
  /** S234 NEW; P-TKS-05/5 */
  "TKS-234": "To timekeep another match, allow the camera for ELO RATED in Settings.",
  /** S236 NEW; P-TKS-05/5 */
  "TKS-236": "Back to Home",
  /** S239 NEW; P-TKS-05/6 */
  "TKS-239": "ALLOW RECORDING TO START",
  /** S242 NEW; P-TKS-06/2 */
  "TKS-242": "PAUSED · SYNCING",
  /** S246 NEW; P-TKS-06/4 */
  "TKS-246": "NOT SYNCED · CHECK YOUR CONNECTION",
  /** S247 NEW; P-TKS-06/4 */
  "TKS-247": "The pause didn't reach the server. The clock is back on server time.",
  /** S248 NEW; P-TKS-06/5, P-TKS-06/6 */
  "TKS-248": "TIME UP",
  /** S250 NEW; P-TKS-06/5, P-TKS-06/6 */
  "TKS-250": "OPENING THE RESULT",
  /** S251 NEW; P-TKS-06/6 */
  "TKS-251": "PAUSE CAME AFTER TIME UP · NOT COUNTED",
  /** S252 NEW; P-TKS-06/6 */
  "TKS-252": "Time was already up on the server. Record the result next.",
  /** S255 NEW; P-TKS-07/1, P-TKS-07/2, P-TKS-07/3 */
  "TKS-255": "WHO WON?",
  /** S256 NEW; P-TKS-07/1, P-TKS-07/10, P-TKS-07/2, P-TKS-07/3 */
  "TKS-256": "SELECT IF WON",
  /** S258 NEW; P-TKS-07/1, P-TKS-07/10, P-TKS-07/3 */
  "TKS-258": "NO WINNER",
  /** S269 NEW; P-TKS-07/1, P-TKS-07/3 */
  "TKS-269": "Other finish",
  /** S272 NEW; P-TKS-07/1, P-TKS-07/3 */
  "TKS-272": (p: { name: string; finish: string }) => `Record ${p.name} win by ${p.finish}`,
  /** S273 CHANGED; replaces TK-R1; P-TKS-07/1, P-TKS-07/2, P-TKS-07/3 */
  "TKS-273": (p: { athleteA: string; athleteB: string }) => `You're recording for ${p.athleteA} and ${p.athleteB}.`,
  /** S274 NEW; P-TKS-07/2 */
  "TKS-274": "TIME UP · NO SUBMISSION",
  /** S276 NEW; P-TKS-07/2 */
  "TKS-276": "FULL TIME",
  /** S277 NEW; P-TKS-07/2 */
  "TKS-277": "Time ran out with no submission, so it's a draw. A win needs a submission: select a name only if someone tapped at the buzzer.",
  /** S278 NEW; P-TKS-07/2 */
  "TKS-278": "Record draw",
  /** S280 NEW; P-TKS-07/3 */
  "TKS-280": "Search all finishes",
  /** S281 NEW; P-TKS-07/3 */
  "TKS-281": "CHOKES",
  /** S286 NEW; P-TKS-07/3 */
  "TKS-286": "JOINT LOCKS",
  /** S291 NEW; P-TKS-07/3 */
  "TKS-291": "LEG LOCKS",
  /** S296 NEW; P-TKS-07/3 */
  "TKS-296": "OTHER",
  /** S313 NEW; P-TKS-07/4, P-TKS-07/5, P-TKS-07/6 */
  "TKS-313": (p: { time: string; day: string }) => `COUNTS NOW · OPEN TO DISPUTE UNTIL ${p.time} ${p.day}`,
  /** S317 NEW; P-TKS-07/5 */
  "TKS-317": "Wrong result? Dispute it and an admin reviews the film. Nothing else to do if it's right.",
  /** S318 NEW; P-TKS-07/6 */
  "TKS-318": (p: { athleteA: string }) => `CHALLENGED BY ${up(p.athleteA)} · DEFENDED`,
  /** S320 CHANGED; replaces TK-R2; P-TKS-07/10, P-TKS-07/7, P-TKS-07/8, P-TKS-07/8b, P-TKS-07/9 */
  "TKS-320": "Result recorded. Thanks for timing.",
  /** S322 NEW; P-TKS-07/10, P-TKS-07/7, P-TKS-07/8, P-TKS-07/8b, P-TKS-07/9 */
  "TKS-322": (p: { time: string }) => `You can fix it until ${p.time}.`,
  /** S324 NEW; P-TKS-07/10, P-TKS-07/7, P-TKS-07/8 */
  "TKS-324": (p: { pct: string }) => `KEEP ELO RATED OPEN · ${p.pct}%`,
  /** S325 NEW; P-TKS-07/10, P-TKS-07/7, P-TKS-07/8 */
  "TKS-325": "Your film is the one that settles disputes. We'll let you know when it's up.",
  /** S327 NEW; P-TKS-07/8 */
  "TKS-327": "Your film is still uploading",
  /** S328 NEW; P-TKS-07/8 */
  "TKS-328": "It keeps going after Done while ELO RATED is open. Locking your phone or switching apps pauses it until you come back.",
  /** S329 NEW; P-TKS-07/8 */
  "TKS-329": "Go to Home",
  /** S330 NEW; P-TKS-07/8 */
  "TKS-330": "Stay here",
  /** S331 NEW; P-TKS-07/8b */
  "TKS-331": "TIMED",
  /** S332 NEW; P-TKS-07/8b */
  "TKS-332": (p: { n: string }) => `${p.n} MATCHES`,
  /** S333 NEW; P-TKS-07/8b */
  "TKS-333": "YOUR FILM IS UP",
  /** S334 NEW; P-TKS-07/8b */
  "TKS-334": "It settles disputes and goes into the highlights.",
  /** S335 NEW; P-TKS-07/8b */
  "TKS-335": "Up for a match yourself?",
  /** S337 NEW; P-TKS-07/9 */
  "TKS-337": "Upload continues in the background. We'll let you know when it's up.",
  /** S338 CHANGED; replaces TK-ED2; P-TKS-07/10 */
  "TKS-338": (p: { athleteA: string; athleteB: string }) => `Fix the result. ${p.athleteA} and ${p.athleteB} are told.`,
  /** S339 NEW; P-TKS-07/10 */
  "TKS-339": (p: { deadline: string }) => `EDITS CLOSE ${p.deadline} · 30 MIN FROM YOUR FIRST RECORD`,
  /** S341 NEW; P-TKS-08/1 */
  "TKS-341": "Your reel is ready",
  /** S342 NEW; P-TKS-08/1 */
  "TKS-342": (p: { athleteB: string }) => `Your win over ${p.athleteB} is ready. Watch it.`,
  /** S347 NEW; P-TKS-08/3 */
  "TKS-347": "Add your Instagram to your reels",
  /** S348 NEW; P-TKS-08/3 */
  "TKS-348": "We show it under your reels and put it in your caption. Asked once; change it in Profile.",
  /** S349 NEW; P-TKS-08/3 */
  "TKS-349": "YOUR INSTAGRAM",
  /** S350 NEW; P-TKS-08/3 */
  "TKS-350": "Save and share",
  /** S351 NEW; P-TKS-08/3 */
  "TKS-351": "Share without it",
  /** S358 NEW; P-TKS-08/4 */
  "TKS-358": (p: { timekeeperHandle: string }) => `Filmed by ${p.timekeeperHandle}`,
  /** S363 NEW; P-TKS-08/6 */
  "TKS-363": "Your film is up",
  /** S364 NEW; P-TKS-08/6 */
  "TKS-364": (p: { athleteA: string }) => `Your film of ${p.athleteA}'s win is up.`,
  /** S366 NEW; P-TKS-08/7 */
  "TKS-366": "NOT IN FEEDS",
  /** S368 NEW; P-TKS-08/8 */
  "TKS-368": "TIMEKEEPING",
  /** S369 NEW; P-TKS-08/8 */
  "TKS-369": "Credit me on reels I film",
  /** S370 NEW; P-TKS-08/8 */
  "TKS-370": (p: { timekeeperHandle: string }) => `Filmed by ${p.timekeeperHandle} on the reel's last frame and in the athletes' caption.`,
  /** S371 NEW; P-TKS-08/8 */
  "TKS-371": "First look at winners' reels",
  /** S372 NEW; P-TKS-08/8 */
  "TKS-372": "A push when a reel from a match you timed is up.",
  /** variant 1 CHANGED; replaces TK-AR1; P-TKS-02/5; no pre-pick */
  "TKS-V01": "Accept, then one of you asks a timekeeper.",
  /** variant 2 NEW; P-TKS-02/2b; released standby toast title */
  "TKS-V02": "Not needed this time.",
  /** variant 3 NEW; P-TKS-02/2b; released standby toast */
  "TKS-V03": (p: { timekeeper: string }) => `${p.timekeeper} is timing this one. Thanks for being up for it.`,
  /** variant 4 NEW; P-TKS-02/2c; live going in (frames 2b, 2c) */
  "TKS-V04": "You're still live, so you can be asked for the next match.",
  /** variant 5 NEW; P-TKS-02/2d; camera_denied */
  "TKS-V05": "Camera access is off for ELO RATED, so we asked the next person.",
  /** variant 6 NEW; P-TKS-02/2d; seat_failed */
  "TKS-V06": "Your camera wasn't ready in time, so we asked the next person.",
  /** variant 7 NEW; P-TKS-02/2d; consent_refused */
  "TKS-V07": "Recording wasn't allowed, so we asked the next person.",
  /** variant 8 NEW; P-TKS-02/2d; live going in (PM-TKS-11 item 1, proposed join) */
  "TKS-V08": "Nothing counts against you, and you're still live.",
  /** variant 9 NEW; P-TKS-03/3; audio capability on and sound not muted (C7) */
  "TKS-V09": "LISTEN FOR THE BEEPS",
  /** variant 10 NEW; P-TKS-04/5; the flagged athlete kept the weight */
  "TKS-V10": (p: { athleteB: string; w: string }) => `${p.athleteB} kept ${p.w} lbs.`,
  /** variant 11 NEW; P-TKS-04/7; flagger phone */
  "TKS-V11": (p: { athleteB: string }) => `You cancelled after ${p.athleteB}'s re-weigh. No rating change.`,
  /** variant 12 NEW; P-TKS-04/7; timekeeper phone */
  "TKS-V12": "No contest: weight check. No rating change.",
  /** variant 16 NEW; P-TKS-06/1; speaker toggle accessibility label, audio capability only */
  "TKS-V16": "Match sounds on",
  /** variant 17 NEW; P-TKS-06/1; speaker toggle accessibility label, audio capability only */
  "TKS-V17": "Match sounds off",
  /** variant 23 NEW; P-TKS-04/7; flagged athlete phone, the flagged athlete kept the weight */
  "TKS-V23": (p: { athleteA: string }) => `${p.athleteA} cancelled after you kept your weight. This doesn't count against you.`,
  /** variant 24 NEW; P-TKS-04/7; flagger phone, the flagged athlete kept the weight */
  "TKS-V24": (p: { athleteB: string }) => `You cancelled after ${p.athleteB} kept their weight. No rating change.`,
  /** no-source 1 (PM-TKS-2 TA-S27; NOSRC); two-athlete at cap */
  "TKS-N01": "You've hit today's upload limit. The match still counts without your film.",
  /** no-source 2 (PM-TKS-2 TA-S30; NOSRC); flagged athlete after the lapse */
  "TKS-N02": (p: { flagger: string }) => `You didn't re-weigh in 2:00. ${p.flagger} decides now.`,
  /** no-source 3 (PM-TKS-2 TA-S31; NOSRC); neutral no_answer cancel */
  "TKS-N03": "No one decided after the weight check. This doesn't count against either of you.",
  /** no-source 5 (PM-TKS-10 item 1; NOSRC); big change upward */
  "TKS-N05": (p: { from: string; to: string; d: string }) => `${p.from} to ${p.to} lbs: that's ${p.d} lbs more. Save?`,
  /** no-source 6 (PM-TKS-10 item 2 (TA-S42); NOSRC); second athlete while a flag is open */
  "TKS-N06": "One weight check at a time.",
  /** no-source 7 (PM-TKS-10 item 3 (TA-S39); NOSRC); soft limit card */
  "TKS-N07": "You can't cancel on a flag this week: you cancelled after 2 flags in the last 7 days.",
  /** no-source 9 (PM-TKS-11 item 2; NOSRC); Profile row; accessibility "Timed {n} matches" */
  "TKS-N09": { title: "TIMED", body: (p: { n: string }) => `${p.n} MATCHES` },
  /** no-source 10 (PM-TKS-11 item 3; NOSRC); update_required */
  "TKS-N10": { title: "Update ELO RATED to timekeep", body: "This version can't timekeep. Update the app, then you can be asked again." },
  /** no-source 11 (PM-TKS-11 item 4; NOSRC); jits-o47s.30 */
  "TKS-N11": { endFailed: { title: "Couldn't end the match", description: CHECK_CONNECTION }, leaveFailed: { title: "Couldn't leave", description: CHECK_CONNECTION } },
  /** no-source 12 (PM-TKS-20; NOSRC); push to both athletes when the queue empties (no push per decline or lapse while names remain) */
  "TKS-N12": "Nobody you asked can time. Pick someone else.",
  /** no-source 13 (PM-TKS-23 (TK-K14); NOSRC); TK-K14 body, Leave before Start */
  "TKS-N13": (p: { athleteA: string; athleteB: string }) => `${p.athleteA} and ${p.athleteB} stay ready while we find someone else.`,
  /** no-source 14 (PM-TKS-23 (TK-ED4); NOSRC); TK-ED4 description after an edit */
  "TKS-N14": (p: { athleteA: string; athleteB: string }) => `${p.athleteA} and ${p.athleteB} are told and can still dispute it.`,
  /** no-source 15 (PM-TKS-23 (TK-RC3); NOSRC); TK-RC3 description on the athletes' phones */
  "TKS-N15": (p: { timekeeper: string }) => `${p.timekeeper} corrected the result. You can still dispute it.`,
  /** no-source 16 (PM-TKS-40 (flagger); NOSRC); flagger cancels on the no-answer card (two-athlete); layout as P-TKS-04/7 */
  "TKS-N16": (p: { athleteB: string }) => `You cancelled after ${p.athleteB} didn't answer. No rating change.`,
  /** no-source 17 (PM-TKS-40 (flagged); NOSRC); the flagged athlete, same case; layout as P-TKS-04/7 */
  "TKS-N17": (p: { athleteA: string }) => `${p.athleteA} cancelled after you didn't answer the weight check. This doesn't count against you.`,
  /** no-source 18 (SLICE-A request 3; Foundation merge window 2026-12-05 (copy owner); NOSRC); the asked person's Decline confirm within 2 s (P-TKS-02 frame 2 note, BRIEF line 40) */
  "TKS-N18": "Decline?",
  /** no-source 19 (SLICE-A request 3; Foundation merge window 2026-12-05 (copy owner); NOSRC); a released or ended seat when the person was not live going in */
  "TKS-N19": "Nothing counts against you.",
  /** no-source 20 (SLICE-A request 3; Foundation merge window 2026-12-05 (copy owner); NOSRC); TK-K17 second line, seat end reason away_prestart */
  "TKS-N20": "You were away from ELO RATED for more than 30 s before the start, so we asked the next person.",
  /** no-source 21 (SLICE-A request 3; Foundation merge window 2026-12-05 (copy owner); NOSRC); released standby toast body, swapped or reask without a name */
  "TKS-N21": "The athletes went with someone else. Thanks for being up for it.",
  /** no-source 22 (SLICE-A request 3; Foundation merge window 2026-12-05 (copy owner); NOSRC); released standby toast body when the seated timekeeper's name is unknown (fallback of variant 3) */
  "TKS-N22": "Someone else is timing this one. Thanks for being up for it.",
  /** no-source 23 (SLICE-A request 3; Foundation merge window 2026-12-05 (copy owner); NOSRC); accessibility label of any finder row's queue button */
  "TKS-N23": (p: { name: string }) => `Queue ${p.name}`,
  /** no-source 24 (SLICE-A request 3; Foundation merge window 2026-12-05 (copy owner); NOSRC); finder row pick tag without the same-gym part */
  "TKS-N24": "YOUR PICK",
  /** no-source 25 (SLICE-A request 3; Foundation merge window 2026-12-05 (copy owner); NOSRC); finder row pick tag without the same-gym part */
  "TKS-N25": (p: { athleteB: string }) => `${up(p.athleteB)}'S PICK`,
  /** no-source 26 (SLICE-A request 3; Foundation merge window 2026-12-05 (copy owner); NOSRC); variant of TKS-060 when only a no came back */
  "TKS-N26": (p: { a: string; n: string }) => `${p.a} said no. ${p.n} places free.`,
  /** no-source 27 (SLICE-A request 3; Foundation merge window 2026-12-05 (copy owner); NOSRC); variant of TKS-060 when only a lapse came back */
  "TKS-N27": (p: { b: string; n: string }) => `${p.b} didn't answer. ${p.n} places free.`,
  /** no-source 28 (SLICE-A request 3; Foundation merge window 2026-12-05 (copy owner); NOSRC); accessibility label of Home's Go live button, distinct from the Arena toggle's "Go live" the harness taps */
  "TKS-N28": "Go live from Home",
  /** no-source 29 (SLICE-D request 9; Foundation merge window 2026-12-05 (copy owner); NOSRC); accessibility label of Profile's TIMED / {n} MATCHES row */
  "TKS-N29": (p: { n: string }) => `Timed ${p.n} matches`,
  /** no-source 30 (SLICE-D request 9 (admin); Foundation merge window 2026-12-05 (copy owner); NOSRC); Admin hub row */
  "TKS-N30": "REPEAT FLAGGERS",
  /** no-source 31 (SLICE-D request 9 (admin); Foundation merge window 2026-12-05 (copy owner); NOSRC); Admin > Repeat flaggers title */
  "TKS-N31": "Repeat flaggers",
  /** no-source 32 (SLICE-D request 9 (admin); Foundation merge window 2026-12-05 (copy owner); NOSRC); Admin > Repeat flaggers intro */
  "TKS-N32": "Athletes who cancelled a match after a weight flag 2 or more times in the last 7 days. Their flag cancels are limited for 7 days after the second; nothing else changes.",
  /** no-source 33 (SLICE-D request 9 (admin); Foundation merge window 2026-12-05 (copy owner); NOSRC); Admin > Repeat flaggers empty state */
  "TKS-N33": "No repeat flaggers in the last 7 days.",
  /** no-source 34 (SLICE-D request 9 (admin); Foundation merge window 2026-12-05 (copy owner); NOSRC); Admin > Repeat flaggers failed read */
  "TKS-N34": "Couldn't load repeat flaggers. Try again.",
  /** no-source 35 (SLICE-D request 9 (admin); Foundation merge window 2026-12-05 (copy owner); NOSRC); Admin > Repeat flaggers on a backend without the RPC */
  "TKS-N35": "This needs the latest backend. The repeat-flagger list isn't available on this server yet.",
  /** no-source 36 (SLICE-D request 9 (admin); Foundation merge window 2026-12-05 (copy owner); NOSRC); Admin > Repeat flaggers row with no display name */
  "TKS-N36": "Unknown athlete",
  /** no-source 37 (SLICE-D request 9 (admin); Foundation merge window 2026-12-05 (copy owner); NOSRC); Admin > Repeat flaggers row accessibility label */
  "TKS-N37": (p: { name: string }) => `Open ${p.name}'s profile`,
  /** no-source 38 (SLICE-D request 9 (admin); Foundation merge window 2026-12-05 (copy owner); NOSRC); Admin > Repeat flaggers row count line */
  "TKS-N38": (p: { n: string }) => `${p.n} FLAG CANCELS · 7D`,
  /** no-source 39 (SLICE-D request 9 (admin); Foundation merge window 2026-12-05 (copy owner); NOSRC); Admin > Repeat flaggers row, the last cancel (relative date) */
  "TKS-N39": (p: { when: string }) => `Last cancel ${p.when}`,
  /** no-source 40 (SLICE-D request 9 (admin); Foundation merge window 2026-12-05 (copy owner); NOSRC); Admin > Repeat flaggers row while the soft limit holds (short local date) */
  "TKS-N40": (p: { date: string }) => `LIMITED UNTIL ${p.date}`,
  /** no-source 41 (SLICE-D request 9 (admin); Foundation merge window 2026-12-05 (copy owner); NOSRC); Admin > Repeat flaggers retry button (the shipped admin list's word) */
  "TKS-N41": "Retry",
  /** no-source 42 (SLICE-D request 9 (admin); Foundation merge window 2026-12-05 (copy owner); NOSRC); Admin > Repeat flaggers refresh button (the shipped admin list's word) */
  "TKS-N42": "Refresh",
  /** no-source 43 (SLICE-B R-B4 (slice B D-8); Foundation merge window 2026-12-05 (copy owner); NOSRC); failure toast title of an own-weight press the screen cannot explain (ready, re-weigh, flag, answer, decide), over SHIPPED_COPY.checkConnection */
  "TKS-N43": "Couldn't save that",
  /** no-source 44 (SLICE-B R-B4 (TA-S28); Foundation merge window 2026-12-05 (copy owner); NOSRC); the own-weight edit sheet's button from the face-off (P-TKS-03 frame 1 note) */
  "TKS-N44": "Save and ready",
  /** no-source 45 (PM-TKS-88 (edit toast, no name); NOSRC); athletes' toast after a timekeeper edit when the timekeeper name is unknown (replaces the retired TK-RC2 fallback; with a name, TKS-N15) */
  "TKS-N45": { title: "Result changed", body: "The result was corrected. You can still dispute it." },
  /** no-source 46 (PM-TKS-88 (finder chip spoken label); NOSRC); accessibility label of the finder deadline chip (TKS-029); {spoken} uses the shipped duration formatter that TK-W1.a11y uses */
  "TKS-N46": (p: { spoken: string }) => `${p.spoken} to find a timekeeper`,
  /** no-source 47 (PM-TKS-88 (own-weight, seat ready, me not ready); NOSRC); athlete status line in timekeeper mode when the seat is READY and I am not ready (replaces retired TK-F6); mirrors P-TKS-03/1 "READY WHEN YOU ARE · J. CRUZ IS GETTING THE CAMERA UP" */
  "TKS-N47": (p: { timekeeper: string }) => `READY WHEN YOU ARE · ${up(p.timekeeper)} IS READY`,
  /** no-source 48 (PM-TKS-88 (dispute met an edit); NOSRC); timekeeper-mode dispute refused RESULT_CHANGED (use-dispute-submit); TK-RC4 asked to confirm, which D-8 removed */
  "TKS-N48": { title: "The result just changed", body: "Check the new result before you dispute it." },
  /** aria-label first on P-TKS-01/1 */
  "TKS-A001": "Back to the Arena",
  /** aria-label first on P-TKS-01/1 */
  "TKS-A002": (p: { athleteA: string; athleteB: string }) => `${p.athleteA} versus ${p.athleteB}`,
  /** placeholder first on P-TKS-01/1 */
  "TKS-A003": "Search by name (3+ letters)",
  /** aria-label first on P-TKS-01/1 */
  "TKS-A004": (p: { timekeeper: string }) => `Queue ${p.timekeeper}`,
  /** aria-label first on P-TKS-01/1 */
  "TKS-A005": (p: { hereNow: string }) => `Queue ${p.hereNow}`,
  /** aria-label first on P-TKS-01/1 */
  "TKS-A006": (p: { bench: string }) => `Queue ${p.bench}`,
  /** aria-label first on P-TKS-01/2 */
  "TKS-A007": "Cancel match",
  /** aria-label first on P-TKS-01/2 */
  "TKS-A008": "Your weight",
  /** aria-label first on P-TKS-01/2 */
  "TKS-A009": "Edit your weight for this match",
  /** aria-label first on P-TKS-01/2; placeholderTemplate (PM-TKS-88), board sample "Queue P. Shah" */
  "TKS-A010": (p: { name: string }) => `Queue ${p.name}`,
  /** aria-label first on P-TKS-01/2b */
  "TKS-A011": "Your weight for this match",
  /** aria-label first on P-TKS-01/2b */
  "TKS-A012": "Your weight for this match, in pounds",
  /** aria-label first on P-TKS-01/3 */
  "TKS-A014": "Timekeeper queue",
  /** aria-label first on P-TKS-01/3b */
  "TKS-A015": (p: { bench: string }) => `Ask ${p.bench} again`,
  /** aria-label first on P-TKS-01/3c */
  "TKS-A016": "Film your matches too",
  /** aria-label first on P-TKS-01/3c */
  "TKS-A017": "Not now, set up filming later",
  /** aria-label first on P-TKS-01/4 */
  "TKS-A018": (p: { timekeeper: string }) => `Ask someone else instead of ${p.timekeeper}`,
  /** aria-label first on P-TKS-01/6; placeholderTemplate (PM-TKS-88), board sample "Queue A. Silva" */
  "TKS-A020": (p: { name: string }) => `Queue ${p.name}`,
  /** aria-label first on P-TKS-01/7 */
  "TKS-A021": "No timekeeper yet",
  /** aria-label first on P-TKS-02/1 */
  "TKS-A022": "Timekeep this match?",
  /** aria-label first on P-TKS-02/1; placeholderTemplate (PM-TKS-88), board sample "0 minute 52 seconds to answer" */
  "TKS-A023": (p: { spoken: string }) => `${p.spoken} to answer`,
  /** aria-label first on P-TKS-02/1 */
  "TKS-A024": "Decline timekeeping",
  /** aria-label first on P-TKS-02/2; placeholderTemplate (PM-TKS-88), board sample "0 minute 41 seconds to answer" */
  "TKS-A025": (p: { spoken: string }) => `${p.spoken} to answer`,
  /** aria-label first on P-TKS-02/2b; placeholderTemplate (PM-TKS-88), board sample "Your rating 1482" */
  "TKS-A026": (p: { n: string }) => `Your rating ${p.n}`,
  /** aria-label first on P-TKS-02/2b */
  "TKS-A027": "Notifications",
  /** aria-label first on P-TKS-02/2b */
  "TKS-A028": "Timekeeper request",
  /** aria-label first on P-TKS-02/2b */
  "TKS-A029": "Leave the standby",
  /** aria-label first on P-TKS-02/2d */
  "TKS-A030": "Live status: offline. Go live",
  /** aria-label first on P-TKS-02/3 */
  "TKS-A031": "Stop timekeeping",
  /** aria-label first on P-TKS-02/4 */
  "TKS-A032": "Open the timekeeper request",
  /** aria-label first on P-TKS-02/5 */
  "TKS-A033": "Incoming challenge",
  /** aria-label first on P-TKS-03/1 */
  "TKS-A034": (p: { timekeeper: string }) => `Timed by ${p.timekeeper}, not ready`,
  /** aria-label first on P-TKS-03/1 */
  "TKS-A035": "Opponent weight",
  /** aria-label first on P-TKS-03/1 */
  "TKS-A036": "Question the opponent's weight",
  /** aria-label first on P-TKS-03/1 */
  "TKS-A037": "Film from your phone too",
  /** aria-label first on P-TKS-03/1 */
  "TKS-A038": "Your camera preview",
  /** aria-label first on P-TKS-03/1d */
  "TKS-A039": "Film from your phone too, off: upload limit",
  /** aria-label first on P-TKS-03/2 */
  "TKS-A040": (p: { timekeeper: string }) => `Timed by ${p.timekeeper}, ready`,
  /** aria-label first on P-TKS-03/2 */
  "TKS-A041": "Film from your phone too, on",
  /** aria-label first on P-TKS-03/5 */
  "TKS-A042": (p: { timekeeper: string }) => `Timed by ${p.timekeeper}, away`,
  /** aria-label first on P-TKS-03/6; placeholderTemplate (PM-TKS-88), board sample "Recording, 00:03" */
  "TKS-A043": (p: { mm: string }) => `Recording, ${p.mm}`,
  /** aria-label first on P-TKS-03/7; placeholderTemplate (PM-TKS-88), board sample "Match starts in 7 seconds" */
  "TKS-A044": (p: { n: string }) => `Match starts in ${p.n}`,
  /** aria-label first on P-TKS-04/1 */
  "TKS-A045": "Leave",
  /** aria-label first on P-TKS-04/2 */
  "TKS-A046": (p: { athleteB: string }) => `Question ${p.athleteB}'s weight?`,
  /** aria-label first on P-TKS-04/3 */
  "TKS-A047": (p: { athleteB: string; athleteA: string }) => `${p.athleteB} versus ${p.athleteA}`,
  /** aria-label first on P-TKS-04/3 */
  "TKS-A048": "Your weight in pounds",
  /** aria-label first on P-TKS-04/6 */
  "TKS-A050": "Camera preview",
  /** aria-label first on P-TKS-04/6 */
  "TKS-A051": "Recording with the wide lens",
  /** aria-label first on P-TKS-05/4 */
  "TKS-A052": "Ask someone else instead",
  /** aria-label first on P-TKS-06/1; placeholderTemplate (PM-TKS-88), board sample "Recording, 02:46" */
  "TKS-A053": (p: { mm: string }) => `Recording, ${p.mm}`,
  /** aria-label first on P-TKS-06/1 */
  "TKS-A054": "Match sounds, on",
  /** aria-label first on P-TKS-06/1 */
  "TKS-A055": "Hold to end the match",
  /** aria-label first on P-TKS-06/2; placeholderTemplate (PM-TKS-88), board sample "Recording, 02:47" */
  "TKS-A056": (p: { mm: string }) => `Recording, ${p.mm}`,
  /** aria-label first on P-TKS-06/3; placeholderTemplate (PM-TKS-88), board sample "Recording, 02:58" */
  "TKS-A057": (p: { mm: string }) => `Recording, ${p.mm}`,
  /** aria-label first on P-TKS-06/4; placeholderTemplate (PM-TKS-88), board sample "Recording, 02:52" */
  "TKS-A058": (p: { mm: string }) => `Recording, ${p.mm}`,
  /** aria-label first on P-TKS-06/5; placeholderTemplate (PM-TKS-88), board sample "Recording, 06:00" */
  "TKS-A059": (p: { mm: string }) => `Recording, ${p.mm}`,
  /** aria-label first on P-TKS-06/5 */
  "TKS-A060": "Time up",
  /** aria-label first on P-TKS-07/1 */
  "TKS-A061": "Other finish, search the full list",
  /** aria-label first on P-TKS-07/1 */
  "TKS-A062": "Edit finish time",
  /** aria-label first on P-TKS-07/3 */
  "TKS-A063": "Other finish",
  /** aria-label first on P-TKS-07/4; placeholderTemplate (PM-TKS-88), board sample "Rating 1526" */
  "TKS-A064": (p: { n: string }) => `Rating ${p.n}`,
  /** aria-label first on P-TKS-07/4 */
  "TKS-A065": "Film",
  /** aria-label first on P-TKS-07/4 */
  "TKS-A066": "Your angle, uploading",
  /** aria-label first on P-TKS-07/4 */
  "TKS-A067": (p: { athleteB: string }) => `${p.athleteB}'s angle, uploading`,
  /** aria-label first on P-TKS-07/4 */
  "TKS-A068": (p: { timekeeper: string }) => `${p.timekeeper}'s angle, uploading`,
  /** aria-label first on P-TKS-07/4 */
  "TKS-A069": "Dispute window",
  /** aria-label first on P-TKS-07/5; placeholderTemplate (PM-TKS-88), board sample "Rating 1478" */
  "TKS-A070": (p: { n: string }) => `Rating ${p.n}`,
  /** aria-label first on P-TKS-07/5 */
  "TKS-A071": (p: { athleteA: string }) => `${p.athleteA}'s angle, uploading`,
  /** aria-label first on P-TKS-07/6; placeholderTemplate (PM-TKS-88), board sample "Rating 1505" */
  "TKS-A072": (p: { n: string }) => `Rating ${p.n}`,
  /** aria-label first on P-TKS-07/8 */
  "TKS-A073": "Your film is still uploading",
  /** aria-label first on P-TKS-07/10 */
  "TKS-A074": "Edit result",
  /** aria-label first on P-TKS-08/2 */
  "TKS-A075": "Close",
  /** aria-label first on P-TKS-08/2 */
  "TKS-A076": "Mute",
  /** aria-label first on P-TKS-08/2 */
  "TKS-A077": "Save",
  /** aria-label first on P-TKS-08/2 */
  "TKS-A078": "Improve",
  /** aria-label first on P-TKS-08/3 */
  "TKS-A079": "Add your Instagram",
  /** aria-label first on P-TKS-08/3 */
  "TKS-A080": "Your Instagram handle",
  /** value first on P-TKS-08/3; placeholderTemplate (PM-TKS-88), board sample "@mreyes.bjj" */
  "TKS-A081": (p: { handle: string }) => `@${p.handle}`,
  /** aria-label first on P-TKS-08/4 */
  "TKS-A082": "Share your highlight",
  /** aria-label first on P-TKS-08/7 */
  "TKS-A083": "Share",
} as const;
