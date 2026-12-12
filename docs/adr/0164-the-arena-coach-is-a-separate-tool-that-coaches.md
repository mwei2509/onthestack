# The arena coach is a separate tool that coaches

Status: Accepted (decided with Melissa, 2026-12-10, in the session porting arena-coach to TypeScript)

Amended by ADR 0170: the coach and the companion share card data through `packages/cards`.

The repo gets a second product, the arena coach: a personal tool that watches Melissa's MTG Arena games through Arena's own log and coaches her. It gives short live tips during games, answers questions and challenges about them, and writes a review after each game. Its whole job is strategy, which the table companion never does.

Principle 4 ("Players decide, the app tallies… The Rules assistant refuses strategy") and the rest of the non-negotiable principles cover the table companion: `packages/engine`, `packages/interpreter`, `packages/server` and `packages/web`. They don't cover the arena coach, under these limits:

- **Kept apart.** The coach never imports from the companion's packages and they never import from it. Its prompts, model calls and saved reviews never reach a game, the Rules assistant or onthestack.gg.
- **Arena only.** It coaches games played on MTG Arena, read from Arena's log. It never coaches a paper game at the table.
- **Only what the player can see.** It works from the player's hand and library count, both battlefields, graveyards, exile, the stack, life totals and cards the opponent revealed. The opponent's hand is just a count, and the opponent's screen name is removed before anything goes to Claude.
- **No live tips in prize events.** Casual queues, ranked ladders, drafts and other events get live tips. Arena Open, Arena Direct, Qualifiers and Championships, the events with cash or Qualifier prizes that Wizards' Play Policy covers, get only the postgame review. Wizards' published terms neither allow nor forbid real-time AI help in the other queues; Melissa chose to accept that risk for her own account, including in ranked play.
- **Just for Melissa.** It runs on her machine, and the coaching happens in her own Claude Code sessions on her Claude plan (ADR 0165). Opening it to other players needs a new ADR, since they'd need the Claude API instead.

It adds no paid service: coaching counts against the Claude plan she already has.

## Considered options

- **Keep the coach in its own repo:** keeps principle 4 true repo-wide, but she'd lose the TypeScript tooling, the `stx` commands and the ADR record she already uses here.
- **Extend principle 4's exceptions to the companion:** a coaching mode at the table would break the promise that the companion never suggests moves. Rejected.
- **Live tips only in casual queues:** the safest reading of Wizards' silence, but Melissa wants coaching in ranked games too.
- **Live tips in every queue:** prize events are where real-time help is most likely against the Play Policy, and where it would matter most to other players.
