import { existsSync, readFileSync } from 'node:fs';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import type { CardReference } from './cards.js';
import { decisionPoint } from './decisions.js';
import { readGame, withOracleIds } from './game.js';
import { dataDir, eventLogFile, liveGameFile } from './paths.js';
import { latestDeck, readTail } from './policy.js';
import { pastPractice, playOrDraw, transcript } from './transcript.js';
import { describeGame } from './watch.js';

export interface McpSources {
  playerLog: string;
  carddb: string;
  /** Loaded once, on the first call that needs card text. */
  cards: () => Promise<CardReference>;
}

const text = (body: string) => ({ content: [{ type: 'text' as const, text: body }] });

/**
 * Read-only tools over what the coach already knows (ADR 0171), for Claude Code or Claude
 * Desktop: the current game, card text, watch's events, the deck, finished games and the
 * practice log. Nothing here changes a game or saves anything.
 */
export function createMcpServer({ playerLog, carddb, cards }: McpSources): McpServer {
  const server = new McpServer({ name: 'arena-coach', version: '0.1.0' });

  server.registerTool(
    'get_game_state',
    {
      description:
        "The MTG Arena game being watched: the board, both players' zones, the stack, facts worked out in code (mana, castable cards, power, lethal) and every card's rules text. Needs `arena-coach watch` running.",
      inputSchema: { format: z.enum(['text', 'json']).default('text').describe('text for reading, json for the structured snapshot') },
    },
    async ({ format }) => {
      const game = readGame(liveGameFile());
      if (!game) return text('No game is being watched. Start `arena-coach watch` and play a game.');
      const reference = await cards();
      if (format === 'json') return text(JSON.stringify(withOracleIds(game, (grpId) => reference.oracleIdOf(grpId)), null, 1));
      const kind = decisionPoint(game);
      return text(`${describeGame(game, reference)}\nDecision point: ${kind ?? 'none'}`);
    },
  );

  server.registerTool(
    'get_card',
    {
      description: "A card's cost, type line and rules text, from Arena's card database with Scryfall's reminder text.",
      inputSchema: { name: z.string().describe("the card's full name, e.g. Moseo, Vein's New Dean") },
    },
    async ({ name }) => {
      const line = (await cards()).linesFor([name]);
      return text(line || `No card named "${name}" in Arena's card database.`);
    },
  );

  server.registerTool(
    'get_events_since',
    {
      description: 'What `arena-coach watch` reported after a given event number: decisions, the opponent\'s plays, end steps, lethal and game ends.',
      inputSchema: { after: z.number().int().min(0).default(0).describe('the last event number already seen; 0 for all') },
    },
    async ({ after }) => {
      const file = eventLogFile();
      if (!existsSync(file)) return text('No events yet. Start `arena-coach watch`.');
      const events = readFileSync(file, 'utf8')
        .split('\n')
        .filter(Boolean)
        .map((line) => JSON.parse(line) as { event: number; text: string })
        .filter((e) => e.event > after);
      return text(events.length ? events.map((e) => `#${e.event} ${e.text}`).join('\n\n') : `Nothing after event ${after}.`);
    },
  );

  server.registerTool('get_deck', { description: "Her decklist for the game being watched (or the last one she queued with), with each card's rules text." }, async () => {
    const watched = readGame(liveGameFile())?.deck;
    const deck = watched?.length ? watched : existsSync(playerLog) ? latestDeck(readTail(playerLog)) : null;
    if (!deck?.length) return text('No deck yet. Queue up for a game first.');
    return text((await cards()).decklist(deck));
  });

  server.registerTool(
    'get_transcript',
    {
      description: 'A finished game turn by turn, with whether she was on the play or the draw and its cards\' rules text.',
      inputSchema: { game: z.number().int().min(1).default(1).describe('1 = most recent game, 2 = the one before, ...') },
    },
    async ({ game }) => {
      const body = await transcript(playerLog, carddb, game);
      const reference = await cards();
      const order = playOrDraw(body);
      return text([body.trim(), order ? `She was on the ${order}.` : '', reference.linesFor(reference.namesIn(body))].filter(Boolean).join('\n\n'));
    },
  );

  server.registerTool('get_practice', { description: 'The practice focuses from her last few reviews.' }, async () => {
    const focuses = pastPractice(dataDir());
    return text(focuses.length ? focuses.map((f) => `- ${f}`).join('\n') : 'No practice focuses yet.');
  });

  return server;
}
