# A card whose every ability is unmodeled isn't known

Status: Accepted (decided with Melissa, 2026-12-01, in the session building #53 part 3)

Amends ADR 0148. A card counts as known (ADR 0098) when it has a current Translation that isn't flagged and at least one of its abilities isn't `unmodeled`. A Translation with no abilities at all (a vanilla or keyword-only card, ADR 0149) is known, because there is nothing to model. A card the model couldn't place anywhere, or whose answer never validated (ADR 0132), says "Not taught yet — the app will ask you when it matters", which is what will happen at the table.

The Translation is still stored, so it isn't drafted again; only the label changes.

## Considered options

- **Any stored, unflagged Translation is known (ADR 0148 as written):** the Deck viewer would say "The app knows how this card works" about a card it will only ever ask about.
- **Not storing all-unmodeled drafts:** the card would be drafted again on every visit, spending the daily cap (ADR 0151) on the same answer.
