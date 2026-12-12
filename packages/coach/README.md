# Arena coach

A personal coach for MTG Arena (ADRs 0164–0166). Claude Code does the coaching, in a normal
conversation on your Claude plan, through the `arena-coach` skill
(`.claude/skills/arena-coach/SKILL.md`). This package reads the game from Arena's log and
hands Claude what it needs. Live tips in every queue except prize events, and a
review after every game.

- **A coach over your shoulder, read aloud:** what each card the opponent plays is for, a
  block call when they attack, your main phase with what to hold up for their turn, and an
  instant-speed play on their end step when there is one.
- **Every card revealed to you, read:** when you pick between cards (the two an opponent's
  Extrapolate the Impossible reveals), the coach reads both and calls it, and the opponent's
  cards you've seen stay known while they're in their hand.
- **Talk back** in the chat ("shouldn't I wait for offspring?"). It's one conversation, so
  the coach remembers what it told you, and after a game you can talk the review over.
- **Card text from Arena's own card database** for your deck and every card in play, with
  Scryfall's type lines and reminder text added (ADR 0170), so the coach doesn't guess at new
  or digital-only cards or keywords.
- **Postgame reviews** saved as Markdown in `~/.arena-coach/reviews/`. Each game's practice
  focus goes into `~/.arena-coach/practice.md`, so later reviews can spot repeats or progress.

It only sees what you could see at the table. The opponent's hand is a count, and their
screen name is removed before anything reaches Claude. Prize events (Arena Open, Arena
Direct, Qualifiers, Championships) get no live tips, only the review; `watch` never reports
decision points there (`src/policy.ts`).

## Setup (Mac)

1. In Arena, turn on **Settings → Account → Detailed Logs (Plugin Support)** and restart it.
2. Build it and check that everything is found:
   ```sh
   pnpm --filter @onthestack/coach build
   node packages/coach/dist/index.js check
   ```
3. To ask questions out loud, turn on **System Settings → Keyboard → Dictation**, press the
   dictation shortcut in Claude Code, speak, and press Return.

`python3` runs the vendored log parser (`vendor/`). macOS's own Python 3.9 is enough;
`ARENA_COACH_PYTHON` points it at another. `ARENA_COACH_VOICE` and `ARENA_COACH_RATE` pick
the voice and speed for `say`.

## Use

Start Claude Code in the repo and say "coach me" (or `/arena-coach`) before you queue up,
or "review my last game" afterwards. Live tips are fastest on Sonnet (`claude --model sonnet`,
or `/model` in the session); reviews are always written by an Opus subagent.

`coach say` uses `ARENA_COACH_VOICE` (any name from `say -v '?'`), or your Mac's system
voice when it's unset. Better voices, Siri's included, are in **System Settings →
Accessibility → Spoken Content → System voice → Manage Voices**; choose one there as the
system voice and leave `ARENA_COACH_VOICE` unset.

The skill drives these commands, which also work by hand (`stx coach <command>`, or
`node packages/coach/dist/index.js <command>` before `stx` has it):

| Command | What it prints |
| --- | --- |
| `watch` | One line per queue, game start and game end; outside prize events, also per decision point, card the opponent plays, opponent's end step and lethal on board, each numbered and with the game, its facts and its cards' rules text |
| `state [--json]` | The current game, its facts and its cards' rules text while `watch` runs; `--json` for the structured snapshot |
| `deck` | The deck you last queued with, with rules text |
| `transcript [--game n]` | A finished game turn by turn, with rules text |
| `practice` | The practice focuses from your last few reviews |
| `save-review [--game n]` | Saves a review read from stdin |
| `say [--if-current N] <text>` | Reads text aloud without waiting, cutting off anything still being read; with `--if-current`, only if `watch` hasn't printed a newer event than N |
| `replay <log> --out <file>` | Writes a saved log into a fake Player.log at game speed |
| `mcp` | Serves the game, card text, events, deck, transcripts and practice log over MCP (stdio), read-only |
| `cards [--refresh]` | The cached Scryfall card data (type lines, reminder text) joined to Arena's cards; `watch` refreshes it weekly |
| `check` | Whether Arena's log, card database and Python are found |

### From Claude Desktop or another Claude Code session (MCP)

`arena-coach mcp` serves what the coach knows as read-only MCP tools (`get_game_state`,
`get_card`, `get_events_since`, `get_deck`, `get_transcript`, `get_practice`; ADR 0171).
Live coaching still needs a Claude Code session running the skill, since only that can speak
up without being asked; the MCP server is for asking about a game in Claude Desktop, between
turns or after it. `watch` has to be running in the coaching session for the live tools.

Build the coach first (`pnpm --filter @onthestack/coach build`), then:

- **Claude Code:** `claude mcp add --scope user arena-coach -- node ~/Development/onthestack/packages/coach/dist/index.js mcp`
- **Claude Desktop:** add to `~/Library/Application Support/Claude/claude_desktop_config.json`, with
  the full path to `node` (`which node`):

  ```json
  {
    "mcpServers": {
      "arena-coach": {
        "command": "/full/path/to/node",
        "args": ["/Users/<you>/Development/onthestack/packages/coach/dist/index.js", "mcp"]
      }
    }
  }
  ```

  Whether Desktop's voice mode calls local tools isn't documented; try asking it about the
  game out loud.

### Try it without playing

```sh
pnpm --filter @onthestack/coach fixtures     # two sample logs and a placeholder card database
LOG=/tmp/Player.log CARDDB=packages/coach/fixtures/stub.mtga node packages/coach/dist/index.js watch &
node packages/coach/dist/index.js replay packages/coach/fixtures/tabi-cat-room.log --out /tmp/Player.log
```

To try the whole skill, start Claude Code with `LOG` and `CARDDB` set the same way and say
"coach me", then run the replay in another terminal. The placeholder card names
("Card 94886") make the advice meaningless, so try your own saved log with your real card
database too: `~/Library/Logs/Wizards Of The Coast/MTGA/Player-prev.log`.

The sample logs have no license, so they're downloaded rather than committed, and the tests
that use them are skipped until you run `fixtures`.

## Known limits

- A tip takes a few seconds: Claude reads the board, writes the tip, then speaks it. Most of
  that is the model thinking, so the model choice matters more than anything in this package.
- Questions go into Claude Code, so it needs focus while you dictate. A push-to-talk hotkey
  that works while Arena has focus is the obvious next step.
- Coaching counts against your Claude plan's usage limits.
- The parser learns new log events from real games; unusual cards can show gaps.
