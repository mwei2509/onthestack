import { describe, expect, it, vi } from 'vitest';
import type { DeckCard, DeckDetail, DraftResult } from './api.js';
import { draftUntilDone, withKnown } from './drafting.js';

const batch = (drafted: number, remaining: number, capped = false): DraftResult => ({ drafted, remaining, capped, failed: 0 });
const answers = (...results: (DraftResult | Error)[]) => {
  const draft = vi.fn<() => Promise<DraftResult>>();
  for (const r of results) draft.mockImplementationOnce(() => (r instanceof Error ? Promise.reject(r) : Promise.resolve(r)));
  return draft;
};

describe('draftUntilDone (ADR 0150)', () => {
  it('asks for batches until none remain, refreshing after each', async () => {
    const draft = answers(batch(10, 12), batch(10, 2), batch(2, 0));
    const onBatch = vi.fn();
    await draftUntilDone(draft, onBatch, new AbortController().signal);
    expect(draft).toHaveBeenCalledTimes(3);
    expect(onBatch).toHaveBeenCalledTimes(3);
  });

  it('stops at the daily cap', async () => {
    const draft = answers(batch(4, 20, true));
    await draftUntilDone(draft, vi.fn(), new AbortController().signal);
    expect(draft).toHaveBeenCalledTimes(1);
  });

  it('stops when a batch writes nothing, and does not refresh', async () => {
    const draft = answers({ drafted: 0, remaining: 5, capped: false, failed: 5 });
    const onBatch = vi.fn();
    await draftUntilDone(draft, onBatch, new AbortController().signal);
    expect(draft).toHaveBeenCalledTimes(1);
    expect(onBatch).not.toHaveBeenCalled();
  });

  it('stops quietly on a failed request', async () => {
    const draft = answers(new Error('offline'));
    await expect(draftUntilDone(draft, vi.fn(), new AbortController().signal)).resolves.toBeUndefined();
  });

  it('stops when the page goes away, without refreshing', async () => {
    const controller = new AbortController();
    const draft = vi.fn(() => {
      controller.abort();
      return Promise.resolve(batch(10, 30));
    });
    const onBatch = vi.fn();
    await draftUntilDone(draft, onBatch, controller.signal);
    expect(draft).toHaveBeenCalledTimes(1);
    expect(onBatch).not.toHaveBeenCalled();
  });
});

describe('withKnown', () => {
  const card = (oracleId: string, known: boolean) => ({ oracleId, name: oracleId, known }) as DeckCard;
  const deck = (name: string, cards: DeckCard[]) => ({ id: 'd', name, cards }) as DeckDetail;

  it('takes known from the fresh copy and keeps everything else', () => {
    const shown = deck('Renamed just now', [card('a', false), card('b', false)]);
    const fresh = deck('Old name', [card('a', true)]);
    expect(withKnown(shown, fresh)).toEqual(deck('Renamed just now', [card('a', true), card('b', false)]));
  });
});
