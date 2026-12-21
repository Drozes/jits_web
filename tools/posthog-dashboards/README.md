# posthog-dashboards

PostHog dashboards as code for ELO RATED. Five business dashboards (company pulse, signup and activation, Arena and matches, film and highlights, retention and growth), each insight with a plain-language title and description, are defined in `lib/definitions.mjs` and created or updated in the ELO RATED PostHog project (US cloud, `https://us.posthog.com`) over the REST API.

What each dashboard is for, how to read it and its caveats are written for the team in [`docs/analytics/dashboards-guide.md`](../../docs/analytics/dashboards-guide.md). The events come from `packages/shared/src/analytics/events.ts` and the spec is `specs/posthog-analytics/spec.md`.

## Commands

Run from the repo root.

```bash
npm run posthog-dashboards                       # plan (the default): read-only
npm run posthog-dashboards -- plan --json        # also print every payload when online
npm run posthog-dashboards -- plan --out /tmp/plan.json
npm run posthog-dashboards -- apply              # create or update the managed dashboards
npm run posthog-dashboards -- --include-internal # the separate copies that keep internal traffic
npm run posthog-dashboards -- auth               # owner only, in a terminal: store the key
npm run posthog-dashboards -- auth --check       # verify the stored key can read the project
npm run posthog-dashboards:test                  # the tool's tests (node --test)
```

Every command takes `--project <id>` to override the project id.

- **plan** never writes. Without credentials it prints what it would create and every payload it would send, and exits 0, so the definitions can be reviewed with no key at all. With credentials it first prints the target project's name and id (`Target PostHog project: ELO RATED (id 12345)`, from `GET /api/projects/:id/`), then reads the dashboards and saved insights and prints, for each item, `create`, `update` or `unchanged`. If PostHog returns a different project, it stops before reading anything else.
- **apply** needs credentials. It prints the target project's name and id before any write, runs the same plan and sends only the creates and updates. Running it twice in a row makes no writes the second time.
- Exit codes: 0 ok, 1 error (including invalid definitions or a PostHog error), 2 usage error.

Before anything is printed or sent, `lib/validate.mjs` checks every definition: unique ids, a name and a long enough description, no em dashes, a supported query kind, only events that exist in the app's event map (or the SDK lifecycle set, or the short list of pending events in `lib/catalog.mjs`), only properties those events send, the internal filter on every insight, and PostHog's 400-character limit on every name and description as stored (the "Managed in code" marker and any `.all` suffix included; PostHog rejects a longer insight description with 400 `max_length`). A failing check stops the run before anything is read or sent.

## Owner setup (once)

The key is created and stored by the owner. Agents never create, print, paste or commit it.

1. In PostHog, open **Settings, Personal API keys** (`https://us.posthog.com/settings/user-api-keys`) and choose **Create personal API key**.
2. Name it `elo-dashboards`, limit it to the **ELO RATED project only**, and give it exactly these scopes:
   - `dashboard: write`
   - `insight: write`
   - `project: read`

   Nothing else is needed: the tool reads and writes dashboards and insights and reads the project to check access. It never touches events, persons, feature flags or settings.
3. Copy the key (it starts with `phx_` and is shown once).
4. In your own terminal, in the repo, run `npm run posthog-dashboards -- auth`. Paste the key at the hidden prompt, then type the project id (a number, from **Settings, Project, General**). The tool checks the key can read that project, prints only the project name, and saves both to the macOS Keychain (services `elo-posthog-personal-key` and `elo-posthog-project-id`, account `elo`). Nothing is saved if PostHog rejects the key.
5. Run `npm run posthog-dashboards -- auth --check`, then `npm run posthog-dashboards` to see the plan, then `npm run posthog-dashboards -- apply`.

Instead of the Keychain, the environment variables `POSTHOG_PERSONAL_API_KEY` and `POSTHOG_PROJECT_ID` work too (the environment wins for the key; `--project` wins for the project id). To rotate, create a new key, run `auth` again, then delete the old key in PostHog.

### Key handling

The key goes only in the `Authorization: Bearer` header. It is never in a URL, never printed or logged, never written to a file (the `--out` plan holds payloads only), and any PostHog error text is scrubbed of it before it is shown. Keychain writes go through `security -i` with the command on stdin, so the key never appears in a process list, and each write is read back to confirm it.

## How apply stays safe

- **Ownership by marker.** Every dashboard and insight the tool creates ends its description with a line `Managed in code: <id>` (for example `Managed in code: growth.aha`). Only items carrying that marker are matched and updated. Dashboards, insights and tiles made by hand are never touched. (Tags were not used because PostHog's tagging is not on every plan.)
- **No duplicates.** Items are matched by the marker id, not by name, so renaming a dashboard in code updates it in place. If two items carry the same marker (for example after someone duplicated a dashboard in PostHog), the plan warns and uses the one with the lowest id.
- **No deletes.** The tool has no delete call. A managed item whose id was removed from the code is listed under "no longer in code" and left in place; delete it by hand if you want it gone.
- **Hand edits.** If someone edits a managed insight in PostHog, the next apply puts the code version back (code wins). If someone adds a managed insight to another dashboard as well, that extra tile is kept: apply only adds the insight's own dashboard, it never removes one.
- **Retries.** A rate limit (429) is retried with back-off; server errors and network failures are retried for reads and updates, never for creates, so a create is never sent twice.

## Internal traffic

Every insight carries the same three filters, built once in `lib/filters.mjs` and added by `buildInsightQuery` so no definition can skip them:

| Filter | Why |
| --- | --- |
| event property `app_channel` = `production` | Leaves out simulators and dev bundles (`dev`), and preview and development builds. |
| person property `platform_role` is not `admin` or `founder` | Leaves out staff, including Mattie and Thomas. |
| person property `is_bot` is not `true` | Leaves out the review accounts and bots. |

People who are not signed in yet have no person properties (the app uses `personProfiles: identified_only`); the two person filters pass them, so anonymous signup screens such as Welcome still count. PostHog's public docs do not say how `is not` treats an unset property, so this was checked in PostHog's HogQL source (master `91bf421c`, 2026-12-09): `posthog/hogql/property.py` turns `is_not` into `!=` for one value and `NOT IN` for several, and `posthog/hogql/printer/clickhouse.py` prints both on a nullable field as `ifNull(notEquals(...), 1)` and `ifNull(notIn(...), 1)`, so a missing value passes the filter. A comment in `property.py` gives that as the rule for every negative operator. A HogQL expression filter (`coalesce(person.properties.platform_role, '') NOT IN (...)`) would say the same thing in our own code, but it shows in the PostHog UI as an opaque SQL chip that Thomas cannot read and it cannot be checked offline, so the plain `is not` filters stay. If PostHog ever changes that rule, the Welcome step of the signup funnel drops to near zero, which is the sign to switch. The insights set `filterTestAccounts: false`, so the project's own test-account setting does not change what they show.

`--include-internal` builds a second, separate set of the five dashboards with " (including internal and test accounts)" in the name and no filter, for checking that events arrive during QA. The two sets never touch each other; a plain apply lists the unfiltered copies as "no longer in code" and leaves them alone.

## Query format

Insights use PostHog's current query format only: an `InsightVizNode` wrapping a `TrendsQuery`, `FunnelsQuery`, `RetentionQuery`, `StickinessQuery` or `LifecycleQuery` (`lib/query.mjs`). No insight sends the deprecated `filters` field. Matches and reels are counted once each with `count(distinct properties.match_id)` (both athletes and the timekeeper send match events); "people" counts use unique users. A funnel step that can be one of several events (an email signup or a Google or Apple sign-in) is a `GroupNode`.

## Deliberate stand-ins

Two charts use a close equivalent instead of the textbook setting, on purpose:

- **Aha moment (`growth.aha`) does not use the funnel's "first-ever occurrence" step option.** PostHog's `FunnelsQuery` supports it (`math: "first_time_for_user"` on a step), but it is not needed and would be wrong here. Activation happens once and comes before any match, so "completed a match within 14 days of activating" already means "completed the first match within 14 days". And per PostHog's funnel docs, the first-ever option looks only at a person's very first `match_completed` and drops the person when that event does not pass the filters: a beta tester whose first match was on a TestFlight or development build (filtered out by `app_channel`) would never count, even after many production matches.
- **Re-engagement funnels (`growth.push-to-match`, `growth.push-to-highlight`) use a 30-minute conversion window instead of "in the same session".** PostHog funnels limit conversion by a time window, not by session. Thirty minutes is PostHog's default session idle timeout, so it is the closest match to "came back from the push and did it right away".

## Retention mode

Both retention grids are week by week (`cumulative: false`, set in `retention()` in `lib/query.mjs`): each column is the share of the cohort who did the event in that particular week, not in that week or any later one. That is the standard professional view, and it is why a column can be lower than the one after it. `lib/validate.mjs` fails any retention insight whose description does not say "that particular week" (or, for a cumulative grid, "that week or a later one"), so the wording cannot drift from the setting.

## Adding or changing an insight

1. Edit `lib/definitions.mjs`. Give the insight an id `<dashboard>.<name>` that never changes, a plain-language name and a description a non-engineer can act on.
2. If it uses an event that is not shipped yet, add it to `PENDING_EVENTS` in `lib/catalog.mjs` with its properties, and say in the description that it fills in once the app sends it. Remove it from that list once the event is in `events.ts`.
3. `npm run posthog-dashboards:test`, then `npm run posthog-dashboards` to review, then `apply`.
4. Update `docs/analytics/dashboards-guide.md` if the meaning changed.

## Files

- `index.mjs`: the CLI (`main(argv, deps)`, injectable for tests).
- `lib/definitions.mjs`: the five dashboards.
- `lib/query.mjs`: query builders and `buildInsightQuery`.
- `lib/filters.mjs`: the internal-traffic filter.
- `lib/catalog.mjs`: events and properties the app sends, parsed from `events.ts`, plus SDK and pending events.
- `lib/validate.mjs`: the checks that run before every plan.
- `lib/sync.mjs`: desired state, plan, apply.
- `lib/posthog.mjs`: REST client and credential loading.
- `lib/auth.mjs`: `auth` and `auth --check`.
- `tests/`: `node --test` suites with a fake PostHog API; no test touches the network or the real Keychain.
