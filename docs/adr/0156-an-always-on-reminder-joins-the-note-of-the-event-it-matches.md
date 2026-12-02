# An always-on effect's reminder joins the note of the event it matches

Status: Accepted (decided with Melissa, 2026-12-01, in the session following #173)

Amends ADR 0139 (how its reminder is shown) and ADR 0135 (what the note builder reads). When a GameEvent matches an always-on static's `when` while its permanent is in the ability's zone, the static's Oracle reminder becomes a line on the readback note that holds that event, as "Cleric Class (melissa): If you would gain life, you gain that much plus 1." on a combat note whose lifelink matched it. When the matching event was a statement's or BoardCorrection's direct effect ("I gain 3"), which has no note, the reminder gets a note of its own under that statement, as deaths after a statement do (ADR 0134). A static that matches several events in one note shows once on it.

The note builder finds the matches itself: it walks the turn's GameEvents from the turn's starting snapshot, rebuilding the board as it goes, and checks each always-on static against each event with the same matching triggers use. Nothing new is stored, and a Sealed turn's notes come out the same from its stored GameEvents and the previous turn's final board (ADR 0019, #122).

A separate note per match was rejected as noisier, and it would split the reminder from what it modifies. Recording a TableEvent per match during the replay was rejected as one more stored record for something the events already determine.
