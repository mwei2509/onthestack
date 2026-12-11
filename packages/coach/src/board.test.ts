import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { EXTRACTOR } from './paths.js';
import { pythonCommand, spawnPython } from './python.js';
import { parse } from './state.js';

// Small synthetic Arena logs, so these run in CI without the unlicensed fixtures.
const SANCTIFIER = 93636;
const PLAINS = 70001;
const AJANI = 70002;
const VONDAM = 70003;
const BOLT = 70004;
const MATCH = 'aaaaaaaa-0000-0000-0000-000000000000';

const int = (key: string, value: number) => ({ key, type: 'KeyValuePairValueType_int32', valueInt32: [value] });
const str = (key: string, value: string) => ({ key, type: 'KeyValuePairValueType_string', valueString: [value] });

function zone(zoneId: number, type: string, ownerSeatId: number | undefined, objectInstanceIds: number[]) {
  return { zoneId, type, visibility: 'Visibility_Public', ...(ownerSeatId ? { ownerSeatId } : {}), objectInstanceIds };
}

function card(instanceId: number, grpId: number, zoneId: number, seat: number, extra: Record<string, unknown> = {}) {
  return {
    instanceId,
    grpId,
    type: 'GameObjectType_Card',
    zoneId,
    visibility: 'Visibility_Public',
    ownerSeatId: seat,
    controllerSeatId: seat,
    cardTypes: ['CardType_Creature'],
    power: { value: 1 },
    toughness: { value: 2 },
    ...extra,
  };
}

// The parser works out which seat is the player from the only hand with readable names.
const myHandCard = card(290, PLAINS, 31, 1, { cardTypes: ['CardType_Land'] });

function zones(battlefield: number[], limbo: number[], graveyard: number[]) {
  return [
    zone(28, 'ZoneType_Battlefield', undefined, battlefield),
    zone(30, 'ZoneType_Limbo', undefined, limbo),
    zone(31, 'ZoneType_Hand', 1, [290]),
    zone(32, 'ZoneType_Library', 1, [500, 501, 502]),
    zone(33, 'ZoneType_Graveyard', 1, graveyard),
    zone(35, 'ZoneType_Hand', 2, [650]),
    zone(36, 'ZoneType_Library', 2, [600, 601, 602]),
    zone(37, 'ZoneType_Graveyard', 2, []),
  ];
}

const players = [1, 2].map((seat) => ({ systemSeatNumber: seat, lifeTotal: 20, teamId: seat, controllerSeatId: seat }));
const gameInfo = { matchID: MATCH, gameNumber: 1, stage: 'GameStage_Play', type: 'GameType_Duel', variant: 'GameVariant_Normal' };

function gameState(gameStateId: number, type: string, body: Record<string, unknown>) {
  const message = { type: 'GREMessageType_GameStateMessage', systemSeatIds: [1], msgId: gameStateId, gameStateId, gameStateMessage: { type, gameStateId, ...body } };
  return JSON.stringify({ transactionId: `t${gameStateId}`, timestamp: String(1796969721000 + gameStateId), greToClientEvent: { greToClientMessages: [message] } });
}

const mainPhase = (turnNumber: number) => ({ turnNumber, phase: 'Phase_Main1', step: 'Step_Unknown', activePlayer: 1, priorityPlayer: 1, decisionPlayer: 1 });

function log(...states: string[]): string {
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
  return [room, ...states, ''].join('\n');
}

async function liveSnapshot(text: string): Promise<string> {
  const dir = mkdtempSync(join(tmpdir(), 'coach-board-'));
  const logFile = join(dir, 'Player.log');
  const carddb = join(dir, 'stub.mtga');
  const stateFile = join(dir, 'live_state.txt');
  writeFileSync(logFile, text);
  execFileSync(pythonCommand(), ['-I', join(EXTRACTOR, '../../python/make_stub_carddb.py'), carddb, logFile]);
  const child = spawnPython([EXTRACTOR, '--no-progress', '--no-archive-db', '--live-state-file', stateFile, logFile, carddb]);
  let stderr = '';
  child.stderr?.on('data', (chunk: Buffer) => (stderr += chunk.toString('utf8')));
  const deadline = Date.now() + 10_000;
  while (!existsSync(stateFile) && Date.now() < deadline) await new Promise((r) => setTimeout(r, 100));
  await new Promise((r) => setTimeout(r, 500));
  child.kill();
  expect(stderr).toBe('');
  const snap = parse(readFileSync(stateFile, 'utf8'));
  expect(snap).not.toBeNull();
  return snap?.text ?? '';
}

const line = (text: string, prefix: string) => text.split('\n').find((l) => l.startsWith(prefix));

describe("the parser's live board", () => {
  it('drops a destroyed creature from the battlefield when Arena moves its old id to Limbo', async () => {
    // Arena gives the dead card a new id in the graveyard and re-sends the old id in Limbo.
    const text = await liveSnapshot(
      log(
        gameState(1, 'GameStateType_Full', {
          gameInfo,
          players,
          turnInfo: mainPhase(3),
          zones: zones([280], [], []),
          gameObjects: [card(280, SANCTIFIER, 28, 1), myHandCard],
          annotations: [{ id: 1, affectorId: 280, affectedIds: [280], type: ['AnnotationType_ZoneTransfer'], details: [int('zone_src', 27), int('zone_dest', 28), str('category', 'Resolve')] }],
        }),
        gameState(2, 'GameStateType_Diff', {
          turnInfo: mainPhase(3),
          zones: zones([], [280], [419]),
          gameObjects: [card(280, SANCTIFIER, 30, 1), card(419, SANCTIFIER, 33, 1)],
          annotations: [
            { id: 2, affectorId: 280, affectedIds: [280], type: ['AnnotationType_ObjectIdChanged'], details: [int('orig_id', 280), int('new_id', 419)] },
            { id: 3, affectorId: 700, affectedIds: [419], type: ['AnnotationType_ZoneTransfer'], details: [int('zone_src', 28), int('zone_dest', 33), str('category', 'Destroy')] },
          ],
        }),
        gameState(3, 'GameStateType_Diff', { turnInfo: mainPhase(3) }),
      ),
    );
    expect(line(text, 'ME zones')).toContain(`graveyard={Card ${SANCTIFIER}}`);
    expect(line(text, 'ME board')).toContain(' creature[-] ');
  }, 20_000);

  it("trusts Arena's battlefield list after an update Arena left out of its log", async () => {
    // A sweep moves too many cards for Arena's log, so it writes a notice instead of the
    // update. A later message lists the battlefield without the dead creature.
    const text = await liveSnapshot(
      log(
        gameState(1, 'GameStateType_Full', {
          gameInfo,
          players,
          turnInfo: mainPhase(11),
          zones: zones([280, 281], [], []),
          gameObjects: [card(280, SANCTIFIER, 28, 1), card(281, VONDAM, 28, 1), myHandCard],
          annotations: [{ id: 1, affectorId: 280, affectedIds: [280], type: ['AnnotationType_ZoneTransfer'], details: [int('zone_src', 27), int('zone_dest', 28), str('category', 'Resolve')] }],
        }),
        '[Message summarized because one or more GameStateMessages exceeded the 50 GameObject or 50 Annotation limit.]',
        gameState(3, 'GameStateType_Diff', { turnInfo: mainPhase(11), zones: [zone(28, 'ZoneType_Battlefield', undefined, [281]), zone(30, 'ZoneType_Limbo', undefined, [280])] }),
      ),
    );
    expect(line(text, 'ME board')).toContain(`creature[u={Card ${VONDAM} (1/2)}]`);
    expect(line(text, 'MISSED')).toBe(
      "MISSED {Arena left a large update out of its log on turn 11, so some cards' moves (deaths, mills, exiles) may be missing: trust the zone counts, and ask her if the board looks wrong}",
    );
  }, 20_000);

  it('says which attacker is going at which target, so a vigilant attacker is not taken for a blocker', async () => {
    const text = await liveSnapshot(
      log(
        gameState(1, 'GameStateType_Full', {
          gameInfo,
          players,
          turnInfo: { turnNumber: 10, phase: 'Phase_Combat', step: 'Step_DeclareBlock', activePlayer: 2, priorityPlayer: 1, decisionPlayer: 1 },
          zones: zones([280, 281, 660], [], []),
          gameObjects: [
            card(280, SANCTIFIER, 28, 1),
            card(281, AJANI, 28, 1, { cardTypes: ['CardType_Planeswalker'], power: undefined, toughness: undefined, loyalty: { value: 4 } }),
            card(660, VONDAM, 28, 2, { power: { value: 3 }, toughness: { value: 3 }, attackState: 'AttackState_Attacking', attackInfo: { targetId: 281 } }),
            myHandCard,
          ],
        }),
      ),
    );
    expect(line(text, 'COMBAT')).toBe(`COMBAT attacks={OPP: Card ${VONDAM} -> Card ${AJANI}} blocks={-}`);
  }, 20_000);

  it("says whose spell or ability each stack entry is", async () => {
    const stackZone = zone(27, 'ZoneType_Stack', undefined, [670, 671]);
    const text = await liveSnapshot(
      log(
        gameState(1, 'GameStateType_Full', {
          gameInfo,
          players,
          turnInfo: { turnNumber: 4, phase: 'Phase_Main1', step: 'Step_Unknown', activePlayer: 2, priorityPlayer: 1, decisionPlayer: 1 },
          zones: [...zones([280], [], []), stackZone],
          gameObjects: [
            card(280, SANCTIFIER, 28, 1),
            card(670, BOLT, 27, 2, { cardTypes: ['CardType_Instant'], power: undefined, toughness: undefined }),
            { instanceId: 671, grpId: 1001, type: 'GameObjectType_Ability', zoneId: 27, visibility: 'Visibility_Public', ownerSeatId: 1, controllerSeatId: 1, objectSourceGrpId: SANCTIFIER, parentId: 280 },
            myHandCard,
          ],
        }),
      ),
    );
    expect(line(text, 'STACK')).toBe(`STACK {OPP spell: Card ${BOLT}; ME ability: Card ${SANCTIFIER}}`);
  }, 20_000);

  it("names the cards she is asked to pick between, and the opponent's cards she has seen", async () => {
    // Extrapolate the Impossible reveals two cards from outside the game and she picks the one
    // they get. Arena keeps a revealed copy of the picked card while it sits in their hand.
    const revealedZone = zone(40, 'ZoneType_Revealed', 2, [680]);
    const limbo = zone(30, 'ZoneType_Limbo', undefined, [670, 671]);
    const select = {
      type: 'GREMessageType_SelectNReq',
      systemSeatIds: [1],
      msgId: 3,
      gameStateId: 2,
      selectNReq: { minSel: 1, maxSel: 1, context: 'SelectionContext_Resolution', ids: [670, 671], idType: 'IdType_InstanceId', sourceId: 672 },
    };
    const text = await liveSnapshot(
      log(
        gameState(1, 'GameStateType_Full', {
          gameInfo,
          players,
          turnInfo: { turnNumber: 9, phase: 'Phase_Main1', step: 'Step_Unknown', activePlayer: 2, priorityPlayer: 1, decisionPlayer: 1 },
          zones: [...zones([280], [], []).filter((z) => z.zoneId !== 30), limbo, revealedZone, zone(27, 'ZoneType_Stack', undefined, [672])],
          gameObjects: [
            card(280, SANCTIFIER, 28, 1),
            card(670, VONDAM, 30, 2),
            card(671, BOLT, 30, 2),
            card(672, AJANI, 27, 2, { cardTypes: ['CardType_Sorcery'], power: undefined, toughness: undefined }),
            card(680, BOLT, 40, 2, { cardTypes: ['CardType_Instant'], power: undefined, toughness: undefined }),
            myHandCard,
          ],
        }),
        JSON.stringify({ transactionId: 't3', timestamp: '1796969721003', greToClientEvent: { greToClientMessages: [select] } }),
      ),
    );
    expect(line(text, 'CHOICE')).toBe(`CHOICE source={Card ${AJANI}} choose=1 options={Card ${VONDAM}; Card ${BOLT}}`);
    expect(line(text, 'OPP revealed')).toBe(`OPP revealed={Card ${BOLT}}`);
  }, 20_000);
});
