// Marking a roll with its Outcome: what the roll dialog and a re-roll of a marked roll both do.
import { Notice, type App } from 'obsidian';
import { markRoll, showRollsToPlayers, type Roll } from '../../atlas/internals.ts';
import type { RollCall, RollResult } from '../../atlas/types.ts';
import type { RollDialogSettings } from './clicks.ts';
import { labelsBesides, outcome, outcomeLabel, targetName, targetText } from './dice.ts';

/**
 * Writes the Outcome onto Atlas' roll before Atlas reads it: in its ability name as the settings and "Show to players"
 * allow, else a notice; and the Target number on its source, for a re-roll to compare again.
 */
function mark(app: App, settings: RollDialogSettings, roll: RollResult, target: number, under: boolean): void {
  const result = outcome(roll.total, target, under, roll.crit ?? null);
  const name = roll.source?.abilityName;
  roll.tabletopQol = { target, under, outcome: result, ...(name && { name }) };
  const source = { ...(roll.source ?? { type: 'toolbar' as const }), tabletopQol: { target, under, ...(name && { name }) } };
  // Unknown counts as shown: the Target number must never reach players
  const hidden = showRollsToPlayers(app)?.shown() === false;
  if (hidden || settings.showOutcome) {
    source.abilityName = targetName(name, target, under, result, hidden);
    if (name && roll.namedModifiers) roll.namedModifiers = labelsBesides(roll.namedModifiers, name);
  } else {
    new Notice(`${name ? `${name} ` : ''}${targetText(target, under)}: ${outcomeLabel(result)} (hidden from players)`);
  }
  roll.source = source;
}

/** Makes the roll, marked with its Outcome against `target`. */
export function rollMarked(app: App, settings: RollDialogSettings, call: RollCall, roll: Roll, target: number, under: boolean): unknown {
  return markRoll(call.tool, (made) => mark(app, settings, made, target, under), () => roll(call));
}
