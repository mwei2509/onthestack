# Drafting has a daily cap

Status: Accepted (decided with Melissa, 2026-11-28, in the session planning #53)

Drafting uses the paid Anthropic key the interpreter uses (ADR 0047). The server drafts at most a set number of cards with the model each UTC day (a Worker variable, 300 to start). Cards the rule handles (ADR 0149) don't count. Past the cap, a batch drafts nothing and its cards stay "not taught"; the browser tries again on a later visit. Each draft logs its tokens, so the cap can be tuned against what it actually costs.

## Considered options

- **No cap, log tokens only:** playgroups are small, but one big import costs whatever it costs.
- **Draft only Decks imported by a signed-in account (ADR 0088):** limits spending to known people, but guests' Decks would never be taught.
