# A game picks up changed Translations at its next statement

Status: Accepted (decided with Melissa, 2026-12-03, in the session building #53 part 5)

Refines ADR 0154. Drafting runs outside any game and doesn't know which games use a card, so a running game re-reads its cards' Translations each time a statement arrives (one D1 query). If any changed, it takes the new ones and the replay that follows applies them to the whole turn. Play is constant, so a Translation drafted mid-game usually reaches it within seconds. A failed read keeps the cards the game has. A flag pressed in a game itself (ADR 0153) can apply at once.

## Considered options

- **Only when the game wakes:** no extra reads, but a game left running might never see drafts that finish after it started.
- **Drafting notifies the games that use the card:** truly at once, but it needs an index of games by card.
