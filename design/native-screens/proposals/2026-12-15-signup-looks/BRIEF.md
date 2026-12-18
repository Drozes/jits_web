# ELO RATED signup: 6 complete fresh looks (2026-12-15)

Owner ask: "Make a NEW artifact with 6 complete fresh looks" for the signup flow. This is a new,
separate Claude Design canvas, "ELO RATED Signup: 6 Fresh Looks"
(https://claude.ai/artifact/Aux71kAmKCoct6s9oq1mEA, slug 5046e200-ad1c-438c-b6d6-b76dc1ea58eb).
It is NOT the main "ELO RATED Native Screens" canvas: never write there.

Context: DEC13-BRIEF.md in this folder (problems with today's flow, the legal consent research, the
Row F profile photo addendum). The Dec 13 options were structural; this round is about LOOK and FEEL:
six distinct, complete art directions, each drawn as the whole signup flow, so the owner can pick a
direction. Each look should feel like a different, confident product, not a palette swap.

## Fixed in every look (content and rules that do not change)

- ELO RATED is a jiu-jitsu (BJJ) app: athletes get an Elo rating from ranked matches, recorded on
  video, with highlight reels. Tagline in the app today: "What's your number?"
- The wordmark is the text "ELO RATED" (Bebas Neue in the current app). Keep it recognisable; a look
  may set it in its own way but must keep the words.
- Signal Red #E63946 stays the colour of the single primary action on each screen (one red button
  per screen). Everything else (grounds, type, accents, layout, motion ideas) is free. Light looks
  are allowed.
- Phone frames 390 x 844, iOS. A status bar and home indicator are fine (keep them minimal).
  Primary CTA pinned at the bottom on every screen. Touch targets 44 px or more. Text 10 px minimum
  and 4.5:1 contrast. No drop-shadow-heavy "AI trope" looks, no gradient washes, no emoji.
- Flow, the same 7 boards per look (step counting is the look's own, but consistent):
  - `Lx-00-Cover`: a 640 px wide card (not a phone): look name, one-line idea, why it fits ELO RATED,
    palette swatches with hex, type specimen (font names), 3 to 5 principles, and a small strip
    of the flow.
  - `Lx-01-Welcome`: first screen + account: "Continue with Apple", "Continue with Google", email
    option, "Already have an account? Sign in". Value up front (what you get: your number).
  - `Lx-02-Agreement`: consent. MUST show, visibly on screen (not behind a link): the waiver line
    verbatim: "Jiu-jitsu is a contact sport and you can get hurt. You accept that risk and release
    other athletes and ELO RATED from claims, including for negligence. Read Section 5." with
    "Section 5" as a link; two UNTICKED boxes: "I agree to the Terms of Service and Privacy Policy"
    (both names as links) and "I accept the injury waiver and release (Section 5)"; CTA
    "Agree and continue" in its dimmed/disabled look until ticked. Small "We save the version you
    accept and the time."
  - `Lx-03-You`: profile photo + name + date of birth. Google signup example: photo preset from
    Google ("From your Google account", Change photo, Remove), first/last name prefilled
    (Alex Moreau), date of birth (Mar 14, 1996), helper "You must be at least 18 to compete."
    The photo stand-in is a neutral portrait drawn with CSS/SVG shapes only (no img, no URL, no real
    likeness). Avatar shape is the look's own call.
  - `Lx-04-Your-Game`: gender (Male / Female, "Used for competition brackets."), weight in lbs
    ("165", "Used for weight class matching."), optional Instagram "@alexmoreau". Draw it with the
    number keyboard up for weight and the CTA riding above the keyboard.
  - `Lx-05-Gym`: where you train: "Use my location" to fill the city (Toronto, ON), home gym picked
    "Toronto BJJ Academy", "Free agent (no gym)" available, unlisted gyms can be added.
  - `Lx-06-Youre-In`: done + notifications priming before the iOS prompt: headline about their
    starting number (new athletes start at 1500), "Get told when someone challenges you" with
    "Turn on notifications" (red) and "Not now".
- Sample data: Alex Moreau, alex@example.com, Mar 14 1996, 165 lbs, Toronto ON, Toronto BJJ Academy.
  Age 18 everywhere. No invented stats beyond these (starting rating 1500 is real).
- No em dashes or en dashes anywhere in visible text (use commas, colons, periods).

## The six looks (one per row)

- **L1 "Fight Night"**: fight-poster energy. Huge condensed display type (Bebas Neue / Anton),
  stacked headlines, black ground, Signal Red, off-white, hard rules and numbers as graphics; each
  step titled like a card on a fight bill ("Round 1 of 5"). Loud, confident.
- **L2 "Broadcast"**: live sports TV graphics. Scoreboard bars, lower-thirds, mono data
  (JetBrains Mono / IBM Plex Mono), a ticking rating readout that builds as you fill in the profile
  (your "athlete card" assembles step by step at the top). Dark navy-black ground, cool greys,
  red only for the action.
- **L3 "Mat Room"**: warm and tactile. Light warm ground (canvas/paper tones), the feel of a gym
  whiteboard and tape; a humane serif or grotesk (e.g. Fraunces headings + Inter body, or
  Space Grotesk), generous spacing, friendly coach voice in the copy. The calm, welcoming option.
- **L4 "Clean Light"**: Apple-grade minimal in light mode. White ground, near-black ink, one
  question per screen feel, very large titles, lots of air, thin hairlines, SF-like Inter. Red only
  on the CTA. The most "native iOS" option.
- **L5 "Belt Up"**: progression as a BJJ belt. A belt graphic runs across the top and gains a stripe
  per completed step (4 stripes, then the "You're in" screen ties it off). Dark charcoal ground,
  belt black/white with stripe tape; DM Sans / Archivo. Ties signup to the sport's ritual.
- **L6 "Corner Coach"**: conversational. A coach (the ELO RATED corner, not a human likeness: a
  monogram badge) asks one thing at a time in message bubbles; the athlete answers with chips,
  inline inputs and cards that slide into the thread; consent arrives as a clear card in the
  thread with the waiver line and both boxes. Dark ground, chat layout, Inter.

## Output format (Claude Design canvas files)

Write ONLY under `project/` in this folder. One file per board, flat names (no subfolders):
`project/L1-00-Cover.dc.html` ... `project/L6-06-Youre-In.dc.html`. Do NOT write canvas.json or
Main.dc.html; the main session assembles the index. Each board file follows the Design type's format
exactly (read it with the claude-artifacts MCP `describe_type`, slug
`bcd2878f-a88d-4094-a616-8e39d8a5fd8a`, file `artifact-type/reference/format.md`, and the
instructions without `file`; if you cannot call it, follow the skeleton below):

```html
<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>L1 Welcome</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=...&display=swap">
<style>
body{margin:0}
a{color:#E8EDF2}a:hover{color:#ffffff}
</style>
</helmet>
<div style="width: 390px; height: 844px; ...">...</div>
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{"$preview":{"width":390,"height":844}}'>
class Component extends DCLogic {
renderVals() { return {}; }
}
</script>
</body>
</html>
```

Rules that fail silently: keep `<script src="./support.js"></script>` exactly; root fixed at the
board's w x h and `$preview` equal to it; close every element, quote every attribute; inline styles
for static colours; all UI is markup (no script-built DOM, no innerHTML); `{{holes}}` only for
renderVals values (prefer none: copy is literal markup); no network except a Google Fonts css2
link; icons as inline stroke SVG; no iframe/object/embed/img with external URLs; real `<button>`,
`<a href>`, `<input>` + `<label>` even in static mocks; `aria-hidden="true"` on decorative SVG.
Keep each board's markup lean (about 12,000 characters). The cover card is 640 wide; its height is
your call (record it).

Deliverables per builder: the 14 board files for your two looks, a `SIZES-<looks>.json` listing each
file with w and h, and a short `NOTES-<looks>.md` (fonts used, anything invented, open issues).
Render-check every board in headless Chrome (a small script that loads the file, replacing the
support.js tag is fine for the check) and look at the screenshots: nothing clipped, nothing
overlapping, keyboard boards correct, the CTA visible. Put screenshots in
/private/tmp/claude-501/s/069055864610/scratchpad/looks-shots/.
