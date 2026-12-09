# trello-sync: Trello <-> beads

The team plans in Trello (board "ELO RATED LANNING", id `1WBeyrpN`); engineering work is tracked in beads, in two databases: jits_web (`jits-*`, mobile and web) and jr_be (`jr_be-*`, backend). This tool keeps the two in step without either side silently overwriting the other.

- **beads -> Trello** (automatic once approved with `all-updates`): for every card that is linked to one or more beads, the card is moved to the list that matches the beads' status, its description gets a tool-owned "Engineering (synced from beads)" section (bead id, status, priority and, for closed beads, a one-line "Shipped:" from the close reason), and it gets the "Linked to beads" label. Only linked beads are ever pushed; an unlinked bead never appears on the board.
- **Trello -> beads** (proposals only): unlinked cards get a recommendation (LINK to an existing bead, CREATE a new one, or IGNORE). When a person moves a linked card into Done or Blocked, or pulls an idea into the sprint, the tool proposes the matching bead status change. Nothing is written to beads unless that proposal id is approved.

Plain Node (18+, uses global `fetch`), no dependencies.

## Credentials

Read from `TRELLO_API_KEY` and `TRELLO_TOKEN`, falling back to the macOS Keychain:

```sh
security add-generic-password -a "$USER" -s elo-trello-key -w '<api key>'
security add-generic-password -a "$USER" -s elo-trello-token -w '<token>'
```

They are sent only in the `Authorization: OAuth oauth_consumer_key=…, oauth_token=…` header, never in a URL, and are never printed, logged or written to the plan file. Get a key and token at https://trello.com/power-ups/admin (API key, then generate a token for your account with read and write scope).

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
- **(b) Trello -> beads proposals** for unlinked cards, grouped by list. Each card shows its recommendation and options: up to 3 `link:<card>:<beadId>` candidates with a similarity score, and `create:<card>` with the recommended repo (and why), type, priority, status and labels. `*` marks the recommended option. IGNORE has no id (nothing to write): it is the recommendation for ops/admin cards (`ignore.titlePatterns`), cards with an ignore label (`ignore.labels`, default "No beads"), and unlinked cards already in Done with no strong match.
- **(c) Overlap**: idea and marketing cards that resemble open, in-progress or blocked beads, so the team sees when a Trello idea is already being built.
- **(d) Drift**: linked cards whose list disagrees with the beads' status. **Beads win** for status: the card is moved (an `move:` update). The exceptions are moves a person made on purpose: a card in Done whose beads are not closed, a card in Blocked whose beads are not blocked, and a card pulled into Current Sprint whose beads are deferred. Those become `status:<card>:<closed|blocked|open>` proposals and the card is left where it is.

### Approving

`--approve` takes comma-separated ids (repeatable) from the saved plan. `all-updates` approves every beads -> Trello update in the saved plan. Links, creates and status changes are never covered by `all-updates`: each needs its own id. An id that is not in the plan file is rejected before anything is written.

`apply` re-reads the board and both beads databases and rebuilds the plan before writing. An approved id that is no longer in the fresh plan (already applied, or the state changed) is skipped, and every action re-checks that it is still needed right before it writes. Running the same apply twice therefore makes no further changes. `apply` refuses to write when either beads database could not be read.

Every real write is printed and appended to `tools/trello-sync/sync-log.jsonl` (gitignored) as `{ts, action, id, dryRun:false, detail, card, bead, repo}`. Dry runs print `WOULD` lines and log nothing.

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
- When several beads link one card, the card follows their combined status: all closed means Done, any blocked means Blocked, else in progress or open means the working lists, else (all deferred) Ideas.

## Configuration (`config.json`)

No secrets. Board list and label names are still pending owner approval, so all names come from here; a configured list or label missing on the board is a warning, never a crash, and a board list with no role is reported and its cards skipped.

| Key | Meaning |
| --- | --- |
| `boardId` | Trello board short link or id. |
| `beadsRepos`, `beadPrefixes`, `defaultRepo` | Canonical paths of the beads repos (always the main checkouts, never worktrees; `~` is expanded) and their id prefixes. |
| `lists` | List name -> `{role}`; roles: `sprint` (bead open / in_progress), `bug` (type bug), `idea` (status deferred + label `idea`), `marketing` (label `marketing`, type task), `blocked` (status blocked), `done` (closed). `"create": false` keeps `setup-board` from creating it (Blocked is off until approved). |
| `labels` | Trello label -> `{beadLabel, repo, color}`: adds the bead label on create and routes the new bead to a repo. |
| `linkedLabel` | Name and color of the "Linked to beads" label. |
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
