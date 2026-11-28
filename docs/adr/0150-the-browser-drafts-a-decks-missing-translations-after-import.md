# The browser drafts a Deck's missing Translations in batches after import

Status: Accepted (decided with Melissa, 2026-11-28, in the session planning #53)

After a Deck is imported (or re-imported), the browser asks the server to draft its cards that have no Translation, about 10 cards a request, as it already does for images (ADR 0044). Each request runs the rule (ADR 0149), drafts the rest with Haiku and writes the rows. The Deck viewer's "known" labels fill in as the batches finish. A batch that fails, or isn't finished when the page closes, is tried again the next time anyone opens the Deck.

A game uses whatever Translations exist when it loads its cards. A card still being drafted plays as not taught until its Translation arrives (ADR 0154).

## Considered options

- **Draft when a game starts:** nothing happens at import, but the first game with a new Deck starts with gaps.
- **Only the maintainer drafts, with an `stx` command:** no surprise spending, but new Decks stay "not taught" until it's run.
- **One Worker request for the whole Deck:** a free-plan Worker gets 50 outbound requests per invocation, and a Deck can leave dozens of cards for the model.
