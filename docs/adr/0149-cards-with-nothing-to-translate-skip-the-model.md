# Cards with nothing to translate get their Translation from a rule, and Haiku drafts the rest

Status: Accepted (decided with Melissa, 2026-11-28, in the session planning #53)

Before anything is sent to the model, a pure function checks each card's Oracle text. If the whole card has nothing to translate, the function writes its Translation with source `rule`:

- no rules text (a vanilla creature);
- keywords only ("Flying, vigilance");
- only mana abilities, including a basic land's mana from its type line (kind `mana`, not tracked).

Any card with anything else on it, however simple it looks ("When this enters, you gain 1 life"), goes to Haiku (ADR 0132). The rule stays this narrow on purpose: it matches the whole card against a few shapes or hands it on, and never reads trigger sentences, because a hand-written Oracle parser is what ADR 0005 rejected.

## Considered options

- **Draft every card with Haiku:** simpler, but it spends tokens on cards with nothing to translate, and the model could still add something to a Plains.
