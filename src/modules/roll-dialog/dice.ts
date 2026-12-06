// Formula arithmetic for the dialog: what a roll will throw and add. Plain functions; Atlas makes the roll itself.
import type { DieGroup, RollingDice, RollOptions, RollSource, Side } from '../../atlas/types.ts';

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

/** The sides of advantage that change a roll: the set has a rule for them and the roll holds all of the set's dice (Atlas' `advantageSidesFor`). */
export function sidesFor(formula: string, rolling: RollingDice): ('advantage' | 'disadvantage')[] {
  const held = new Map<number, number>();
  for (const t of diceTerms(completed(formula, rolling.dice))) if (t.plain && !t.negative) held.set(t.sides, (held.get(t.sides) ?? 0) + t.count);
  const holds = rolling.dice.length > 0 && rolling.dice.every(({ count, sides }) => {
    const left = (held.get(sides) ?? 0) - count;
    held.set(sides, left);
    return left >= 0;
  });
  return holds ? (['advantage', 'disadvantage'] as const).filter((side) => rolling[side]) : [];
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
