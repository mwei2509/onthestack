# The TableView names every card seen this turn

Status: Accepted (decided with Melissa, 2026-12-03, in the session debugging game BLAZE-LAKE-22)

The TableView gets `cardNames`: each object ID seen this turn mapped to its card name. That covers the permanents and Stack items there now, plus everything the turn's GameEvents moved, cast or triggered. Screens look a readback line's IDs up there, so a creature that died this turn keeps its name in the log. An ID that isn't there reads "a card that left", never a player's name.

Like the combat preview and reminders, it is computed for the screen and never stored.

In game BLAZE-LAKE-22, "i block with soul warden" read back as "thor blocks Eldrazi Devastator". The log named IDs only from the current battlefield, Soul Warden had died in combat, and the lookup fell through to the players. Seat IDs and permanent IDs share the `p` prefix, so Soul Warden's ID was also thor's seat.

Building the names in the web app from the readback notes was rejected: a card that left without a note naming it, such as one sacrificed by a statement, would still lose its name. Renaming seat IDs was left out. With no fallback to players, the shared prefix no longer shows, and changing stored IDs isn't worth a migration.
