# Dismissing a question

Status: Accepted (decided with Melissa, 2026-11-28, in the session on #202)

Amends ADR 0043 and ADR 0068.

A PlayerQuestion can be dismissed. Dismissing closes it for everyone, and it isn't asked again this turn.

- **Who.** The asked player's phone, or a Shared screen on their behalf. These are the same devices that can answer it (ADR 0068, 0107).
- **Which question.** It is matched by its kind and the statements it is about, which already identify it across re-reads (ADR 0043).
- **Not asked again.** Code drops a dismissed question from every later reading, even if the model asks it again. The prompt lists the dismissed questions and tells the model to leave out that part of the statements they were about, rather than guess, and not to ask about it again. Anything clear in those statements still counts.
- **Recorded with the TurnTranscript.** Each dismissal (the question, who dismissed it) is stored with the turn's statements, like `answering` (ADR 0114), and kept with the sealed turn. The turn's log shows it under the statement it was about ("melissa dismissed: Which card did you mean to play?"). It isn't a TableEvent: interpreter questions aren't TableEvents yet, and the engine's replay never sees them. That can change when the engine asks its own questions (#54).
- **Undo.** None; a player who meant to answer says it again.

## Considered options

- **Per-device, like readback notes** (ADR 0136): the model would probably ask again on the next reading, so the question would come back.
- **Dismissing takes back the statement**: it would also drop anything clear in it ("I play a Forest and Hinterland Sanctifier").
- **A QuestionDismissed TableEvent**: replay would have to place an event for a question it knows nothing else about.
- **Any device can dismiss**, like Do it anyway (ADR 0123): rejected to match who can answer.
