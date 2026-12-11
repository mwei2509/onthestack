import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { cardNames, decisionKey, decisionPoint, parse, splitNames } from './state.js';

const SAMPLE = readFileSync(new URL('./sample-state.txt', import.meta.url), 'utf8');

function snapshot(text: string) {
  const snap = parse(text);
  if (!snap) throw new Error('sample did not parse');
  return snap;
}

describe('parse', () => {
  it('reads the header and life lines, and drops the opponent screen name', () => {
    const snap = snapshot(SAMPLE);
    expect([snap.turn, snap.active, snap.priority, snap.myHand]).toEqual([11, 'OPP', 'OPP', 2]);
    expect(snap.life).toEqual({ ME: '17', OPP: '15' });
    expect(snap.text).not.toContain('Tabi_Cat');
    expect(snap.text).toContain('5 unknown cards');
  });

  it('ignores a file the parser is still writing', () => {
    expect(parse(SAMPLE.replace('END_STATE', ''))).toBeNull();
    expect(parse('')).toBeNull();
  });
});

describe('cardNames', () => {
  it('finds every named card, including tokens, and skips hidden cards', () => {
    const names = cardNames(SAMPLE);
    expect(names).toContain('Card 105178');
    expect(names).toContain('Card 87244');
    expect(names).toContain('Card 92311');
    expect(names.some((n) => n.includes('unknown'))).toBe(false);
    expect(new Set(names).size).toBe(names.length);
  });

  it('keeps semicolons inside a card annotation', () => {
    expect(splitNames('{2x Foo; Bar (1/1; deathtouch); Token Baz [x; y]; -}')).toEqual(['Foo', 'Bar', 'Baz']);
  });
});

describe('decisionPoint', () => {
  const base = SAMPLE.replace('OPP(Tabi_Cat) life', 'OPP life');

  it('tips at my main phase, my blocks, the mulligan and the opponent spells', () => {
    const mine = base.replace('active=OPP(Tabi_Cat) priority=OPP(Tabi_Cat)', 'active=ME priority=ME');
    expect(decisionPoint(snapshot(mine))).toBe('main_phase');

    const blocks = base.replace(
      'phase=pre_combat_main active=OPP(Tabi_Cat) priority=OPP(Tabi_Cat)',
      'phase=declare_blockers active=OPP priority=ME',
    );
    expect(decisionPoint(snapshot(blocks))).toBe('blocks');

    expect(decisionPoint(snapshot(base.replace('turn=11', 'turn=0')))).toBe('mulligan');

    const respond = base
      .replace('active=OPP(Tabi_Cat) priority=OPP(Tabi_Cat)', 'active=OPP priority=ME')
      .replace('END_STATE', 'STACK {Card 1}\nEND_STATE');
    expect(decisionPoint(snapshot(respond))).toBe('respond');
  });

  it('asks for a pick between cards, even mid-way through the opponent spell', () => {
    const choice = base.replace('END_STATE', 'STACK {OPP spell: Card 1}\nCHOICE source={Card 1} choose=1 options={Card 2; Card 3}\nEND_STATE');
    const snap = snapshot(choice);
    expect(snap.choice).toBe('source={Card 1} choose=1 options={Card 2; Card 3}');
    expect(decisionPoint(snap)).toBe('choice');
    expect(cardNames(choice)).toEqual(expect.arrayContaining(['Card 1', 'Card 2', 'Card 3']));
  });

  it("stays quiet when it's not my priority", () => {
    expect(decisionPoint(snapshot(base))).toBeNull();
  });

  it('gives a new respond key for each new stack', () => {
    const snap = snapshot(base);
    expect(decisionKey({ ...snap, stack: 'A' }, 'respond')).not.toBe(decisionKey({ ...snap, stack: 'B' }, 'respond'));
    expect(decisionKey({ ...snap, stack: 'A' }, 'main_phase')).toBe(decisionKey({ ...snap, stack: 'B' }, 'main_phase'));
  });

  it('finds card names on the labelled stack and in the combat line', () => {
    const text = [
      'STACK {OPP spell: Blasphemous Edict; ME ability: Hinterland Sanctifier}',
      'COMBAT attacks={OPP: Syr Vondam, Sunstar Exemplar -> Ajani Resolute; OPP: Bloodghast -> ME} blocks={ME: Haliya, Guided by Light -> Bloodghast}',
    ].join('\n');
    expect(cardNames(text)).toEqual([
      'Blasphemous Edict',
      'Hinterland Sanctifier',
      'Syr Vondam, Sunstar Exemplar',
      'Ajani Resolute',
      'Bloodghast',
      'Haliya, Guided by Light',
    ]);
  });
});

