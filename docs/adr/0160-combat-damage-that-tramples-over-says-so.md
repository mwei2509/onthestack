# Combat damage that tramples over says so

Status: Accepted (decided with Melissa, 2026-12-03, in the session debugging game BLAZE-LAKE-22)

Amends ADR 0134, which listed lifelink and deathtouch on combat notes.

Combat damage that a blocked attacker with trample assigns to the player or planeswalker it attacked is marked `trample` on its damage, in the GameEvent and on the readback note's effect, the way `deathtouch` is. The combat note shows it with a tag, like lifelink:

> Eldrazi Devastator dealt 1 to Soul Warden · trample: 7 to melissa

An unblocked attacker's damage is not marked, even with trample, since nothing was trampled over.

In game BLAZE-LAKE-22 the note said "dealt 1 to Soul Warden and 7 to melissa", and she only learned why by opening the card. "7 tramples over to melissa" and a trailing "(trample)" were considered; the tag matches lifelink's.
