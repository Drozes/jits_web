# trello-sync: Trello <-> beads

The team plans in Trello (board "ELO RATED LANNING", id `1WBeyrpN`); engineering work is tracked in beads, in two databases: jits_web (`jits-*`, mobile and web) and jr_be (`jr_be-*`, backend). This tool keeps the two in step without either side silently overwriting the other.

- **beads -> Trello** (automatic once approved with `all-updates`): for every card that is linked to one or more beads, the card is moved to the list that matches the beads' status, its description gets a tool-owned "Summary (synced from beads)" section written for the team (a plain-language "What it is", a "How it works" once the work is done, and a compact engineering footer with the bead ids and their status; see [Card summaries](#card-summaries)), and it gets the "Linked to beads" label. A linked card whose beads include a bug also gets the yellow "Bug" label (see [Type labels](#type-labels-bug)). Only linked beads are ever pushed; an unlinked bead never appears on the board.
- **Trello -> beads** (proposals only): unlinked cards get a recommendation (LINK to an existing bead, CREATE a new one, or IGNORE). When a person moves a linked card into Done, Blocked or In Progress, or pulls an idea into the sprint, the tool proposes the matching bead status change. Nothing is written to beads unless that proposal id is approved.

Plain Node (18+, uses global `fetch`), no dependencies.

## Credentials

Read from `TRELLO_API_KEY` and `TRELLO_TOKEN`, falling back to the macOS Keychain items `elo-trello-key` and `elo-trello-token` (looked up with account `elo` first, as `auth` writes them, then by service name alone).

**Setup: `npm run trello-sync -- auth`** (run it yourself in a terminal; it refuses when stdin is not a TTY):

1. It prints where to create the API key: https://trello.com/power-ups/admin, your Power-Up, the "Trello Auth" tab, "Generate a new API Key" (the CLI cannot create keys).
2. It asks for the API key with input hidden (no echo).
3. It opens Trello's authorize page in the browser (`open` on macOS; if that fails it prints the URL with a `key=<paste your API key>` placeholder, never the key): `https://trello.com/1/authorize?expiration=never&scope=read,write&response_type=token&name=ELO%20RATED%20beads%20sync&key=<KEY>`. Only the API key is in that URL, as Trello documents; the token never is.
4. It asks for the token with input hidden.
5. It checks both (letters and digits only, then `GET /1/members/me?fields=username` with the credentials in the Authorization header) and prints only the Trello username.
6. It stores both with `security add-generic-password -U -s <service> -a elo -w <value>`, sent through `security -i` on stdin so the value is never in a process's argv, and reads the items back to confirm. There is no argv fallback: a write that cannot be confirmed fails with a generic error, and a key saved before a failed token write is removed again, so nothing is saved.

Nothing is saved when any step fails, and every error message is generic. `auth --check` validates the stored credentials (env or Keychain) and prints the username or a generic error; it needs no TTY.

Both values are trimmed and must be plain letters and digits (anything else is refused with a generic error that never shows the value). They are sent only in the `Authorization: OAuth oauth_consumer_key=…, oauth_token=…` header, never in a URL, and are never printed, logged or written to the plan file; network errors are reported without the underlying message, and HTTP error text is scrubbed of both values. Rate limits (429) are retried with backoff; 5xx is retried for GET, PUT and DELETE but never for POST, which could otherwise create a duplicate list or label.

## Usage

Run from the jits_web repo root (`npm run trello-sync -- <args>` works too). Every command is a **dry run** unless `--apply` is given.

```sh
# 1. Read-only plan (prints sections a to e below)
node tools/trello-sync/trello-sync.mjs plan            # alias: status
node tools/trello-sync/trello-sync.mjs plan --json     # also writes tools/trello-sync/.plan.json
node tools/trello-sync/trello-sync.mjs plan --json --out /tmp/plan.json

# 2. Apply approved ids from a saved plan (dry run first, then --apply)
node tools/trello-sync/trello-sync.mjs apply --plan tools/trello-sync/.plan.json --approve all-updates
node tools/trello-sync/trello-sync.mjs apply --approve all-updates,link:8QWeu9Nc:jits-gkvo,create:2Evm2FVj --apply

# 3. Manual links
node tools/trello-sync/trello-sync.mjs link 8QWeu9Nc jits-gkvo [--force] [--apply]
node tools/trello-sync/trello-sync.mjs link https://trello.com/c/8QWeu9Nc jits-gkvo --apply
node tools/trello-sync/trello-sync.mjs unlink 8QWeu9Nc [jits-gkvo] [--apply]

# 4. Create the configured lists and labels that are missing on the board
node tools/trello-sync/trello-sync.mjs setup-board [--apply]

# 5. Show or write a bead's plain-language card summary (beads only; never touches Trello)
node tools/trello-sync/trello-sync.mjs summary jits-kpyo
node tools/trello-sync/trello-sync.mjs summary jits-kpyo --what "..." --how "..." [--apply]
```

Shared options: `--config <file>` (default `config.json` here), `--repo <name>=<path>` (repeatable; override a beads repo path), `--board-fixture <file>` (read the board from a JSON file instead of the API; read-only, `--apply` is refused). Exit codes: 0 ok, 1 error, 2 usage error.

### The plan

- **(a) beads -> Trello updates** for linked cards: `move:<card>`, `block:<card>` (refresh the synced section), `label:<card>` ("Linked to beads"), `label:<card>:bug` (the "Bug" label, for a card with a linked bug bead).
- **(b) Trello -> beads proposals** for unlinked cards, grouped by list. Each card shows its recommendation and options: up to 3 `link:<card>:<beadId>` candidates with a similarity score, and `create:<card>` with the recommended repo (and why), type (from the list role, or `bug` when the card carries the "Bug" label, shown as `bug (card label "Bug")`), priority, status and labels. `*` marks the recommended option. Linking a closed bead moves the card to Done, so for cards outside Done closed beads rank lower, are never recommended, and are labelled "closed: linking will move the card to Done". When only closed beads match above the link threshold, nothing is recommended and the CREATE and closed-link options stay listed: idea and marketing cards get IGNORE ("looks shipped (<id> closed)"), while cards in live-work lists (sprint, bug, blocked) get REVIEW ("may already be shipped (<id> closed); decide by hand") so current work is never waved off on a similarity score. The CREATE repo reason never cites a closed bead. IGNORE has no id (nothing to write): it is the recommendation for ops/admin cards (`ignore.titlePatterns`), cards with an ignore label (`ignore.labels`, default "No beads"), and unlinked cards already in Done with no strong match.
- **(c) Overlap**: idea and marketing cards that resemble open, in-progress or blocked beads, so the team sees when a Trello idea is already being built.
- **(d) Drift**: linked cards whose list disagrees with the beads' status. Beads win (a `move:` update) for unambiguous engineering news, and for any card the tool itself placed:
  - beads closed: the card moves to Done; beads blocked while a Blocked list exists: it moves to Blocked;
  - beads in progress (or `hooked`) while an In Progress list exists: a Current Sprint card moves to In Progress. Started work is engineering news, like closed and blocked, so it moves rather than proposes. Cards in Critical Bug Fixes and "Social Media, Marketing & Community" stay where they are (those lists are categories a person curates, and in-progress work is acceptable there), and a card in Done, Blocked or Ideas is a person's decision as before (a status proposal). **Person wins:** when the card left In Progress by a move the tool cannot claim as its own, either because its placement line names In Progress (the tool had put it there) or because the card's latest list move came out of In Progress (`data.listBefore`, which covers a card a person put into In Progress themselves, where no placement line records it), the card is left where it is while the work is still in progress, with no bead change proposed (drift shows "person wins"). That includes a move made with the token's own Trello member (the token is Mattie's, and Mattie drags cards too), which the general placement rules can only call "unknown": for In Progress, unknown also means "leave it". Done and Blocked keep their rule (an unknown placement still lets closed/blocked pull the card back), so the tool's own idList-only fallback move is never mistaken for a person's choice there. When a person evidently moved it, the refreshed placement line keeps which list they moved it out of (`Placed by sync: none (a person moved this card out of "In Progress")`); an unknown line is kept as is. Either way later plans keep leaving the card alone: a kept card stays out of In Progress until the tool next moves it for another reason (closed, blocked, reopened) or a person moves it again. Limits of this rule: only the card's latest list move is checked, so In Progress -> another list -> Current Sprint is not kept (the latest move came from the other list), and the card follows its in-progress beads back into In Progress. A tool move out of In Progress that could not be confirmed (its placement line stayed `(move unknown)` or was not written) looks like someone else's move, so the card is kept where it is and that In Progress move is simply missed until a person moves the card. When the latest move cannot be read at all (`move-read-failed` warning), a Current Sprint card with in-progress beads is also left where it is, with no move and no proposal: the tool cannot rule out that a person took it out. To read it, while the board has an In Progress list, every linked card in Current Sprint gets one extra `GET /cards/{id}/actions` per plan (cards whose placement line already needs that read are not read twice). Closed and blocked keep their existing pull-back behaviour;
  - **the card is still where the tool last put it and nobody has moved it since**, and the beads moved on, for example a bead that was reopened or unblocked: the card follows the beads, to `reopenRole`'s list (Current Sprint by default; Ideas for deferred beads; In Progress for in-progress beads when that list exists). The tool knows this from the `Placed by sync: <list> (move <actionId>)` line in its synced section: it names the list and the id of the Trello `updateCard:idList` action the tool's move created. The card counts as tool-placed only when that list is the card's current list AND the card's latest list move (fetched with `GET /cards/{id}/actions?filter=updateCard:idList,moveCardToBoard&limit=1`, only for linked cards whose marker names their current list, so a round trip through another board also counts) is still that action. A person who drags the card out and back creates a newer action, so their choice is respected. Moves made by Butler rules or other automation also create newer actions and therefore count as a person's move; that is the safe direction (the tool proposes instead of moving).

  The action id is written only when the tool can prove it is its own move: right after the PUT it reads the newest list move and accepts it only if it is an `updateCard` into the target list, dated no earlier than just before the PUT (with a 5 second clock-skew allowance), and made by the token's member (`/members/me`, read once per run; skipped if unreadable). Otherwise, including a failed read, the move still counts as done and the line reads `Placed by sync: <list> (move unknown)`. An unknown placement is never treated as tool-placed and never rewritten as a person's move: status proposals for that card are not recommended and say the tool's move could not be confirmed. If reading a card's latest move fails during a plan, the plan warns (`move-read-failed`) and treats that card's placement as unknown.

  A move and its placement line are one write: the tool re-reads the live description, builds the section with `Placed by sync: <list> (move unknown)` and sends `idList` and `desc` in the same `PUT /cards/{id}`; a second description write then fills in the verified action id (if that write fails, the line stays at `(move unknown)`). When the section cannot be built (malformed section, description over Trello's limit, description unreadable), the card still moves with an `idList`-only PUT and the old line, if any, stays. As a second guard, a card in a different list than its placement line names counts as a person's move only when its latest list move was made by someone other than the token's member; a move by the token's own member, or one whose author cannot be read, makes the placement unknown. If the token belongs to a person who also drags cards by hand, those moves look like the tool's and give unknown placements: safe, just less automatic.

  **An unknown placement never resolves on its own.** The tool will not move such a card and will not recommend changing its beads; a person has to move the card to the list they want (that creates a person's move, so the next plan treats the list as their choice), or approve the unrecommended `status:` proposal.

  Every other disagreement is a planning decision someone made on the board, so it becomes a `status:<card>:<status>` proposal and the card is left where it is. A proposal is recommended only when a person evidently moved the card (a placement line that no longer holds); with no placement line the tool cannot tell, so the proposal is not recommended and carries the note "placement uncertain". When the placement line stops holding (the card is in a different list than the line names, or a newer list move than the tool's verified one exists), the next plan has a `block:` update that replaces it with `Placed by sync: none (a person has moved this card since)`: the claim is gone, but the evidence that a person chose the list stays, so a later proposal is still recommended. When beads still closed/blocked pull a card back into Done/Blocked that the tool had put there and a person took out, the drift line says so: "card moved out of \"Done\" by a person; beads still closed; moving back" ("by a person" only when the evidence says so). The placement line lives in the card's own description, so it travels with the card and does not depend on the local sync log.
  - card in Done, beads not closed: `status:<card>:closed`;
  - card in Blocked, beads not blocked: `status:<card>:blocked`;
  - card in In Progress, beads open or deferred: `status:<card>:in_progress` (only the open and deferred beads are changed);
  - card in Ideas, beads open, in progress or blocked: `status:<card>:deferred`;
  - card in Current Sprint, Critical Bug Fixes or Marketing, beads deferred: `status:<card>:open`.

  bd's extra statuses map as `hooked` -> in progress and `pinned` -> open. Any other status is a warning and the card's list is left alone.
- **(e) Card summaries to write** (info, not warnings, kind `summary-missing`): every linked card whose anchor bead has no `## What it is`, and every closed card whose anchor has no `## How it works`, with the anchor id and the `summary` command to write it. Until it is written the card shows only the engineering footer. Writing either section changes the card's section, so the next plan has a `block:` refresh for it.
- **Desc limit:** a synced section that would push a description past Trello's 16384 characters is a warning and is not written (checked in the plan and again right before the write).

### Approving

`--approve` takes comma-separated ids (repeatable) from the saved plan. `all-updates` approves every beads -> Trello update in the saved plan. Links, creates and status changes are never covered by `all-updates`: each needs its own id. An id that is not in the plan file is rejected before anything is written.

`apply` re-reads the board and both beads databases and rebuilds the plan before writing. An approved id that is no longer in the fresh plan (already applied, or the state changed) is skipped, and every action re-checks that it is still needed right before it writes. Running the same apply twice therefore makes no further changes. `apply` refuses to write when either beads database could not be read.

An approval covers what the person saw: when the fresh plan's version of an approved `create:` (repo, type, status, priority, title, labels, description), `link:` (the bead's status), `status:` (target and beads) or `move:` (target list) differs from the saved plan, the id is skipped with "changed since the plan was saved"; re-run `plan --json` and approve again.

Description writes re-read the card's live description right before the PUT, so text someone typed after the board was fetched is kept. If one action fails, it is recorded as `failed`, the card's remaining actions are skipped, the other cards still run, and the command exits 1. A create runs as two bd calls (create, then the role's status); if the second fails, the bead is reported as "created but status not set" with the `bd update` command to finish it, and its card is left untouched.

Every real write (and every failure) is printed and appended to `tools/trello-sync/sync-log.jsonl` (gitignored) as `{ts, action, id, dryRun:false, detail, card, bead, repo}`. Dry runs print `WOULD` lines and log nothing.

## Linking model

- **Bead side:** `external_ref = trello:<cardShortLink>` (bd accepts any string; it is not unique, so several beads can link one card, for example an epic and a child). A bead holds one external_ref, so beads that already carry another one (`gh-40`, `match-loop:…`) are never offered as link candidates, and `link` refuses to replace one without `--force`.
- **Card side:** a tool-owned section at the end of the description, plus the "Linked to beads" label:

  ```
  ---
  **Summary (synced from beads)**
  **What it is:** Every winner's highlight reel now shows on Home, not just your own.

  **How it works:** Open Home and swipe the Highlights row. Badges show YOU, FRIEND or YOU TIMED.

  Engineering: Done: `jits-kpyo.1`, `jits-kpyo.2`, `jr_be-2n8.1` (summary from `jits-kpyo`)
  Placed by sync: Done (move 5f0a1b2c3d4e5f6a7b8c9d0e)
  _Synced from beads by trello-sync. Edits in this section are overwritten._
  ```

  Trello renders HTML comments literally, so the markers are a visible but quiet rule, bold heading and italic footer. Sections written before the summaries existed open with `**Engineering (synced from beads)**`; that heading is still recognised as the start marker (for finding, reading the placement line and replacing), so the next `block:` refresh upgrades an old section in place, keeping its placement line and all text outside it. A card holding both an old and a new section is malformed and left alone. Text before or after the section is never changed. A section with a missing start or end marker (someone edited it by hand) is reported as malformed and the card is left alone. `unlink` removes the section and the label and restores the description exactly.
- **A card that spans both repos** (work in jits_web and jr_be) gets its second bead by hand: `bd create` it in the other repo, then `trello-sync link <card> <bead>` (dry run, then `--apply`). `create:<card>` makes one bead in the recommended repo only.
- When several beads link one card, their statuses combine: all closed means closed, any blocked means blocked, else any in progress (closed siblings do not hold it back), else any open, else (all deferred) deferred. The drift rules above apply to the combined status.

## Card summaries

Cards are read by the whole team, so the synced section speaks plainly. bd has no custom fields, so the text lives in two marked sections of a bead's **description**:

```
## What it is
One or two sentences: what this is, in plain words. Written when the card is linked or created.

## How it works
Two to four sentences: what a user sees and how to use it. Written when the work closes.
```

- **Parsing** (`lib/summary.mjs`): a heading line `## What it is` / `## How it works` (case-insensitive, optional colon) followed by **one paragraph**: blank lines right after the heading are skipped, then the section runs to the first blank line, markdown heading, code fence, list item (`-`, `*`, `+`, `1.`, `1)`), thematic break (`---`, `***`), block quote (`>`), table row (`|`) or HTML line (`<`). Anything after that paragraph is engineering text again, even with no heading of its own, so notes or acceptance criteria that follow a summary are never swallowed. Headings inside ``` / ~~~ code fences are ignored. Everything outside the paragraph is never changed.
- **Writing**: `bd update --description` replaces the whole field, so `trello-sync summary <bead> --what "..." --how "..."` reads the bead (`bd show --json`), rewrites only the named section's paragraph (or appends the section: at the end, How it works right after What it is), and writes the full description back with `bd update <id> --description=<text>` (the `=` form keeps a description starting with `-` from being read as a flag). Rules: the text must be one paragraph of plain sentences (single line breaks are fine; blank lines, headings, code fences, and lines starting a list item, rule, quote, table row or HTML are refused, since a later read would end the section there); only the section's paragraph or the inserted lines change, every other byte (line endings included) is kept, and new lines use CRLF only when every line break in the description is CRLF; the dry run (default) prints the removed (`-`) and added (`+`) lines; `--apply` re-reads the description right before writing and aborts, writing nothing, if it changed since it was read (compare-and-swap); a result over bd's 65535-byte description limit (verified: 65000 bytes are accepted, 66000 rejected) is refused with a clear error instead of bd's. With no `--what`/`--how` it prints both sections.
- **On the card**: `What it is` at the top; `How it works` below it only while every linked bead is closed (the card is done); then a one-line engineering footer with the bead ids grouped by status (`In progress`, `Blocked`, `Open`, `Deferred (idea)`, `Done`; ids in natural order). Section text is collapsed to one line and capped at a word boundary (What 500, How 1000 characters); copies of the section markers are stripped repeatedly until none is left (a nested marker cannot reassemble), so the text can never break the section. Close reasons are no longer shown: they are release notes for engineers (OTA group ids, commits), and "How it works" says what shipped in the team's terms; the bead ids in the footer lead to them.
- **No fallback**: with no `## What it is`, the card shows no plain-language text, only the engineering footer, and the plan lists the card under (e). (The first draft showed the first sentence of the anchor's description. On the live board that produced engineering notes such as "Owner decisions 2026-12-09 (Mattie)." and, for beads created from Trello, the card's own text plus "From Trello card: <its own link>": worse for the team than nothing, so it was dropped in review.) There is no fallback for How it works either.
- **Anchor bead** (whose sections the card shows and the backfill writes to), for the beads linked to a card:
  1. **Parent epic.** In each repo with two or more linked beads that are all children of one parent (`parent` in `bd list --json`, the `parent-child` dependency), or that are a linked epic plus its linked children, that parent is the repo's candidate. The parent is read even when it is not linked (read only; it is in the beads list already). With candidates in both repos the jits_web one wins (`defaultRepo`: the user-facing side), else the one with the most linked children, else the lowest id. Example: the Home feed card links `jits-kpyo.1`-`.5` and `jr_be-2n8.1`/`.2`/`.4`, so its anchor is `jits-kpyo`.
  2. Otherwise the linked bead that has a `## What it is` (jits_web first, then lowest id).
  3. Otherwise the linked bead with the lowest id (jits_web first).

  A single linked bead never anchors on its parent: one child of a broad epic (for example `jits-02vo.4` under the Sept 30 review epic) is a slice of it, and the epic's summary would describe the wrong thing. When the anchor is not one of the linked beads, the footer says `(summary from <anchor>)`.


## Type labels ("Bug")

A configured label with a `beadType` (today only "Bug", yellow, owner decision 2026-12-09) works in both directions:

- **Trello -> beads:** an unlinked card carrying the label gets a CREATE proposal whose bead type is `bug`, whatever list the card is in. Only the type changes: status, priority and bead labels still come from the list role (a Bug card in Ideas becomes a deferred bug), and the label adds no bead label. Without the label the type comes from the list role as before (Critical Bug Fixes -> bug). Link proposals are unaffected.
- **beads -> Trello:** a linked card where any linked bead has issue type `bug` gets the label, as update `label:<card>:bug` (approved by `all-updates`, like the "Linked to beads" label). The tool only ever adds it: it is never removed, not by a later plan and not by `unlink`, because people also put it on cards that have no bug bead. Unlinked cards never get it from the tool.
## Configuration (`config.json`)

No secrets. Board list and label names are still pending owner approval, so all names come from here; a configured list or label missing on the board is a warning, never a crash, and a board list with no role is reported and its cards skipped.

| Key | Meaning |
| --- | --- |
| `boardId` | Trello board short link or id. |
| `beadsRepos`, `beadPrefixes`, `defaultRepo` | Canonical paths of the beads repos (always the main checkouts, never worktrees; `~` is expanded) and their id prefixes. |
| `reopenRole` | List role (`sprint`, `bug` or `marketing`; default `sprint`) a card goes back to when the tool had placed it in Done or Blocked and its beads were reopened or unblocked. |
| `lists` | List name -> `{role, create, after}`; roles: `sprint` (bead open; in_progress too while there is no In Progress list), `in_progress` (status in_progress / hooked), `bug` (type bug), `idea` (status deferred + label `idea`), `marketing` (label `marketing`, type task), `blocked` (status blocked), `done` (closed). `"create": false` keeps `setup-board` from creating it. `after` (a configured list name) makes `setup-board` create the list right after that one (a position halfway to the next list) instead of at the bottom; existing lists are never moved. The board has Current Sprint, In Progress (after Current Sprint, added 2026-12-09), Critical Bug Fixes, Ideas, "Social Media, Marketing & Community", Blocked and Done; `setup-board` creates In Progress, Blocked and Done when missing. |
| `labels` | Trello label -> `{beadLabel, repo, color, beadType}` (Trello color names): adds the bead label on create and routes the new bead to a repo; `beadType` makes it a type label (see [Type labels](#type-labels-bug)). Approved set: Mobile (blue) and Web (sky) route to jits_web, Backend (purple) to jr_be, Marketing (pink) adds `marketing`, Launch blocker (red) adds `launch-blocker`, Needs decision (orange) adds `needs-decision`, Bug (yellow, `beadType: "bug"`, added 2026-12-09). `setup-board` creates any that are missing. Labels are matched by trimmed, case-insensitive name; Trello's unnamed colour-only labels (the board has an unnamed yellow one) never match, and with two labels of the same name the first on the board is used. |
| `linkedLabel` | Name and color of the tool-managed "Linked to beads" label (black). |
| `roleDefaults` | Bead type, priority, status and labels per role for CREATE proposals. |
| `beadLabelsOnCreate` | Labels on every created bead (default `trello`). |
| `ignore` | Title regexes and label names that make a card IGNORE. |
| `repoHints` | Keywords that route a new bead to a repo when no label decides it. Order of precedence: card label, keyword, repo of the closest bead, `defaultRepo`. |
| `similarity` | `linkThreshold` (recommend LINK at or above), `candidateMin`, `overlapThreshold`, `candidates`. |

### Similarity

Card name and description against bead title and description: lowercase, strip punctuation, drop stopwords and the brand words "ELO RATED", light stemming, and synonym folding (messaging/chat, reel/highlight, stats/statistics, erase/delete/purge, dummy/seed …, see `lib/similarity.mjs`). Score = 0.75 x weighted Jaccard with the bead title + 0.25 x how much of the card's words the bead's title and description cover. Generic words ("version", "page", "update", "match") count 0.3. Ties prefer active beads.

## Tests

```sh
npm run trello-sync:test      # node --test tools/trello-sync/tests/
```

Tests use a mock `fetch` (in-memory board) and a mock `bd` runner (in-memory beads); they never touch the network or a real beads database. The board fixture `tests/fixtures/board.json` holds the board's real 21 cards in the shape of `GET /boards/{id}?cards=open&lists=open&labels=all&members=all&card_customFieldItems=false`.

## bd notes (v1.0.4)

- Verified on a scratch database: `bd create --external-ref trello:AbCd1234` and `bd update --external-ref ""` (clears it) work; bd does not enforce uniqueness of external_ref; `bd update --status deferred|blocked` and `bd close --reason` work; `bd list --json --all --limit 0` includes deferred and closed issues with `labels`, `external_ref` and `close_reason`.
- `bd create` has no `--status`, so a deferred or blocked bead is created open and updated in a second call.
- `bd show --json` returns an array.
- `bd list --json` includes `description` and `parent` (the parent-child dependency), so anchor parents need no extra reads.
- `bd update <id> --description=<text>` replaces the whole description (verified on a scratch database, including text that starts with `-`); there is no section-level update, hence read, edit, write.
