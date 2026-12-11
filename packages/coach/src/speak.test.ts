import { describe, expect, it } from 'vitest';
import { cleanForSpeech } from './speak.js';

describe('cleanForSpeech', () => {
  it('drops Markdown and mana braces', () => {
    expect(cleanForSpeech('**Attack** with `Bear`, keep {2}{G} up')).toBe('Attack with Bear, keep 2G up');
  });
});
