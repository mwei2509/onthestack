# The Shared screen's log panel pins what's open and follows the newest entry

Status: Accepted (decided with Melissa, 2026-12-02, in the session fixing #209)

The Shared screen stays one screen tall, and its "This turn" panel scrolls inside itself instead of making the page taller. The reading's open questions and the open readback notes are pinned above the scrolling log, always visible, taking at most half the panel (it scrolls on its own past that). They're no longer at the top of the log itself. The log below follows the newest entry as the turn goes on, unless someone has scrolled up to read something older; scrolling back to the bottom resumes following.

On a narrow screen, where the panel sits under the seats, the page scrolls as before and the panel keeps its cap of 40% of the screen's height.

Following the newest entry with questions still inside the log was rejected: they'd scroll out of view, and the table answers them from this screen (ADR 0107). Only scrolling, without following, was rejected because the newest entry is what the table looks for.
