# SearchSelect

SearchSelect is the search-to-pick field: a FormField-shaped trigger that opens a full-screen pane with a search input, sectioned result rows (with a selected check and optional tags) and pinned rows that keep the picker from dead-ending; the gym picker is its main use, and the card also shows the Rankings gym row those gyms land in.

## What it is

- **Trigger:** a closed field that shows the picked label or a placeholder, with a trailing `⌕`.
- **Pane:** a transparent full-screen Modal over `void` (top padding = the safe-area inset). Header with the title and Done, a search input with a clear button, then a list of options grouped under section headers, then pinned rows.
- **GymPicker** wraps it for Home Gym (profile setup and edit): server-ranked gyms under "In your city · {City, Region}", "Nearby" and "Other cities", each with its city line and "NOT LISTED YET" on unlisted gyms; pinned rows `Use "{typed}" as a new gym`, the inviter's gym, and "Free agent (no gym)".

Other callers: city autocomplete, opponent and submission pickers in result entry, the new gym sheet and the admin gym-owner section.

## When to use it

- Use it when the answer is one item from a list too long for a Chip row (gyms, cities, athletes, submissions).
- Use FormField when the answer is free text. Use Chips when there are five or fewer fixed options.
- Pinned rows are for the always-available escape routes (create new, none). Never pin a promotional row.

## Anatomy

| Part | Spec | Tokens |
|---|---|---|
| Trigger | 42px tall (`h-12`), padding 0 14px, 1px edge, `radius-tag` 2px; Inter `callout` 14/18; `⌕` `callout` 7px left | fill `plate`, edge `hairline-strong`, value `ink`, placeholder and `⌕` `ink-3` |
| Pane | full screen, background `void` | |
| Pane header | padding 7px 14px 10.5px, gap 10.5px, 1px bottom rule | rule `hairline` |
| Title | DM Sans 700 `small` 12/16, uppercase, `tracking-caps-l` 1.68px | `ink` |
| Done | DM Sans 700 `callout` 14/18, uppercase, `tracking-caps-l`; hit slop 16 | `ink-2` (fixed on development, ships with the next OTA; see Known drift) |
| Search input | padding 10.5px 38.5px 10.5px 14px, 1px edge, `radius-tag`; Inter `callout` | fill `plate`, edge `hairline-strong` (no focus edge) |
| Clear button | 24.5px square at right 10.5px, lucide X 16, hit slop 12 | `ink-3` |
| Section header | padding 14px 14px 5.25px; JetBrains Mono 700 `micro` 10/13, uppercase, `tracking-caps-xl` 2.52px | `ink-3` |
| Option row | padding 0 14px, min height 44px (49px with a subtitle), 1px bottom rule; label column padding 10.5px 0, gap 1.75px | rule `hairline` |
| Option label | Inter `callout` 14/18, one line, then an optional MetaTag 7px right | `ink` |
| Option subtitle | Inter `small` 12/16, one line | `ink-3` |
| Leading icon | lucide Plus 16, 8.75px right | `ink-2` |
| Selected row | fill plus SelectCheck (lucide Check 16, stroke 2.5) 7px left of the edge | fill `plate-bright`, check `ink` |
| Pinned group | 7px top margin, 1px top rule | `hairline-strong` |
| Rankings gym row | RankRow (see ListRow): rank `01`, gym name, `{n} Athletes · Avg {avg}`, total rating, flat delta | leader rail `signal-red` |

## States

| State | Look |
|---|---|
| Trigger empty / picked | placeholder `ink-3` / label `ink`, one line with ellipsis |
| Pane browsing (under 2 characters) | sections for the athlete's city; empty city shows "No listed gyms in your city yet. Start typing to search, or add yours." |
| Typing | results re-ranked by the server; the clear button appears |
| Loading | a small spinner in `ink-3` (label "Loading") above the results, padding 14px |
| No results | "No matches." (Inter `body` `ink-3`); pinned rows still show |
| Error | "Couldn't load gyms. Check your connection and try again." (Inter `body` `ink-2`, polite live region); pinned rows still show |
| Row pressed | `plate` fill (selected row presses back to `plate`) |
| Selected | `plate-bright` fill plus `ink` check. Never red. |

## Copy

Literal strings: title "Home Gym"; trigger placeholder "Select your gym"; search placeholder "Search Home Gym" (other pickers default to "Start typing to search"); "Done"; section headers "In your city · {City, Region}", "Nearby", "Other cities"; tag "NOT LISTED YET"; pinned `Use "{typed}" as a new gym` with "Teammates can join it when they search.", `Join {first} at {gym}`, "Free agent (no gym)"; "No matches."; helper under the field "Required to activate your profile and appear to other athletes." Gym names and cities in the preview are illustrative.

## Motion

"Sheet / modal present" (the pane is a Modal). Rows have no motion of their own. The Rankings gym list uses "List enter stagger" on first load and "Rank-up swap flare" only on the fighters tab.

## Accessibility

- Trigger: `button`, label `{title}, {shown value or placeholder}`, hint "Opens search".
- Search input label `Search {title}`. Clear button: `button`, "Clear search", 24.5px plus 12 hit slop (48.5pt).
- Option rows are `button`s with `accessibilityState.selected`; every row is at least 44pt tall.
- Section headers carry the `header` role.
- Done carries the accessibility label "Done", the same as its visible text (WCAG 2.5.3 label in name), so Voice Control users can say "Tap Done". Fixed on development (fix/design-conformance-drift); shipped builds still say "Close" until the next OTA.

## Known drift

- **Done was red text in code** (`text-cta`). Fixed on development, ships with the next OTA (fix/design-conformance-drift): the label is now `text-ink-2` (testID suffix `-done-label`), with its font and caps unchanged; a dismiss action is not the surface's primary action, and red text is reserved for losses, errors and destructive copy. Until the OTA lands, the installed app still shows red text.
- **The accessibility label was "Close"** before fix/design-conformance-drift; it is "Done" on development and ships with the next OTA (see Accessibility).
- The search input has no focused edge, unlike FormField (`ink-2` on focus). Low priority.

## Do / Don't

- Do keep the pinned rows visible in every state (zero results, loading, error) so the athlete can always finish.
- Do show the city line under every gym so two gyms with the same name can be told apart.
- Do mark the current pick with `plate-bright` plus an ink check.
- Don't auto-close the pane on typing; it closes on a pick, Done or Android back.
- Don't show a red check, red edge or red row for the selection.

## Source

- `apps/mobile/components/ui/search-select.tsx` (trigger, pane, rows, pinned footer)
- `apps/mobile/components/profile-setup/gym-picker.tsx`, `apps/mobile/lib/profile-setup/gym-copy.ts` (gym copy and sections)
- `apps/mobile/components/ui/elo-system/selection.tsx` (`SelectCheck`, selected surface)
- `apps/mobile/components/leaderboard/gym-row.tsx`, `apps/mobile/components/ui/elo-system/rank-row.tsx` (Rankings gym row)
