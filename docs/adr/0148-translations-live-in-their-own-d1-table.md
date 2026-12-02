# Translations live in their own D1 table, keyed by Oracle ID

Status: Accepted (decided with Melissa, 2026-11-28, in the session planning #53) Amended by ADR 0157: a card whose every ability is unmodeled isn't known.

Each card's Translation is a row in a new D1 `translations` table keyed by Scryfall Oracle ID, the same key as `cards` (ADR 0044). A row holds the Translation JSON, its schema version, its status (`drafted`, `flagged` or `reviewed`), its source (`rule` or the model that drafted it), an optional note from a flag, and when it was written. One row per card serves every game.

A card has a Translation the app uses when its row exists and isn't `flagged`. That is what the Deck API's `known` means from now on (ADR 0098).

## Considered options

- **A `translation` column on `cards`:** one fewer table, but it mixes our data into the row ADR 0070 keeps as Scryfall's fields, and a re-fetch from Scryfall would have to step around it.
- **One JSON object per card in R2:** cheap reads, but no way to query, for example, every flagged card.
