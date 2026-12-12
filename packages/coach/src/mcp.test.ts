import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CardReference } from './cards.js';
import { cards as named, game, permanent, player } from './game-fixture.js';
import { createMcpServer } from './mcp.js';

const reference = new CardReference([{ grpId: 1, name: 'Erode', manaCost: 'oW', power: null, toughness: null, abilityTexts: ['Destroy target creature or planeswalker.'] }]);

let home: string;
beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), 'coach-mcp-'));
  process.env.ARENA_COACH_HOME = home;
});
afterEach(() => {
  delete process.env.ARENA_COACH_HOME;
});

async function connect() {
  const server = createMcpServer({ playerLog: join(home, 'Player.log'), carddb: join(home, 'none.mtga'), cards: async () => reference });
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  await server.connect(serverSide);
  const client = new Client({ name: 'test', version: '0' });
  await client.connect(clientSide);
  return client;
}

async function call(client: Client, name: string, args: Record<string, unknown> = {}) {
  const result = await client.callTool({ name, arguments: args });
  return (result.content as { text: string }[])[0]?.text ?? '';
}

describe('the MCP server', () => {
  it('lists its read-only tools', async () => {
    const client = await connect();
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual(['get_card', 'get_deck', 'get_events_since', 'get_game_state', 'get_practice', 'get_transcript']);
  });

  it('serves the watched game as text or JSON, card text and events', async () => {
    writeFileSync(
      join(home, 'live_game.json'),
      JSON.stringify(game({ players: { me: player({ hand: named('Erode') }), opponent: player() }, battlefield: [permanent('Bloodghast', 'opponent')] })),
    );
    writeFileSync(join(home, 'events.jsonl'), ['game started', 'decision turn 5: main_phase'].map((t, i) => JSON.stringify({ event: i + 1, text: t })).join('\n') + '\n');
    const client = await connect();
    expect(await call(client, 'get_game_state')).toContain('Hand (1): Erode {W}.');
    expect(JSON.parse(await call(client, 'get_game_state', { format: 'json' })).battlefield[0].name).toBe('Bloodghast');
    expect(await call(client, 'get_card', { name: 'Erode' })).toBe('- Erode: {W} | Destroy target creature or planeswalker.');
    expect(await call(client, 'get_events_since', { after: 1 })).toBe('#2 decision turn 5: main_phase');
  });

  it('says so when nothing is being watched', async () => {
    const client = await connect();
    expect(await call(client, 'get_game_state')).toMatch(/^No game is being watched/);
    expect(await call(client, 'get_practice')).toBe('No practice focuses yet.');
  });
});
