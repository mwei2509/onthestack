# The coach and the companion share card data

Status: Proposed (decided with Melissa, 2026-12-12, in the session building the arena coach; waiting for her to read this ADR)

Amends ADR 0164, which keeps the arena coach and the table companion from importing each other.

Arena's card database has no reminder text and no type lines, so the coach explained keywords like warp from a glossary of its own, and described cards from memory when text was missing. The companion already stores cards as trimmed Scryfall JSON (ADR 0070), and Scryfall has what the coach is missing: Oracle text with reminder text, type lines, keywords, and each Arena printing's `arena_id`, which is Arena's own card id.

- **A shared package, `packages/cards`.** It holds the Scryfall card types, the trimmed card shape from ADR 0070 (`trimCard`, `oracleIdOf`) and a reader for Scryfall's bulk data. It's pure: no network, no storage, no game logic. The companion's server imports its Scryfall types and trimming from it, and the coach imports it too. The rest of ADR 0164 holds: the coach doesn't import the engine, the interpreter, the server or the web app, and they don't import the coach.
- **The coach caches Scryfall's bulk data.** It downloads Scryfall's `default_cards` file (about 80 MB compressed), keeps only the printings with an `arena_id`, trimmed, in `~/.arena-coach/scryfall-cards.json`, and refreshes it when it's more than a week old. Arena's database stays the source of truth for which card an Arena id is and for its cost and rules text as Arena plays it, since Arena rebalances digital cards. Scryfall adds the type line, keywords and reminder text, joined by `arena_id`, and fills in a card Arena's text doesn't cover. The keyword glossary goes. Without a network, the coach works from Arena's database alone, as before.
- **The game snapshot describes Magic, not Arena.** The JSON from ADR 0168 names players "me" and "opponent" with room for more seats, keeps Arena's ids and the queue as optional fields, and gives each card a Scryfall Oracle ID when the cache knows it, the key the companion uses. The coach is still the only thing that writes or reads it.
- **Future direction, not decided:** one day an opt-in teaching mode might coach at the table through the companion, as teaching rather than cheating. That would need its own ADR and opt-in rules for everyone at the table; until then, ADR 0164's "never coaches a paper game" and principle 4 stand.

## Considered options

- **Ask onthestack.gg's card store over the network:** it ties the coach to the live site and only covers cards the store has loaded.
- **Arena's database only, with a hand-written keyword glossary:** the glossary misses every mechanic it doesn't list, and the text it adds is ours, not Oracle's.
- **Share the game state types and coaching logic with the companion too:** the two models differ (Arena gives exact state; the companion rebuilds it from speech), so sharing waits until a real second user exists.
