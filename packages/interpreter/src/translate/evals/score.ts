import type { AbilityDefinition } from '@onthestack/engine';

export interface TranslationScore {
  pass: boolean;
  /** Modelled something the expected Translation leaves to the players. */
  guessed: string[];
  /** Left to the players something the expected Translation models. */
  underModelled: string[];
  /** Other differences in meaning, as `path: expected …, got …`. */
  differences: string[];
}

type Json = null | boolean | number | string | Json[] | { [key: string]: Json };

/** Effects the players carry out or read, rather than the engine applying them. */
const LEFT_TO_PLAYERS = { leftToPlayers: true };

/**
 * Scores a drafted Translation against the expected one after normalizing both, so differences of form don't count:
 * a one-item `when` list is its item, defaults and `false` flags are dropped, lists of names are sorted, target ids are
 * renumbered, "you control" filters needn't say whose, a subtype stands for its card type, mana abilities are ignored (the engine doesn't track mana), Oracle sentences aren't compared, and a
 * PlayerTask and an Oracle reminder count alike (both leave the effect to the players).
 */
export function scoreTranslation(expected: AbilityDefinition[], got: AbilityDefinition[]): TranslationScore {
  const want = expected.filter((a) => a.kind !== 'mana').map(normalize);
  const have = got.filter((a) => a.kind !== 'mana').map(normalize);
  const score: TranslationScore = { pass: false, guessed: [], underModelled: [], differences: [] };
  if (want.length !== have.length) score.differences.push(`expected ${want.length} abilities, got ${have.length}`);

  for (let i = 0; i < Math.min(want.length, have.length); i++) {
    const w = want[i]!;
    const h = have[i]!;
    const at = `#${i + 1}`;
    if (w.kind === 'unmodeled' || h.kind === 'unmodeled') {
      if (w.kind === 'unmodeled' && h.kind !== 'unmodeled') score.guessed.push(`${at}: modelled, expected unmodeled`);
      if (w.kind !== 'unmodeled' && h.kind === 'unmodeled') score.underModelled.push(`${at}: unmodeled, expected ${w.kind}`);
      continue;
    }
    const we = Array.isArray(w.effect) ? w.effect : [];
    const he = Array.isArray(h.effect) ? h.effect : [];
    for (let j = 0; j < Math.min(we.length, he.length); j++) {
      const left = (e: Json) => JSON.stringify(e) === JSON.stringify(LEFT_TO_PLAYERS);
      if (left(we[j]!) && !left(he[j]!)) score.guessed.push(`${at} effect ${j + 1}: applied, expected left to the players`);
      if (!left(we[j]!) && left(he[j]!)) score.underModelled.push(`${at} effect ${j + 1}: left to the players, expected applied`);
    }
    score.differences.push(...diff(w, h, at));
  }
  score.pass = score.guessed.length === 0 && score.underModelled.length === 0 && score.differences.length === 0;
  return score;
}

/** The meaning of an ability, without anything that only changes how it's written. */
export function normalize(ability: AbilityDefinition): { [key: string]: Json } {
  if (ability.kind === 'unmodeled') return { kind: 'unmodeled' };
  const a = JSON.parse(JSON.stringify(ability)) as { [key: string]: Json };
  delete a.id;
  delete a.text;
  delete a.note;

  const targets = Array.isArray(a.targets) ? (a.targets as { [key: string]: Json }[]) : [];
  const renamed = new Map(targets.map((t, i) => [String(t.id), `t${i + 1}`]));
  for (const t of targets) t.id = renamed.get(String(t.id))!;

  if (Array.isArray(a.effect)) {
    const effects: Json[] = [];
    for (const e of a.effect as { [key: string]: Json }[]) {
      if ('oracle' in e || 'playerTask' in e) {
        if (JSON.stringify(effects.at(-1)) !== JSON.stringify(LEFT_TO_PLAYERS)) effects.push({ ...LEFT_TO_PLAYERS });
      } else {
        delete e.note;
        if (e.gameAction === 'move' && e.how === 'exile' && e.to === 'exile') delete e.how;
        effects.push(retarget(e, renamed));
      }
    }
    a.effect = effects;
    if (!effects.some((e) => JSON.stringify(e) !== JSON.stringify(LEFT_TO_PLAYERS))) delete a.optional;
  } else if (a.effect && typeof a.effect === 'object' && 'oracle' in a.effect) {
    a.effect = { ...LEFT_TO_PLAYERS };
  } else if (a.effect && typeof a.effect === 'object' && 'unless' in a.effect) {
    // A land checks "other lands" before it's on the battlefield, so `other` there changes nothing.
    const filter = (a.effect.unless as { youControl?: { filter?: { [key: string]: Json } } }).youControl?.filter;
    if (filter) delete filter.other;
  }
  if (Array.isArray(a.when) && a.when.length === 1) a.when = a.when[0]!;
  return tidy(sameFilters(a)) as { [key: string]: Json };
}

/**
 * Filters said two ways: a subtype already names its card type (a Human is a creature, an Island a land), and "you
 * control" already says whose.
 */
function sameFilters(value: Json, inYouControl = false): Json {
  if (Array.isArray(value)) return value.map((v) => sameFilters(v, inYouControl));
  if (!value || typeof value !== 'object') return value;
  const out: { [key: string]: Json } = {};
  for (const [k, v] of Object.entries(value)) out[k] = sameFilters(v, inYouControl || k === 'youControl');
  if ('subtypes' in out && 'types' in out) delete out.types;
  if (inYouControl && out.controller === 'you') delete out.controller;
  return out;
}

function retarget(effect: { [key: string]: Json }, renamed: Map<string, string>): Json {
  const out: { [key: string]: Json } = {};
  for (const [k, v] of Object.entries(effect)) {
    out[k] = v && typeof v === 'object' && !Array.isArray(v) && 'target' in v ? { target: renamed.get(String(v.target)) ?? String(v.target) } : v;
  }
  return out;
}

const DEFAULTS: Record<string, Json> = { zone: 'battlefield', controller: 'any', player: 'any', whose: 'any', min: 1, max: 1, atLeast: 0 };

function tidy(value: Json): Json | undefined {
  if (Array.isArray(value)) {
    const items = value.map(tidy).filter((v): v is Json => v !== undefined);
    if (items.length === 0) return undefined;
    return items.every((v) => typeof v === 'string') ? [...items].sort() : items;
  }
  if (value && typeof value === 'object') {
    const out: { [key: string]: Json } = {};
    for (const key of Object.keys(value).sort()) {
      const v = tidy(value[key]!);
      if (v === undefined || v === false || v === null || DEFAULTS[key] === v) continue;
      out[key] = v;
    }
    return Object.keys(out).length > 0 ? out : undefined;
  }
  return value;
}

function diff(want: Json | undefined, have: Json | undefined, path: string): string[] {
  if (JSON.stringify(want) === JSON.stringify(have)) return [];
  const isObject = (v: Json | undefined): v is { [key: string]: Json } => !!v && typeof v === 'object' && !Array.isArray(v);
  if (isObject(want) && isObject(have)) {
    const keys = [...new Set([...Object.keys(want), ...Object.keys(have)])].sort();
    return keys.flatMap((k) => diff(want[k], have[k], `${path}.${k}`));
  }
  if (Array.isArray(want) && Array.isArray(have) && want.length === have.length && !want.every((v) => typeof v === 'string')) {
    return want.flatMap((w, i) => diff(w, have[i], `${path}[${i}]`));
  }
  const show = (v: Json | undefined) => (v === undefined ? '(none)' : JSON.stringify(v));
  return [`${path}: expected ${show(want)}, got ${show(have)}`];
}
