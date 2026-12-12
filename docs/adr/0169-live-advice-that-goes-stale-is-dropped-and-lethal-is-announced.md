# Live advice that goes stale is dropped, warnings aren't, and lethal is announced

Status: Proposed (decided with Melissa, 2026-12-12, in the session building the arena coach; waiting for her to read this ADR)

Live tips (ADR 0165) can take seconds to write, and the game moves on meanwhile: a tip once told her to block with creatures that were already gone. Two kinds of advice are treated differently:

- **Do-it-now advice is dropped when it's stale.** Every `watch` event carries a sequence number, and `coach say --if-current N` speaks only if no newer event has arrived since event N. The coach uses it for advice tied to a moment: what to play, how to block, what to respond with.
- **Warnings about the opponent are always spoken.** "Don't let Mako snowball", "that's their engine", "a board wipe could be coming" stay true after the moment passes, so they're spoken however late. The coach keeps a short running list of the opponent's threats and likely tricks in the conversation, and brings the relevant one back when it matters ("remember the wipe: hold two creatures back"). The review checks whether its warnings held up.
- **Lethal gets its own event.** When the facts show lethal on board for either side, `watch` prints `lethal: …` right away, once per side per turn, even when it isn't a decision point. Prize events still get no live events (ADR 0164).

## Considered options

- **Drop all advice once it's stale:** she wants the warnings about what the opponent is doing even when they arrive late.
- **Speak everything as it arrives:** a late "block with Haliya" after combat is worse than silence.
