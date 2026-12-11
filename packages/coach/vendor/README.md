# Vendored: MTGArena Game Extractor

`mtga_extract_games.py` comes from
https://github.com/gmfricke/MTGArena_Game_Extractor at commit
`a16ba75ca18c4d8a0d14305eeb3d9f56c02c795f` (MIT License, Copyright (c) 2026 Matthew Fricke;
see `LICENSE-mtga_extract_games`).

It follows Arena's Player.log, rebuilds the game state, and writes text transcripts and
compact `--live-state-file` snapshots. The coach runs it as a child process, and
`../python/card_metadata.py` imports its card-database loader (ADR 0166).

Two changes from upstream:

- The first line, `from __future__ import annotations`, so it runs on the Python 3.9 that
  ships with macOS.
- `player_log_paths_for_reading` sorts Arena's older logs (the dated `UTC_Log - …` copies and
  `Player-prev.log`) oldest-modified first, before `Player.log`. Upstream reads the dated
  copies first, but the copy of the current session is newer than `Player-prev.log`, so the
  previous session's games came out as the latest. Marked with an `arena-coach:` comment.

To update, copy a newer `mtga_extract_games.py` over this one, make both changes again
(unless upstream has fixed the order), update the commit above, and run the tests with the
fixtures downloaded (`pnpm --filter @onthestack/coach fixtures`); `src/log-order.test.ts`
covers the second change.
