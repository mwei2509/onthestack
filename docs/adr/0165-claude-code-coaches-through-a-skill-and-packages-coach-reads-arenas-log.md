# Claude Code coaches through a skill, and packages/coach reads Arena's log

Status: Accepted (decided with Melissa, 2026-12-10, in the session porting arena-coach to TypeScript)

Amended by ADR 0168 (`watch` follows a JSON snapshot of the game), ADR 0169 (stale advice and lethal alerts) and ADR 0171 (a local MCP server).

The arena coach (ADR 0164) is a conversation with Claude Code, not a program that calls Claude. Melissa starts Claude Code in the repo and says "coach me" or "review my last game". The `arena-coach` skill (`.claude/skills/arena-coach/SKILL.md`) holds the coaching instructions carried over from the Python prototype `arena-coach`, and drives a small TypeScript package, `packages/coach`, that reads Arena's log on her Mac and is never deployed:

- **`watch`** follows the log and prints one line per event: the queue, a game starting, a decision point and a game ending. The skill runs it with Claude Code's Monitor tool, so each line arrives in the conversation. It never prints decision points in prize events, so the rule that live tips stay out of them (ADR 0164) is enforced in code, not in the prompt.
- **`state`, `deck` and `transcript`** print the current game, the decklist or a finished game, each with its cards' rules text from Arena's card database.
- **`save-review` and `practice`** write reviews and the practice log as Markdown to `~/.arena-coach/` (`ARENA_COACH_HOME` overrides it), outside the repo, and read the practice log back.
- **`say`** reads a tip aloud with macOS's built-in `say` and returns at once, cutting off anything still being read.
- **`replay`** writes a saved log into a fake Player.log at game speed, to try it without playing. **`check`** reports the paths, logging and Python.

Melissa talks to the coach in the conversation itself, typing or dictating with macOS Dictation, and after a game she can talk the review over. The coaching runs on her Claude plan's usage, with no API key and no `@anthropic-ai/sdk` dependency. `stx coach <command>` forwards to `packages/coach`'s built entry point, and the skill runs that entry point directly, so it works in any checkout with a coach build.

The sample Arena logs its end-to-end tests use come from a repo without a license, so they are downloaded for local use and never committed. Those tests are skipped when the logs aren't there, which includes CI.

## Considered options

- **A CLI that calls the Claude API (the prototype's design):** faster tips and a tighter voice loop, but every tip and review is paid per token on her API key, and a review can't be talked over afterwards.
- **The CLI calling headless Claude Code (`claude -p`):** keeps the CLI's voice loop on her plan, but adds a few seconds per call to start Claude Code, and still isn't a conversation.
- **A command inside `packages/cli`:** less setup, but `packages/cli` holds the repo's dev tooling, and the coach is a separate tool.
- **A page on onthestack.gg:** Arena's log is a local file a Worker can't read, and the coach should stay away from the companion for now (ADR 0164). A page for saved reviews can come later with its own ADR.
