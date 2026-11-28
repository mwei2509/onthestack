import { mkdirSync, writeFileSync } from 'node:fs';
import { afterAll, describe, expect, it } from 'vitest';
import { costOf, providersFromEnv } from '../../evals/providers.js';
import { draftTranslation, toTranslation } from '../translate.js';
import { TRANSLATION_CASES } from './cases.js';
import { scoreTranslation, type TranslationScore } from './score.js';

interface Row {
  provider: string;
  card: string;
  score: TranslationScore;
  tokens: number;
  cost: number;
  error?: string;
}

const providers = providersFromEnv(process.env);
const rows: Row[] = [];

if (providers.length === 0) {
  it.skip('no provider keys set: see packages/interpreter/README.md', () => {});
}

describe.each(providers.map((p) => [p.id, p] as const))('Translations: %s', (providerId, provider) => {
  it.each(TRANSLATION_CASES.map((c) => [c.card.name, c] as const))('%s', async (_name, c) => {
    const drafted = await draftTranslation(provider, c.card);
    const score = scoreTranslation(toTranslation(c.card.name, c.expected).abilities, drafted.abilities);
    const usage = drafted.result?.usage;
    rows.push({
      provider: providerId,
      card: c.card.name,
      score,
      tokens: usage ? usage.inputTokens + usage.outputTokens + (usage.cacheReadTokens ?? 0) + (usage.cacheWriteTokens ?? 0) : 0,
      cost: usage ? costOf(providerId, usage) : 0,
      ...(drafted.problems.length ? { error: drafted.problems.join('; ') } : {}),
    });
    const why = [...score.guessed.map((g) => `guessed ${g}`), ...score.underModelled.map((u) => `under-modelled ${u}`), ...score.differences, ...drafted.problems];
    expect(score.pass, `${c.checks}\n${why.join('\n')}\n${JSON.stringify(drafted.abilities, null, 2)}`).toBe(true);
  });
});

afterAll(() => {
  if (rows.length === 0) return;
  const report = summary(rows);
  console.log(`\n${report}`);
  mkdirSync('eval-results', { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const failures = rows
    .filter((r) => !r.score.pass)
    .map((r) => `### ${r.provider} / ${r.card}\n\n${[...r.score.guessed.map((g) => `- guessed ${g}`), ...r.score.underModelled.map((u) => `- under-modelled ${u}`), ...r.score.differences.map((d) => `- ${d}`), ...(r.error ? [`- ${r.error}`] : [])].join('\n')}`);
  writeFileSync(`eval-results/${stamp}-translations.md`, `${report}\n\n## Failures\n\n${failures.join('\n\n')}\n`);
});

function summary(all: Row[]): string {
  const lines = ['| Provider | Passed | Guessed | Under-modelled | Tokens per card | Cost per run |', '| --- | --- | --- | --- | --- | --- |'];
  for (const id of [...new Set(all.map((r) => r.provider))]) {
    const mine = all.filter((r) => r.provider === id);
    const cost = mine.reduce((s, r) => s + r.cost, 0);
    const tokens = Math.round(mine.reduce((s, r) => s + r.tokens, 0) / mine.length);
    lines.push(
      `| ${id} | ${mine.filter((r) => r.score.pass).length}/${mine.length} | ${mine.filter((r) => r.score.guessed.length).length} | ${mine.filter((r) => r.score.underModelled.length).length} | ${tokens} | $${cost.toFixed(4)} |`,
    );
  }
  return lines.join('\n');
}
