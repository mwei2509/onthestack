# An unmodeled ability shows on the readback note where its card arrives

Status: Accepted (decided with Melissa, 2026-12-03, in the session building #53 part 5)

Amends ADR 0131 and the engine model's "`unmodeled`, which becomes a 'check this card' PlayerTask". When a card with an `unmodeled` ability enters the battlefield, or an instant or sorcery with one is cast, the ability's Oracle sentence joins that event's readback note as an Oracle reminder (ADR 0141, 0155), once. Nobody marks it done. The app doesn't know when such an ability applies, so it shows it once where the table first sees the card, and players say what happens from then on (principle 2).

## Considered options

- **A "check this card" PlayerTask when it enters or is cast:** harder to miss, but one more thing on a phone to tap Done for every such card.
- **Leaving unmodeled abilities out of games for now:** the app would stay silent about something it knows it can't do.
