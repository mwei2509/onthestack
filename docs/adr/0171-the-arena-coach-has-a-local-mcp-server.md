# The arena coach has a local MCP server

Status: Proposed (decided with Melissa, 2026-12-12, in the session building the arena coach; waiting for her to read this ADR)

The coach's commands print text for the skill to read. An MCP server lets any Claude app ask for the game directly, including Claude Desktop, where she can ask about a game without a Claude Code session.

- **`packages/coach` gets a stdio MCP server,** started with `arena-coach mcp` (and `stx coach mcp`), using `@modelcontextprotocol/sdk`. Its tools read what the coach already has: `get_game_state` (the current game, its facts and card text, or the JSON), `get_card` (a card's text by name), `get_events_since` (the events `watch` printed after a sequence number), `get_deck`, `get_transcript` (a finished game) and `get_practice`. It only reads; nothing in it changes a game or saves a review.
- **Claude Code stays the live coach.** Only a Claude Code session can speak up unprompted, because `watch` events start a turn without her saying anything; Claude Desktop answers only when she asks. The skill can use the MCP tools in place of shelling out to commands, and Desktop can use the same server for questions between turns or after a game. Whether Desktop's voice mode calls local tools isn't documented; she'll try it.
- **No custom voice app.** Claude Code's `/voice` push-to-talk covers talking back, and a custom app would mean paying per token through the API.

## Considered options

- **Commands only:** works for Claude Code, but Desktop can't run them.
- **A custom voice app on the Claude API:** proactive and fast, but paid per token, and a large new piece to build.
