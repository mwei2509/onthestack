# The arena coach follows a JSON snapshot of the game

Status: Proposed (decided with Melissa, 2026-12-12, in the session building the arena coach; waiting for her to read this ADR)

Amends ADR 0165 (what `watch` follows), ADR 0166 (the parser's changes) and ADR 0167 (how choices and revealed cards reach the coach).

The vendored parser keeps a structured model of the game, but it gave the coach a compact text snapshot, and the coach matched patterns in that text to work out the turn, the board, the stack and what the opponent played. Several bugs came from that round trip: card names read as "OPP spell: Blasphemous Edict", a test passing because `noncreature[-]` contains `creature[-]`, and the opponent's plays guessed by comparing lists of names.

Instead:

- **The parser writes the game as JSON.** `--live-state-json PATH` keeps PATH up to date with the current game: whose turn and phase it is and who has priority, both players' life, hand, library count, graveyard, exile and command zone, every permanent with its card id, controller, types, tapped, summoning sickness, power, toughness, loyalty, keywords, counters, attachment, what it's attacking and what it's blocking, the stack with each entry's controller and whether it's a spell or an ability, the queue, the deck Arena connected with, a choice between cards waiting on the player, the opponent's cards she has seen (ADR 0167), the turns Arena left out of its log, and the game's result. Screen names are left out.
- **The coach follows that file, not Player.log.** `watch` reads the JSON into a typed game state and works out everything from it: game start and end (by match and game number, and the result), decision points, the opponent's plays (tracked by Arena's object ids, so a spell isn't named again when it resolves and a second copy is told apart from the first), the facts, and the text Claude reads, which is written from the state rather than passed through.
- **The parser exits when Arena truncates the log.** In live mode it exits with code 75 when Player.log shrinks, and `watch` starts it again, finding the card database again since an Arena update replaces it.
- **The text-only additions go.** The `COMBAT`, labelled `STACK`, `MISSED`, `revealed` and `CHOICE` lines added to the text snapshot are removed, since the JSON carries all of them.

`coach state --json` prints the snapshot, for debugging and for any other tool that wants the game.

## Considered options

- **Keep patching the text format:** each new piece of information means more pattern matching in TypeScript, and so more bugs like the ones above.
- **Read Player.log in TypeScript:** the parser already handles years of the log's quirks (ADR 0166).
