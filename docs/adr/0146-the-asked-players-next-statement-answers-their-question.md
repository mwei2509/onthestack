# The asked player's next statement answers their question

Status: Accepted (decided with Melissa, 2026-11-28, in the session on #202)

Amends ADR 0043 and ADR 0114.

ADR 0043 left it to the model to notice that a later statement answers an open question. A typed follow-up isn't marked as an answer, so the model can read it as something new. melissa said "i play hinterland sanctifier" (no such card in the game), was asked "Which card did you mean to play?", said "i play soul warden", and the reading took that as a second cast and kept asking about the first statement.

While a question is open, the asked player's next statement is tagged as answering it (`answering` on the PlayerStatement, ADR 0114), the same as tapping one of its answer buttons. Code adds the tag when the statement arrives. The model still decides what the answer means. A statement tagged as answering that doesn't answer the question ("I attack with the Bears") is read as an ordinary statement, and the question stays open.

- Only questions on screen when the statement arrives count: those in the last reading, less any dismissed (ADR 0147).
- If several are open for that player, the statement answers the one shown first.
- A statement that arrives already marked as an answer, from a button, keeps its own tag.
- This applies to statements from the player's phone and to those a Shared screen makes for them.

This matches the glossary's "that player's next Hold-to-talk answers it".

## Considered options

- **Typed question subjects** (`{ type: 'identify-card', name }`) that code closes when a matching action arrives: every kind needs its own subject type and closing rule, and code would have to guess whether a cast is the answer or a separate play.
- **Prompt-only fix**, telling the model that a follow-up from the same player probably corrects the statement it asked about: smallest change, but still up to the model alone.
