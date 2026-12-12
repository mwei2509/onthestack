# The arena coach reads every card revealed to her

Status: Accepted (decided with Melissa, 2026-12-11, in the arena-coach session after her game against Extrapolate the Impossible)

Amended by ADR 0168: choices and revealed cards reach the coach as fields of the JSON snapshot, not text lines.

The arena coach (ADRs 0164–0166) gets the rules text of every card that becomes visible to her, not only cards on the board and the stack:

- **A choice between cards waits on her:** when Arena asks her to pick among cards (the two cards an opponent's Extrapolate the Impossible reveals, a choice made while a spell resolves), the live snapshot gets a `CHOICE source={…} choose=N options={…}` line and `watch` prints `decision turn N: choice` with the board and every option's rules text. The coach calls the pick and gives the reason, reading each option's full text rather than going by cost alone. The decision is printed whoever holds priority, because Arena often asks while the opponent's spell resolves. Choices between abilities (ordering triggers) aren't included.
- **An opponent's card she has seen stays known:** Arena keeps a revealed copy of an opponent's card she has seen while it stays hidden (a card tutored into their hand), and the snapshot lists those as `OPP revealed={…}` until Arena removes the copy, usually when the card is played. Their rules text comes with every line `watch` prints.

Neither gets a spoken alert of its own; the coach speaks about a revealed card only when it changes her plan. Prize events still get no decision lines (ADR 0164).

The parser change is the vendored file's eighth change (ADR 0166).

## Considered options

- **Ask her to read revealed cards out:** she didn't know what "collect evidence" meant on Deadly Cover-Up, which is the reason the coach needs the text.
- **Read choices in the TypeScript watcher from the raw log:** the parser already tracks every card's id and name, so a second tracker would duplicate it.
- **A separate spoken alert for every reveal:** more noise while her timer runs; the text already reaches the coach with the next line.
