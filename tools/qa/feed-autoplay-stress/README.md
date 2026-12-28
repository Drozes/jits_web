# Feed autoplay stress run (iOS simulator)

A 10 minute run of the Home feed's silent autoplay (specs/home-feed 5.4) on the
dev-only screen `elorated://settings/feed-autoplay-stress`
(`apps/mobile/dev-stress/`). The screen scrolls itself (slow, flings, jitter at
a tie, rests), opens and closes the full-screen viewer, toggles `active` as a
sheet would, and changes the scope (all, every other post, reversed, one post,
none). The script backgrounds and returns every 90 s, samples memory every
10 s and takes a screenshot every minute.

## Requirements

- A booted iPhone simulator with a **Debug** build of the app (the screen is
  not in a release bundle) and Metro running from the worktree under test.
- The LOCAL Supabase stack with public highlights that have playable objects
  (`tools/qa/stories-stress/seed.mjs` seeds synthetic reels; check that they
  show in `get_public_highlights` for the signed-in athlete). No production
  data.
- The app signed in. Accept the simulator's "Open in ELO RATED?" prompt the
  first time the script opens the link.

## Run

```bash
tools/qa/feed-autoplay-stress/run.sh 10
```

## Pass criteria

- No crash (the script stops at the first one).
- `memory.csv` flattens out; no steady climb.
- Screenshots: at most one card shows video; every other card shows its poster
  plate; no black card.
- The overlay's play count keeps rising.
- By hand once: finger flings (the script scrolls programmatically, so drag and
  momentum events are only exercised by hand), music playing in another app
  keeps playing, and the screen still auto-locks while a card plays.
