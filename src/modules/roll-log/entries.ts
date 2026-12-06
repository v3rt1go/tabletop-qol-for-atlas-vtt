// The roll log's entries and settings, read from what Atlas announces and from data.json. Pure: no Obsidian here.
import type { AdvantageSide, RollCrit, RollResult } from '../../atlas/types.ts';
import { targetCondition, type Outcome } from '../roll-dialog/dice.ts';

/**
 * A logged roll: the fields of Atlas' `DiceRollResult` (`types/diceTypes.ts`) the log shows, under Atlas' names, and
 * the map it was rolled on. `player` is left out: a fixed label, never the roller's name.
 */
export interface LoggedRoll {
  id: string;
  timestamp: number;
  map?: string;
  formula: string;
  total: number;
  /** `name` and `colour` are what the dice set calls and paints the die (Daggerheart's Hope and Fear). */
  rolls: { die: string; value: number; dropped?: true; name?: string; colour?: string }[];
  /** The number added to the dice. */
  modifiers?: number;
  advantage?: AdvantageSide;
  crit?: Exclude<RollCrit, null>;
  source?: { tokenName?: string; abilityName?: string };
  /** The roll dialog's Target number and Outcome; `name` is the ability name before the suffix. */
  tabletopQol?: TargetMark;
}

export type TargetMark = NonNullable<RollResult['tabletopQol']>;

export type MapName = 'always' | 'never' | 'several';
export const KEEP_CHOICES = [100, 250, 500, 1000] as const;

export interface RollLogSettings {
  keep: (typeof KEEP_CHOICES)[number];
  confirmClear: boolean;
  clearAtlasLog: boolean;
  waitSeconds: number;
  mapName: MapName;
  entries: LoggedRoll[];
}

export const DEFAULT_SETTINGS: RollLogSettings = {
  keep: 500, confirmClear: false, clearAtlasLog: true, waitSeconds: 4, mapName: 'several', entries: [],
};

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;
const text = (value: unknown): string | undefined => (typeof value === 'string' && value !== '' ? value : undefined);
const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
// Only a hex colour: it is written into the row's style
const colour = (value: unknown): string | undefined => (typeof value === 'string' && /^#[0-9a-f]{3,8}$/i.test(value) ? value : undefined);

/**
 * A roll as Atlas announced it, or as the log saved it, read field by field: a trust boundary. Unknown or odd fields
 * are left out; a roll with no string id or no finite total is null. `map` is the map it was heard on.
 */
export function readRoll(value: unknown, map?: string): LoggedRoll | null {
  if (!isObject(value) || typeof value.id !== 'string' || !finite(value.total)) return null;
  const roll: LoggedRoll = {
    id: value.id,
    timestamp: finite(value.timestamp) ? value.timestamp : 0,
    formula: typeof value.formula === 'string' ? value.formula : '',
    total: value.total,
    rolls: [],
  };
  const where = map ?? text(value.map);
  if (where) roll.map = where;
  if (Array.isArray(value.rolls)) {
    for (const die of value.rolls) {
      if (!isObject(die) || typeof die.die !== 'string' || !finite(die.value)) continue;
      const name = text(die.name);
      const paint = colour(die.colour);
      roll.rolls.push({ die: die.die, value: die.value, ...(die.dropped === true && { dropped: true as const }), ...(name && { name }), ...(paint && { colour: paint }) });
    }
  }
  if (finite(value.modifiers)) roll.modifiers = value.modifiers;
  if (value.advantage === 'advantage' || value.advantage === 'disadvantage') roll.advantage = value.advantage;
  if (value.crit === 'high' || value.crit === 'low') roll.crit = value.crit;
  if (isObject(value.source)) {
    const tokenName = text(value.source.tokenName);
    const abilityName = text(value.source.abilityName);
    if (tokenName || abilityName) roll.source = { ...(tokenName && { tokenName }), ...(abilityName && { abilityName }) };
  }
  const mark = value.tabletopQol;
  if (isObject(mark) && finite(mark.target) && typeof mark.under === 'boolean' && (mark.outcome === 'success' || mark.outcome === 'fail')) {
    const name = text(mark.name);
    roll.tabletopQol = { target: mark.target, under: mark.under, outcome: mark.outcome, ...(name && name.length <= 200 && { name }) };
  }
  return roll;
}

/** Adds `roll` first, unless a roll with its id is logged already, and drops the oldest past `keep`. Whether it was added. */
export function add(entries: LoggedRoll[], roll: LoggedRoll, keep: number): boolean {
  if (entries.some((entry) => entry.id === roll.id)) return false;
  entries.unshift(roll);
  if (entries.length > keep) entries.length = keep;
  return true;
}

/** The saved log, newest first, with what can't be read and repeats dropped. */
export function readEntries(value: unknown, keep: number): LoggedRoll[] {
  if (!Array.isArray(value)) return [];
  const entries: LoggedRoll[] = [];
  const seen = new Set<string>();
  for (const saved of value) {
    const roll = readRoll(saved);
    if (!roll || seen.has(roll.id)) continue;
    seen.add(roll.id);
    entries.push(roll);
    if (entries.length === keep) break;
  }
  return entries;
}

/** The saved settings, each value out of range or of the wrong type back to its default. */
export function readSettings(value: unknown): RollLogSettings {
  const saved = isObject(value) ? value : {};
  const d = DEFAULT_SETTINGS;
  const keep = KEEP_CHOICES.find((choice) => choice === saved.keep) ?? d.keep;
  const wait = saved.waitSeconds;
  return {
    keep,
    confirmClear: typeof saved.confirmClear === 'boolean' ? saved.confirmClear : d.confirmClear,
    clearAtlasLog: typeof saved.clearAtlasLog === 'boolean' ? saved.clearAtlasLog : d.clearAtlasLog,
    waitSeconds: finite(wait) && wait >= 0 && wait <= 10 ? wait : d.waitSeconds,
    mapName: saved.mapName === 'always' || saved.mapName === 'never' || saved.mapName === 'several' ? saved.mapName : d.mapName,
    entries: readEntries(saved.entries, keep),
  };
}

/** Whether rows name their map: always, never, or once the log holds rolls of more than one map. */
export function showsMap(entries: readonly LoggedRoll[], mapName: MapName): boolean {
  if (mapName !== 'several') return mapName === 'always';
  return new Set(entries.map((entry) => entry.map)).size > 1;
}

/** What one row shows. Until its dice land: no total, no dice, no critical or Outcome mark, as Atlas' own log does. */
export function rowParts(roll: LoggedRoll, landed: boolean): {
  who: string; what: string; formula: string; total: string;
  dice: { text: string; colour?: string; dropped: boolean }[]; added?: string; advantage?: AdvantageSide; crit?: 'high' | 'low';
  outcome?: { result: Outcome; condition: string };
} {
  const mark = roll.tabletopQol;
  return {
    who: roll.source?.tokenName ?? '',
    // A marked roll's ability name carries the suffix; the mark shows the Outcome instead
    what: mark ? mark.name ?? '' : roll.source?.abilityName ?? '',
    formula: roll.formula,
    total: landed ? String(roll.total) : '…',
    // As Atlas' table log writes a die: "Hope: 11", "d20: 17"
    dice: landed ? roll.rolls.map((die) => ({ text: `${die.name ?? die.die}: ${die.value}`, ...(die.colour && { colour: die.colour }), dropped: die.dropped === true })) : [],
    ...(landed && roll.modifiers && { added: roll.modifiers > 0 ? `+${roll.modifiers}` : `−${-roll.modifiers}` }),
    ...(roll.advantage && { advantage: roll.advantage }),
    ...(landed && roll.crit && { crit: roll.crit }),
    ...(landed && mark && { outcome: { result: mark.outcome, condition: targetCondition(mark.target, mark.under) } }),
  };
}
