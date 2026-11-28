# The Deck viewer shows each card's Translation in plain words

Status: Accepted (decided with Melissa, 2026-11-28, in the session planning #53)

Review is optional in M1: Translations are used as drafted, and nobody has to confirm one. But a card opened in the Deck viewer (ADR 0096) shows, under its "known" label (ADR 0098), what the app will do with it, in plain words. A pure function writes them from the Translation:

- a modelled trigger as its condition and effects ("When a creature an opponent controls enters: you gain 1 life");
- an Oracle reminder as its Oracle sentence, marked as a reminder;
- an unmodeled part as "Not taught: <sentence>".

Because the words come from the Translation itself, they say what the engine will do and can't drift from it. The card has a "That's wrong" button (ADR 0153).

## Considered options

- **Required review:** a card unused until its owner confirms it. Safest, but nobody reviews 100 cards.
- **No review in M1:** less to build, but no way to see what the app thinks a card does before it matters.
- **Haiku writes the words:** reads more naturally, but adds an LLM call per card and could disagree with the engine.
- **The Oracle text marked up sentence by sentence:** cheap, but hides conditions and targets as the engine reads them.
