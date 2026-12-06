// Formula arithmetic for the dialog: what a roll will throw and add. Plain functions; Atlas makes the roll itself.
import type { DieGroup, NamedModifier, RollCrit, RollingDice, RollOptions, RollResult, RollSource, Side } from '../../atlas/types.ts';

const LABELS = /\[[^\]]*\]/g;
const DICE_TERM = /([+-]?)\s*(\d*)d(\d+)([a-z!<>=]*\d*)/gi;

export interface DiceTerm {
  count: number;
  sides: number;
  negative: boolean;
  /** Keeps, explodes or counts nothing, so it can be the set's dice. */
  plain: boolean;
}

/** A die to draw; the one a side of advantage adds is marked with that side. */
export interface DrawnDie {
  sides: number;
  side?: Side;
}

export function diceTerms(formula: string): DiceTerm[] {
  return [...formula.replace(LABELS, '').matchAll(DICE_TERM)].map((m) => ({
    count: Number(m[2] || 1), sides: Number(m[3]), negative: m[1] === '-', plain: m[4] === '',
  }));
}

/** The formula as Atlas completes it: one with no dice gets the dice set's dice in front (Atlas' `withDefaultRoll`). */
export function completed(formula: string, setDice: readonly DieGroup[]): string {
  if (diceTerms(formula).length || !setDice.length) return formula;
  const roll = setDice.map(({ count, sides }) => `${count}d${sides}`).join(' + ');
  const bonus = formula.trim();
  return !bonus || /^[+-]/.test(bonus) ? `${roll} ${bonus}`.trim() : `${roll} + ${bonus}`;
}

/** The formula with the modifier added; a modifier starting with + or - is added as written. */
export function withModifier(formula: string, modifier: string): string {
  const m = modifier.trim();
  if (!m) return formula;
  return /^[+-]/.test(m) ? `${formula} ${m}` : `${formula} + ${m}`;
}

/**
 * The formula to hand Atlas. A modifier with dice, on a formula without, would make Atlas see written dice and leave
 * out the set's own, so the set's dice are written in first.
 */
export function rolledFormula(formula: string, modifier: string, setDice: readonly DieGroup[]): string {
  return withModifier(diceTerms(modifier).length ? completed(formula, setDice) : formula, modifier);
}

/** Whether the roll holds all of the dice set's dice: a Test, as Atlas judges for advantage (`advantageSidesFor`). */
export function holdsSetDice(formula: string, rolling: RollingDice): boolean {
  const held = new Map<number, number>();
  for (const t of diceTerms(completed(formula, rolling.dice))) if (t.plain && !t.negative) held.set(t.sides, (held.get(t.sides) ?? 0) + t.count);
  return rolling.dice.length > 0 && rolling.dice.every(({ count, sides }) => {
    const left = (held.get(sides) ?? 0) - count;
    held.set(sides, left);
    return left >= 0;
  });
}

/** The sides of advantage that change a roll: the set has a rule for them and the roll is a Test. */
export function sidesFor(formula: string, rolling: RollingDice): ('advantage' | 'disadvantage')[] {
  return holdsSetDice(formula, rolling) ? (['advantage', 'disadvantage'] as const).filter((side) => rolling[side]) : [];
}

const ruleFor = (rolling: RollingDice, side: Side) => (side === 'normal' ? undefined : rolling[side]);

/** The formula as the side changes it, to show. shortcut: display only, a roll-under set keeps the lowest; Atlas makes the roll itself. */
export function sidedFormula(formula: string, rolling: RollingDice, side: Side): string {
  const rule = ruleFor(rolling, side);
  if (!rule) return formula;
  const sign = side === 'advantage' ? '+' : '-';
  if (rule.kind === 'die') return `${formula} ${sign} 1d${rule.sides}`;
  if (rule.kind === 'number') return `${formula} ${sign} ${rule.value}`;
  const { sides } = rolling.dice[0];
  return formula.replace(new RegExp(`(\\d*)d${sides}(?![\\w])`, 'i'), (_, n: string) => {
    const count = Number(n || 1);
    return `${count + 1}d${sides}${side === 'advantage' ? 'kh' : 'kl'}${count}`;
  });
}

/**
 * Every die the roll throws, one entry each. The die a side adds is placed right after the set's dice, before any
 * dice the modifier adds.
 */
export function thrownDice(formula: string, rolling: RollingDice, side: Side): DrawnDie[] {
  const rule = ruleFor(rolling, side);
  const extra = rule?.kind === 'keep' ? rolling.dice[0].sides : rule?.kind === 'die' ? rule.sides : null;
  const needed = new Map<number, number>();
  for (const { count, sides } of rolling.dice) needed.set(sides, (needed.get(sides) ?? 0) + count);
  const dice: DrawnDie[] = [];
  let placed = extra === null;
  for (const t of diceTerms(formula)) {
    for (let i = 0; i < Math.min(t.count, 50); i++) dice.push({ sides: t.sides });
    if (placed || !t.plain || t.negative || !needed.has(t.sides)) continue;
    needed.set(t.sides, (needed.get(t.sides) ?? 0) - t.count);
    if ([...needed.values()].every((left) => left <= 0)) {
      dice.push({ sides: extra as number, side });
      placed = true;
    }
  }
  if (!placed) dice.push({ sides: extra as number, side });
  return dice;
}

/**
 * The number added to the dice: the formula's constants and a side's fixed number.
 * shortcut: reads a plain sum only; a formula that multiplies or divides shows a wrong number.
 */
export function addedNumber(formula: string, rolling: RollingDice, side: Side): number {
  let total = 0;
  for (const m of formula.replace(LABELS, '').replace(DICE_TERM, '').matchAll(/([+-]?)\s*(\d+)/g)) total += (m[1] === '-' ? -1 : 1) * Number(m[2]);
  const rule = ruleFor(rolling, side);
  if (rule?.kind === 'number') total += side === 'advantage' ? rule.value : -rule.value;
  return total;
}

/** Atlas' roll options with the side of advantage set ('normal' removes it). */
export function withSide(options: RollOptions | undefined, side: Side): RollOptions | undefined {
  const { advantage: _, ...rest } = options ?? {};
  if (side !== 'normal') return { ...rest, advantage: side };
  return Object.keys(rest).length ? rest : undefined;
}

/** The roll's source with the flavor joined to its ability name, where there is a flavor. */
export function withFlavor(source: RollSource | undefined, flavor: string): RollSource | undefined {
  const f = flavor.trim();
  if (!f) return source;
  const named = source?.abilityName;
  return { ...(source ?? { type: 'toolbar' }), abilityName: named ? `${named} · ${f}` : f };
}

/** What is being rolled, from what Atlas passed with the roll. */
export function rollTitle(source: RollSource | undefined): string {
  const owner = source?.tokenName ?? source?.statblockPath?.split('/').pop()?.replace(/\.md$/, '');
  return [owner, source?.abilityName].filter(Boolean).join(' — ') || 'Roll';
}

export type Outcome = NonNullable<RollResult['tabletopQol']>['outcome'];

export const outcomeLabel = (result: Outcome): string => (result === 'success' ? 'Success' : 'Fail');

/** The set's way to succeed from its critical rule: 'under' for Roll under, 'over' for Meet or beat; none lets the GM pick. */
export function setWay(rolling: RollingDice): 'under' | 'over' | undefined {
  if (rolling.crit === 'roll-under') return 'under';
  return rolling.crit === 'natural' || rolling.crit === 'doubles' || rolling.crit === 'high-total' ? 'over' : undefined;
}

/** The Target field as a whole number, or none. */
export function readTarget(value: string): number | undefined {
  return /^\s*-?\d+\s*$/.test(value) ? Number(value) : undefined;
}

/** Atlas' critical decides; else the total meets or beats the target, or is at most it when `under`. */
export function outcome(total: number, target: number, under: boolean, crit: RollCrit): Outcome {
  if (crit) return crit === 'high' ? 'success' : 'fail';
  return (under ? total <= target : total >= target) ? 'success' : 'fail';
}

export const targetText = (target: number, under: boolean): string => `vs ${target}${under ? ' or under' : ''}`;
export const targetHint = (target: number, under: boolean): string => `Needs ${target} or ${under ? 'less' : 'more'}`;
/** The Target number and the Way to succeed, for the GM's eyes: "Target 15 or more". */
export const targetCondition = (target: number, under: boolean): string => `Target ${target} or ${under ? 'less' : 'more'}`;

/**
 * A roll's source as a re-roll of a marked roll hands it back: its name before the suffix, and the Target number to
 * compare the new roll with. The stash is read as untrusted: the source may come back from a saved map.
 */
export function unmarked(source: RollSource | undefined): { source: RollSource | undefined; again?: { target: number; under: boolean } } {
  const stash = source?.tabletopQol;
  if (!source || !stash || !Number.isInteger(stash.target) || typeof stash.under !== 'boolean') return { source };
  const { tabletopQol: _, abilityName: __, ...rest } = source;
  const name = typeof stash.name === 'string' && stash.name !== '' ? stash.name : undefined;
  return { source: name ? { ...rest, abilityName: name } : rest, again: { target: stash.target, under: stash.under } };
}

// A label as Atlas compares it with a roll's name (`formulaLabel` in `tools/namedModifiers.ts`, `LABEL_LENGTH` 24)
const labelKey = (label: string): string => label.replace(/[^\p{L}\p{N} '-]+/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 24).trim().toLocaleLowerCase();

/**
 * The labelled constants less those Atlas merges with the roll's name (`rollName`): once the name carries the suffix
 * Atlas no longer sees them as one, and would show "Dex: Success + Dex". Their value stays in the roll's modifiers.
 */
export function labelsBesides(named: NamedModifier[] | undefined, name: string): NamedModifier[] | undefined {
  return named?.filter((term) => labelKey(term.label) !== labelKey(name));
}

// Atlas' limit for the players' copy of an ability name (`online/protocol/dice.ts`, `MAX_ABILITY_NAME`)
const MAX_NAME = 200;

/** The ability name with the outcome after it, and the Target number when `withTarget`; the name is cut to fit, never the suffix. */
export function targetName(name: string | undefined, target: number, under: boolean, result: Outcome, withTarget: boolean): string {
  const said = outcomeLabel(result);
  if (!name) return withTarget ? `${targetText(target, under)}: ${said}` : said;
  const suffix = `${withTarget ? ` · ${targetText(target, under)}` : ''}: ${said}`;
  const room = MAX_NAME - suffix.length;
  return (name.length > room ? `${name.slice(0, room - 1)}…` : name) + suffix;
}

/**
 * The Outcome a roll's name, as Atlas shows it, carries from `targetName`: at its end, or before the labels Atlas
 * joins after it with " + ". shortcut: read from the text, so an ability itself named "…: Success" counts; Atlas' cards
 * carry no roll id to match by.
 */
export function outcomeIn(text: string): Outcome | null {
  const found = /(?:^|: )(Success|Fail)(?: \+ |$)/.exec(text.trim());
  return found ? (found[1] === 'Success' ? 'success' : 'fail') : null;
}
