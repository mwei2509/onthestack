# Vendored: MTGArena Game Extractor

`mtga_extract_games.py` comes from
https://github.com/gmfricke/MTGArena_Game_Extractor at commit
`a16ba75ca18c4d8a0d14305eeb3d9f56c02c795f` (MIT License, Copyright (c) 2026 Matthew Fricke;
see `LICENSE-mtga_extract_games`).

It follows Arena's Player.log, rebuilds the game state, and writes text transcripts and
compact `--live-state-file` snapshots. The coach runs it as a child process, and
`../python/card_metadata.py` imports its card-database loader (ADR 0166).

Eight changes from upstream:

- The first line, `from __future__ import annotations`, so it runs on the Python 3.9 that
  ships with macOS.
- `player_log_paths_for_reading` sorts Arena's older logs (the dated `UTC_Log - …` copies and
  `Player-prev.log`) oldest-modified first, before `Player.log`. Upstream reads the dated
  copies first, but the copy of the current session is newer than `Player-prev.log`, so the
  previous session's games came out as the latest. Marked with an `arena-coach:` comment.
- `update_state` forgets a card's remembered zone when Arena sends that card's own state.
  Upstream kept reapplying the zone from the card's last ZoneTransfer, so when a card died or
  was exiled, its old id (which Arena re-sends in Limbo) went back onto the battlefield and
  the board showed it there and in the graveyard. Marked with an `arena-coach:` comment.
- `build_live_state_snapshot` adds a `COMBAT` line during combat: each attacker and its
  target (a player or a planeswalker), and each blocker and what it blocks. The board only
  shows tapped and untapped, so a vigilant attacker looked like it had stayed home. Marked
  with an `arena-coach:` comment.
- The live snapshot's `STACK` line labels each entry with its controller and whether it's a
  spell or an ability (`STACK {OPP spell: …; ME ability: …}`), so the coach can follow what
  the opponent casts. Marked with an `arena-coach:` comment.
- `update_state` trusts a zone's member list when a message includes one, moving any card the
  list leaves out to the zone that lists it. Arena leaves large updates (a sweep, a big mill)
  out of Player.log and writes `[Message summarized …]` instead, so those moves only show up
  as cards missing from a later zone list. Marked with an `arena-coach:` comment.
- The main loop notes each `[Message summarized …]` line, and the live snapshot gets a
  `MISSED {…}` line for the rest of the game saying on which turns Arena left an update out.
  Marked with an `arena-coach:` comment.
- The live snapshot gets an `OPP revealed={…}` line for the opponent's cards Arena keeps
  revealed copies of (a card they tutored into their hand), and a `CHOICE source={…}
  choose=N options={…}` line while a `SelectNReq` between cards waits on the player, cleared
  by her answer (ADR 0167). Marked with `arena-coach:` comments.

To update, copy a newer `mtga_extract_games.py` over this one, make these changes again
(unless upstream has fixed them), update the commit above, and run the tests with the
fixtures downloaded (`pnpm --filter @onthestack/coach fixtures`). `src/log-order.test.ts`
covers the second change and `src/board.test.ts` the third to eighth.
