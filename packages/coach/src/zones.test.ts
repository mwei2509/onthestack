import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { EXTRACTOR } from './paths.js';
import { pythonCommand, spawnPython } from './python.js';
import { parse } from './state.js';

const SANCTIFIER = 93636;
const PLAINS = 70001;
const MATCH = 'aaaaaaaa-0000-0000-0000-000000000000';

const int = (key: string, value: number) => ({ key, type: 'KeyValuePairValueType_int32', valueInt32: [value] });
const str = (key: string, value: string) => ({ key, type: 'KeyValuePairValueType_string', valueString: [value] });

function zone(zoneId: number, type: string, ownerSeatId: number | undefined, objectInstanceIds: number[]) {
  return { zoneId, type, visibility: 'Visibility_Public', ...(ownerSeatId ? { ownerSeatId } : {}), objectInstanceIds };
}

function creature(instanceId: number, zoneId: number) {
  return {
    instanceId,
    grpId: SANCTIFIER,
    type: 'GameObjectType_Card',
    zoneId,
    visibility: 'Visibility_Public',
    ownerSeatId: 1,
    controllerSeatId: 1,
    cardTypes: ['CardType_Creature'],
    power: { value: 1 },
    toughness: { value: 2 },
  };
}

function gameState(gameStateId: number, type: string, body: Record<string, unknown>) {
  const message = { type: 'GREMessageType_GameStateMessage', systemSeatIds: [1], msgId: gameStateId, gameStateId, gameStateMessage: { type, gameStateId, ...body } };
  return JSON.stringify({ transactionId: `t${gameStateId}`, timestamp: String(1796969721000 + gameStateId), greToClientEvent: { greToClientMessages: [message] } });
}

const turn = (turnNumber: number) => ({
  turnNumber,
  phase: 'Phase_Main1',
  step: 'Step_Unknown',
  activePlayer: 1,
  priorityPlayer: 1,
  decisionPlayer: 1,
});

/**
 * A creature resolves onto the battlefield, then is destroyed: Arena gives the card a new id in
 * the graveyard and re-sends the old id in Limbo, without deleting it.
 */
function destroyedCreatureLog(): string {
  const players = [1, 2].map((seat) => ({ systemSeatNumber: seat, lifeTotal: 20, teamId: seat, controllerSeatId: seat }));
  const room = JSON.stringify({
    transactionId: 't0',
    timestamp: '1796969720000',
    matchGameRoomStateChangedEvent: {
      gameRoomInfo: {
        gameRoomConfig: {
          reservedPlayers: [
            { playerName: 'Me', systemSeatId: 1, teamId: 1, eventId: 'Play' },
            { playerName: 'Opp', systemSeatId: 2, teamId: 2, eventId: 'Play' },
          ],
          matchId: MATCH,
        },
        stateType: 'MatchGameRoomStateType_Playing',
      },
    },
  });
  const zones = (battlefield: number[], limbo: number[], graveyard: number[]) => [
    zone(28, 'ZoneType_Battlefield', undefined, battlefield),
    zone(30, 'ZoneType_Limbo', undefined, limbo),
    zone(31, 'ZoneType_Hand', 1, [290]),
    zone(32, 'ZoneType_Library', 1, [500, 501, 502]),
    zone(33, 'ZoneType_Graveyard', 1, graveyard),
    zone(35, 'ZoneType_Hand', 2, [650]),
    zone(36, 'ZoneType_Library', 2, [600, 601, 602]),
    zone(37, 'ZoneType_Graveyard', 2, []),
  ];
  return [
    room,
    gameState(1, 'GameStateType_Full', {
      gameInfo: { matchID: MATCH, gameNumber: 1, stage: 'GameStage_Play', type: 'GameType_Duel', variant: 'GameVariant_Normal' },
      players,
      turnInfo: turn(3),
      zones: zones([280], [], []),
      gameObjects: [creature(280, 28), { ...creature(290, 31), grpId: PLAINS, cardTypes: ['CardType_Land'] }],
      annotations: [{ id: 1, affectorId: 280, affectedIds: [280], type: ['AnnotationType_ZoneTransfer'], details: [int('zone_src', 27), int('zone_dest', 28), str('category', 'Resolve')] }],
    }),
    gameState(2, 'GameStateType_Diff', {
      turnInfo: turn(3),
      zones: zones([], [280], [419]),
      gameObjects: [creature(280, 30), creature(419, 33)],
      annotations: [
        { id: 2, affectorId: 280, affectedIds: [280], type: ['AnnotationType_ObjectIdChanged'], details: [int('orig_id', 280), int('new_id', 419)] },
        { id: 3, affectorId: 700, affectedIds: [419], type: ['AnnotationType_ZoneTransfer'], details: [int('zone_src', 28), int('zone_dest', 33), str('category', 'Destroy')] },
      ],
    }),
    gameState(3, 'GameStateType_Diff', { turnInfo: turn(3) }),
    '',
  ].join('\n');
}

describe("the parser's board", () => {
  it('drops a destroyed creature from the battlefield when Arena moves its old id to Limbo', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'coach-zones-'));
    const log = join(dir, 'Player.log');
    const carddb = join(dir, 'stub.mtga');
    const stateFile = join(dir, 'live_state.txt');
    writeFileSync(log, destroyedCreatureLog());
    execFileSync(pythonCommand(), ['-I', join(EXTRACTOR, '../../python/make_stub_carddb.py'), carddb, log]);
    const child = spawnPython([EXTRACTOR, '--no-progress', '--no-archive-db', '--live-state-file', stateFile, log, carddb]);
    let stderr = '';
    child.stderr?.on('data', (chunk: Buffer) => (stderr += chunk.toString('utf8')));
    const deadline = Date.now() + 10_000;
    while (!existsSync(stateFile) && Date.now() < deadline) await new Promise((r) => setTimeout(r, 100));
    await new Promise((r) => setTimeout(r, 500));
    child.kill();
    expect(stderr).toBe('');
    const snap = parse(readFileSync(stateFile, 'utf8'));
    const mine = snap?.text.split('\n').filter((line) => line.startsWith('ME '));
    expect(mine?.find((line) => line.startsWith('ME zones'))).toContain(`graveyard={Card ${SANCTIFIER}}`);
    expect(mine?.find((line) => line.startsWith('ME board'))).toContain(' creature[-] ');
  }, 20_000);
});
