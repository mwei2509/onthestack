# The arena coach reads Arena's log with a vendored Python parser

Status: Accepted (decided with Melissa, 2026-12-10, in the session porting arena-coach to TypeScript)

Amended by ADR 0167, which adds an eighth change: the live snapshot's `CHOICE` and `OPP revealed` lines; amended by ADR 0168: the parser writes a JSON snapshot, exits when Arena truncates the log, and loses its text-only additions.

The arena coach (ADR 0165) doesn't parse Arena's Player.log itself. It vendors `mtga_extract_games.py` from [MTGArena Game Extractor](https://github.com/gmfricke/MTGArena_Game_Extractor) (MIT) into `packages/coach/vendor/` and runs it as a child process with `python3`:

- **Live:** `--live-state-file` keeps a compact text snapshot of the current game up to date. The coach parses that snapshot in TypeScript to decide when a tip is due.
- **Reviews:** with `--nth-from-end`, it prints a finished game's turn-by-turn transcript.
- **Card text:** a small script of the coach's own calls the parser's card-database loader and prints each Arena card's name, cost, power and toughness, and rules text as JSON, so the coach reads Arena's card database the same way the parser does.

The parser is vendored with seven changes, and `packages/coach/vendor/README.md` records the upstream commit and both:

- a `from __future__ import annotations` line at the top, so it runs on the Python 3.9 that comes with macOS instead of needing 3.10 or newer;
- it reads Arena's older log files (the dated `UTC_Log - …` copies and `Player-prev.log`) oldest-modified first, then `Player.log`. Upstream reads them in a fixed order that assumes the dated copies are oldest, but Arena's copy of the current session is newer than `Player-prev.log`, so "the latest game" and `--game N` picked games from an earlier session. Each file is one Arena session, so file order is play order; games aren't sorted by their own timestamps;
- a card's own state from Arena replaces the zone the parser remembered from its last zone move. Upstream kept putting a dead or exiled card's old id back on the battlefield, so the board showed the card there and in the graveyard, and the coach gave advice for creatures that were gone;
- the live snapshot gets a `COMBAT` line naming each attacker's target and each blocker's attacker. Without it, a planeswalker under attack and a vigilant attacker were invisible in the snapshot, and live block advice was wrong;
- the live snapshot's stack entries say whose spell or ability each one is, so the coach can name the cards the opponent casts;
- a zone's member list, when a message includes one, overrides where the parser thought each card was, and the live snapshot gets a `MISSED` line when Arena left an update out of the log. Arena writes `[Message summarized because one or more GameStateMessages exceeded the 50 GameObject or 50 Annotation limit.]` instead of a large update, such as a sweep followed by a mill, so those moves are only visible later, and the names of milled cards are lost.

To update, copy a newer file over it, make these changes again unless upstream has fixed them, and run the tests.

The vendored file and its license are excluded from lint and don't count toward a PR's size.

## Considered options

- **Port the parser to TypeScript:** about 8,600 lines tuned against real Arena logs. A port would be a large, risky job and would lose upstream fixes.
- **Write a smaller TypeScript parser for what the coach needs:** it would have to rediscover every quirk of the log the parser already handles.
- **Require Python 3.10 or newer, unchanged file:** an extra install on the Mac for one line's difference.
- **Order games by the timestamp on each game's first message:** right even if a log file's date changes, but a bigger patch inside the parser for a case that hasn't come up.
