import type { AbilityDefinition, EffectTemplate } from '@onthestack/engine';
import { LlmOutputError, retryInvalidOutput, type LlmProvider, type LlmResult } from '../llm/provider.js';
import { cardBlock, TRANSLATE_SYSTEM } from './prompt.js';
import { TranslationDraft, type AbilityDraft } from './schema.js';

/** What drafting reads: a card's name, type line and Oracle text, each face labelled for a double-faced card. */
export interface CardText {
  name: string;
  typeLine: string;
  oracleText: string;
}

export interface DraftedTranslation {
  abilities: AbilityDefinition[];
  /** Why any drafted ability was turned into `unmodeled`, or why the whole card was. */
  problems: string[];
  result?: LlmResult<TranslationDraft>;
}

/** "Haliya, Guided by Light" → "haliya-guided-by-light", the prefix of each ability's id. */
export const abilitySlug = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/**
 * Drafts a card's Translation from its Oracle text (ADR 0132), with one retry on an answer that fails validation. If
 * the answer still doesn't validate, the whole card is `unmodeled`: never a guess.
 */
export async function draftTranslation(provider: LlmProvider, card: CardText): Promise<DraftedTranslation> {
  if (!card.oracleText.trim()) return { abilities: [], problems: [] };
  let result: LlmResult<TranslationDraft>;
  try {
    result = await retryInvalidOutput(provider).complete({ system: TRANSLATE_SYSTEM, user: cardBlock(card), schema: TranslationDraft });
  } catch (e) {
    if (!(e instanceof LlmOutputError)) throw e;
    return { abilities: [{ id: `${abilitySlug(card.name)}#1`, kind: 'unmodeled', text: card.oracleText }], problems: [e.message] };
  }
  return { ...toTranslation(card.name, result.output), result };
}

/** Numbers the drafted abilities and checks what Zod can't: every target an effect names is one the ability lists, of the right kind. */
export function toTranslation(name: string, draft: TranslationDraft): { abilities: AbilityDefinition[]; problems: string[] } {
  const slug = abilitySlug(name);
  const problems: string[] = [];
  const abilities = draft.abilities.map((a, i): AbilityDefinition => {
    const id = `${slug}#${i + 1}`;
    const unknown = misnamedTargets(a);
    if (unknown.length > 0) {
      problems.push(`${id}: its effects name targets it doesn't list for that use: ${unknown.join(', ')}`);
      return { id, kind: 'unmodeled', text: a.text };
    }
    switch (a.kind) {
      case 'triggered':
      case 'static':
      case 'spell': {
        const rest: Record<string, unknown> = { ...a };
        delete rest.text;
        return { id, ...rest } as AbilityDefinition;
      }
      case 'alwaysOn':
        return { id, kind: 'static', ...(a.zone ? { zone: a.zone } : {}), ...(a.when ? { when: a.when } : {}), effect: { oracle: a.text } };
      case 'mana':
        return { id, kind: 'mana', note: a.text };
      case 'unmodeled':
        return { id, kind: 'unmodeled', text: a.text };
    }
  });
  return { abilities, problems };
}

/**
 * The targets an ability's effects name that it doesn't list, or names in the wrong role: a player effect naming a
 * permanent target, or an object effect naming a player or a spell.
 */
function misnamedTargets(a: AbilityDraft): string[] {
  if (a.kind !== 'triggered' && a.kind !== 'spell') return [];
  const kinds = new Map((a.targets ?? []).map((t) => [t.id, t.kind]));
  const listed = new Set(kinds.keys());
  const named = new Set<string>();
  const ref = (r: unknown, allowed: string[]) => {
    if (typeof r !== 'object' || r === null || !('target' in r)) return;
    const id = String(r.target);
    const kind = kinds.get(id);
    if (kind === undefined) named.add(id);
    else if (!allowed.includes(kind)) named.add(`${id} (a ${kind}, where a ${allowed.join(' or ')} is needed)`);
  };
  for (const e of a.effect as EffectTemplate[]) {
    if ('who' in e) ref(e.who, ['player']);
    if ('object' in e) ref(e.object, 'gameAction' in e && e.gameAction === 'move' ? ['permanent', 'cardInGraveyard'] : ['permanent']);
    if ('to' in e) ref(e.to, ['player', 'permanent']);
    const amount = 'amount' in e ? e.amount : 'count' in e ? e.count : undefined;
    if (typeof amount === 'object' && 'powerOf' in amount && amount.powerOf === 'target' && listed.size === 0) named.add('(power of a target)');
  }
  return [...named].filter((t) => !listed.has(t));
}
