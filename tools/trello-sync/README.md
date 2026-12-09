# trello-sync: Trello <-> beads

The team plans in Trello (board "ELO RATED LANNING", id `1WBeyrpN`); engineering work is tracked in beads, in two databases: jits_web (`jits-*`, mobile and web) and jr_be (`jr_be-*`, backend). This tool keeps the two in step without either side silently overwriting the other.

- **beads -> Trello** (automatic once approved with `all-updates`): for every card that is linked to one or more beads, the card is moved to the list that matches the beads' status, its description gets a tool-owned "Engineering (synced from beads)" section (bead id, status, priority and, for closed beads, a one-line "Shipped:" from the close reason), and it gets the "Linked to beads" label. Only linked beads are ever pushed; an unlinked bead never appears on the board.
- **Trello -> beads** (proposals only): unlinked cards get a recommendation (LINK to an existing bead, CREATE a new one, or IGNORE). When a person moves a linked card into Done or Blocked, or pulls an idea into the sprint, the tool proposes the matching bead status change. Nothing is written to beads unless that proposal id is approved.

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
# 1. Read-only plan (prints sections a to d below)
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
```

Shared options: `--config <file>` (default `config.json` here), `--repo <name>=<path>` (repeatable; override a beads repo path), `--board-fixture <file>` (read the board from a JSON file instead of the API; read-only, `--apply` is refused). Exit codes: 0 ok, 1 error, 2 usage error.

### The plan

- **(a) beads -> Trello updates** for linked cards: `move:<card>`, `block:<card>` (refresh the synced section), `label:<card>`.
- **(b) Trello -> beads proposals** for unlinked cards, grouped by list. Each card shows its recommendation and options: up to 3 `link:<card>:<beadId>` candidates with a similarity score, and `create:<card>` with the recommended repo (and why), type, priority, status and labels. `*` marks the recommended option. Linking a closed bead moves the card to Done, so for cards outside Done closed beads rank lower, are never recommended, and are labelled "closed: linking will move the card to Done". When only closed beads match above the link threshold, nothing is recommended and the CREATE and closed-link options stay listed: idea and marketing cards get IGNORE ("looks shipped (<id> closed)"), while cards in live-work lists (sprint, bug, blocked) get REVIEW ("may already be shipped (<id> closed); decide by hand") so current work is never waved off on a similarity score. The CREATE repo reason never cites a closed bead. IGNORE has no id (nothing to write): it is the recommendation for ops/admin cards (`ignore.titlePatterns`), cards with an ignore label (`ignore.labels`, default "No beads"), and unlinked cards already in Done with no strong match.
- **(c) Overlap**: idea and marketing cards that resemble open, in-progress or blocked beads, so the team sees when a Trello idea is already being built.
- **(d) Drift**: linked cards whose list disagrees with the beads' status. Beads win (a `move:` update) for unambiguous engineering news, and for any card the tool itself placed:
  - beads closed: the card moves to Done; beads blocked while a Blocked list exists: it moves to Blocked;
  - **the card is still where the tool last put it and nobody has moved it since**, and the beads moved on, for example a bead that was reopened or unblocked: the card follows the beads, to `reopenRole`'s list (Current Sprint by default; Ideas for deferred beads). The tool knows this from the `Placed by sync: <list> (move <actionId>)` line in its synced section: it names the list and the id of the Trello `updateCard:idList` action the tool's move created. The card counts as tool-placed only when that list is the card's current list AND the card's latest list move (fetched with `GET /cards/{id}/actions?filter=updateCard:idList,moveCardToBoard&limit=1`, only for linked cards whose marker names their current list, so a round trip through another board also counts) is still that action. A person who drags the card out and back creates a newer action, so their choice is respected. Moves made by Butler rules or other automation also create newer actions and therefore count as a person's move; that is the safe direction (the tool proposes instead of moving).

  The action id is written only when the tool can prove it is its own move: right after the PUT it reads the newest list move and accepts it only if it is an `updateCard` into the target list, dated no earlier than just before the PUT (with a 5 second clock-skew allowance), and made by the token's member (`/members/me`, read once per run; skipped if unreadable). Otherwise, including a failed read, the move still counts as done and the line reads `Placed by sync: <list> (move unknown)`. An unknown placement is never treated as tool-placed and never rewritten as a person's move: status proposals for that card are not recommended and say the tool's move could not be confirmed. If reading a card's latest move fails during a plan, the plan warns (`move-read-failed`) and treats that card's placement as unknown.

  A move and its placement line are one write: the tool re-reads the live description, builds the section with `Placed by sync: <list> (move unknown)` and sends `idList` and `desc` in the same `PUT /cards/{id}`; a second description write then fills in the verified action id (if that write fails, the line stays at `(move unknown)`). When the section cannot be built (malformed section, description over Trello's limit, description unreadable), the card still moves with an `idList`-only PUT and the old line, if any, stays. As a second guard, a card in a different list than its placement line names counts as a person's move only when its latest list move was made by someone other than the token's member; a move by the token's own member, or one whose author cannot be read, makes the placement unknown. If the token belongs to a person who also drags cards by hand, those moves look like the tool's and give unknown placements: safe, just less automatic.

  **An unknown placement never resolves on its own.** The tool will not move such a card and will not recommend changing its beads; a person has to move the card to the list they want (that creates a person's move, so the next plan treats the list as their choice), or approve the unrecommended `status:` proposal.

  Every other disagreement is a planning decision someone made on the board, so it becomes a `status:<card>:<status>` proposal and the card is left where it is. A proposal is recommended only when a person evidently moved the card (a placement line that no longer holds); with no placement line the tool cannot tell, so the proposal is not recommended and carries the note "placement uncertain". When the placement line stops holding (the card is in a different list than the line names, or a newer list move than the tool's verified one exists), the next plan has a `block:` update that replaces it with `Placed by sync: none (a person has moved this card since)`: the claim is gone, but the evidence that a person chose the list stays, so a later proposal is still recommended. When beads still closed/blocked pull a card back into Done/Blocked that the tool had put there and a person took out, the drift line says so: "card moved out of \"Done\" by a person; beads still closed; moving back". The placement line lives in the card's own description, so it travels with the card and does not depend on the local sync log.
  - card in Done, beads not closed: `status:<card>:closed`;
  - card in Blocked, beads not blocked: `status:<card>:blocked`;
  - card in Ideas, beads open, in progress or blocked: `status:<card>:deferred`;
  - card in Current Sprint, Critical Bug Fixes or Marketing, beads deferred: `status:<card>:open`.

  bd's extra statuses map as `hooked` -> in progress and `pinned` -> open. Any other status is a warning and the card's list is left alone.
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
  **Engineering (synced from beads)**
  - `jits-gkvo` · Open · P1 · Android QA, testing and tuning
  _Synced from beads by trello-sync. Edits in this section are overwritten._
  ```

  Trello renders HTML comments literally, so the markers are a visible but quiet rule, bold heading and italic footer. Text before or after the section is never changed. A section with a missing start or end marker (someone edited it by hand) is reported as malformed and the card is left alone. `unlink` removes the section and the label and restores the description exactly.
- **A card that spans both repos** (work in jits_web and jr_be) gets its second bead by hand: `bd create` it in the other repo, then `trello-sync link <card> <bead>` (dry run, then `--apply`). `create:<card>` makes one bead in the recommended repo only.
- When several beads link one card, their statuses combine: all closed means closed, any blocked means blocked, else any in progress, else any open, else (all deferred) deferred. The drift rules above apply to the combined status.

## Configuration (`config.json`)

No secrets. Board list and label names are still pending owner approval, so all names come from here; a configured list or label missing on the board is a warning, never a crash, and a board list with no role is reported and its cards skipped.

| Key | Meaning |
| --- | --- |
| `boardId` | Trello board short link or id. |
| `beadsRepos`, `beadPrefixes`, `defaultRepo` | Canonical paths of the beads repos (always the main checkouts, never worktrees; `~` is expanded) and their id prefixes. |
| `reopenRole` | List role (`sprint`, `bug` or `marketing`; default `sprint`) a card goes back to when the tool had placed it in Done or Blocked and its beads were reopened or unblocked. |
| `lists` | List name -> `{role}`; roles: `sprint` (bead open / in_progress), `bug` (type bug), `idea` (status deferred + label `idea`), `marketing` (label `marketing`, type task), `blocked` (status blocked), `done` (closed). `"create": false` keeps `setup-board` from creating it. The owner-approved board has Current Sprint, Critical Bug Fixes, Ideas, "Social Media, Marketing & Community", Blocked and Done; `setup-board` creates Blocked and Done. |
| `labels` | Trello label -> `{beadLabel, repo, color}` (Trello color names): adds the bead label on create and routes the new bead to a repo. Approved set: Mobile (blue) and Web (sky) route to jits_web, Backend (purple) to jr_be, Marketing (pink) adds `marketing`, Launch blocker (red) adds `launch-blocker`, Needs decision (orange) adds `needs-decision`. `setup-board` creates any that are missing. |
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
