import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { Command } from 'commander';
import { CardReference } from '../cards.js';
import { createMcpServer } from '../mcp.js';
import { resolvePaths, withPathOptions, type PathOptions } from './options.js';

export const mcpCommand = withPathOptions(new Command('mcp'))
  .description('Serve the game, card text and reviews to Claude Code or Claude Desktop over MCP (stdio, ADR 0171)')
  .action(async (options: PathOptions) => {
    const { log, carddb } = resolvePaths(options);
    let loaded: Promise<CardReference> | null = null;
    const server = createMcpServer({ playerLog: log, carddb, cards: () => (loaded ??= CardReference.load(carddb)) });
    // stdout carries the protocol, so nothing else may print to it.
    await server.connect(new StdioServerTransport());
  });
