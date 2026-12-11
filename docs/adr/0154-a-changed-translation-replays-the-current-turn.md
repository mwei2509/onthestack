# A changed Translation applies at once, replaying the current turn

Status: Accepted (decided with Melissa, 2026-11-28, in the session planning #53). Refined by ADR 0163: a game picks up changed Translations at its next statement.

When a card's Translation changes during a game (flagged, re-drafted, or its first draft arriving after the game loaded its cards), the game reloads that card and replays the current turn from its snapshot, as a take-back does (ADR 0014). An effect the old Translation applied disappears unless a player said it, and a trigger the new one recognises fires. Sealed turns keep their stored history (ADR 0019) and change only through BoardCorrections.

## Considered options

- **From the next action:** nothing on screen jumps, but a wrong effect from earlier in the turn stays unless someone corrects it.
- **From the next game:** fully predictable, but a flagged card keeps misleading the game that found it.
