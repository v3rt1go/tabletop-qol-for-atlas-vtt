// The shapes of the Atlas VTT values the suite reads, as Atlas 0.22.1 has them (`src/app/types/diceTypes.ts`,
// `diceSetTypes.ts`, `tools/DiceTool.ts`). Atlas promises none of them; `internals.ts` checks before it uses them.

export type AdvantageSide = 'advantage' | 'disadvantage';
export type Side = AdvantageSide | 'normal';

/** What a roll was made for: a statblock's ability, a token, or the toolbar. */
export interface RollSource {
  type: 'toolbar' | 'statblock';
  tokenId?: string;
  statblockPath?: string;
  tokenName?: string;
  tokenImagePath?: string;
  abilityName?: string;
  /**
   * The plugin's own: a marked roll's Target number and its name before the suffix, so a re-roll Atlas makes from the
   * roll's source (its dice log's "Roll again") is compared again. Players never get it: Atlas shares only `type`
   * and `abilityName`.
   */
  tabletopQol?: { target: number; under: boolean; name?: string };
}

/** A labelled constant of a roll (`+2[Dex]`), as Atlas keeps it beside the roll's total. */
export interface NamedModifier {
  label: string;
  value: number;
}

/** The token of a scene a roll was made for. */
export interface RollOrigin {
  viewId: string;
  mapPath: string;
  tokenId: string;
}

export interface RollOptions {
  advantage?: AdvantageSide;
  set?: unknown;
  setAppearance?: boolean;
}

export interface DieGroup {
  count: number;
  sides: number;
}

/** What advantage (or disadvantage) does: keep the best of one more die, add a die, or add a number. */
export type AdvantageRule = { kind: 'keep' } | { kind: 'die'; sides: number } | { kind: 'number'; value: number };

/** A dice set's dice and rules: what a bare bonus rolls and what each side of advantage does. */
/** A dice set's critical rule (`types/diceRulesTypes.ts`). */
export type CritRule = 'natural' | 'roll-under' | 'doubles' | 'high-total' | 'none';

export interface RollingDice {
  dice: readonly DieGroup[];
  /** Missing on an Atlas older than the rule. */
  crit?: CritRule;
  advantage?: AdvantageRule;
  disadvantage?: AdvantageRule;
}

/** One map's dice tool. A roll result is Atlas' own; the suite passes it on untouched. */
export interface DiceTool {
  rollDice(formula: string, source?: RollSource, origin?: RollOrigin, options?: RollOptions): unknown;
  rollingDice?(set?: unknown): RollingDice;
  checkRoll?(formula: string, options?: RollOptions): { code: string } | null;
  /** Empties the map's dice history; Atlas' dice log empties its shown scene's log on the event it emits. */
  clearHistory?(): void;
}

/** A roll's critical mark, from the collection's rule (`tools/diceCrit.ts`). */
export type RollCrit = 'high' | 'low' | null;

/** The fields of Atlas' roll result (`DiceRollResult`) the roll dialog reads and marks. */
export interface RollResult {
  total: number;
  crit?: RollCrit;
  source?: RollSource;
  namedModifiers?: NamedModifier[];
  /** The plugin's own field: the roll dialog's Target number and Outcome. */
  tabletopQol?: { target: number; under: boolean; outcome: 'success' | 'fail'; /** The ability name before the suffix. */ name?: string };
}

/** One call of `rollDice`, as a caller made it. */
export interface RollCall {
  tool: DiceTool;
  formula: string;
  source?: RollSource;
  origin?: RollOrigin;
  options?: RollOptions;
}
