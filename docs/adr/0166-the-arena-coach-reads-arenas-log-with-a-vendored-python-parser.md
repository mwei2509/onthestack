# The arena coach reads Arena's log with a vendored Python parser

Status: Accepted (decided with Melissa, 2026-12-10, in the session porting arena-coach to TypeScript)

The arena coach (ADR 0165) doesn't parse Arena's Player.log itself. It vendors `mtga_extract_games.py` from [MTGArena Game Extractor](https://github.com/gmfricke/MTGArena_Game_Extractor) (MIT) into `packages/coach/vendor/` and runs it as a child process with `python3`:

- **Live:** `--live-state-file` keeps a compact text snapshot of the current game up to date. The coach parses that snapshot in TypeScript to decide when a tip is due.
- **Reviews:** with `--nth-from-end`, it prints a finished game's turn-by-turn transcript.
- **Card text:** a small script of the coach's own calls the parser's card-database loader and prints each Arena card's name, cost, power and toughness, and rules text as JSON, so the coach reads Arena's card database the same way the parser does.

The parser is vendored with one change: a `from __future__ import annotations` line at the top, so it runs on the Python 3.9 that comes with macOS instead of needing 3.10 or newer. Nothing else changes, and `packages/coach/vendor/README.md` records the upstream commit and the change. To update, copy a newer file over it, add the line again and run the tests.

The vendored file and its license are excluded from lint and don't count toward a PR's size.

## Considered options

- **Port the parser to TypeScript:** about 8,600 lines tuned against real Arena logs. A port would be a large, risky job and would lose upstream fixes.
- **Write a smaller TypeScript parser for what the coach needs:** it would have to rediscover every quirk of the log the parser already handles.
- **Require Python 3.10 or newer, unchanged file:** an extra install on the Mac for one line's difference.
