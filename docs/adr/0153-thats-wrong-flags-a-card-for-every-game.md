# "That's wrong" flags a card's Translation for every game

Status: Accepted (decided with Melissa, 2026-11-28, in the session planning #53). Clarified by ADR 0162: a flagged card plays with no abilities, as cards did before Translations.

Any player can press "That's wrong" on a card: on its card sheet or readback note at the table, or in the Deck viewer (ADR 0152), with an optional note on what's wrong. The Translation's row becomes `flagged`, and the card plays as not taught in every game: its triggered abilities show their Oracle text as a reminder or a "check this card" PlayerTask, never the wrong effect. Never guess (principle 2).

A flag stays until the maintainer re-drafts or fixes the card; `stx translations` lists flagged cards with their notes and re-drafts one. A fix marks the row `reviewed`.

## Considered options

- **Flag it in this game only:** other games keep using a Translation someone has seen go wrong.
- **Players re-draft it with their note:** fastest, but one table's mistake would change the card everywhere, unreviewed.
- **A flag from the Deck viewer only sends a note:** two meanings for the same button.
