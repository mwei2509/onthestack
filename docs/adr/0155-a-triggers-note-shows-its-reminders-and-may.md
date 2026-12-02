# A trigger's readback note shows its Oracle reminders, and says when it was a "may"

Status: Accepted (decided with Melissa, 2026-12-01, in the session following #173)

Builds on ADR 0141 and ADR 0140. A resolved trigger's readback note (ADR 0134) shows each Oracle reminder on its Stack item as a line of its own under the effects, styled as quoted Oracle text so it reads as what the card says, not what the app did:

> Coastal Piracy (Theo)
> *"Whenever a creature you control deals combat damage to an opponent, you may draw a card."*

A note with only reminders is kept: it opens in the tray and pins on a Shared screen like any note (ADR 0136), and adds nothing to the net life change.

A trigger marked `optional` says so in the note's header: "Ajani's Pridemate (melissa) · you may: gets a +1/+1 counter". It was applied (ADR 0140), so the marker tells a player who declined to say so or tap Not right.

Leaving the "may" unmarked was rejected: the applied effect would read as certain, and the reminder line or the card would be the only hint.
