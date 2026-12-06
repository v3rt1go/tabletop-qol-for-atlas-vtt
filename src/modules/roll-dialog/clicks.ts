// Which rolls get the dialog, and what the keys held on a click ask for. Plain functions.
import { ROLL_TARGETS } from '../../atlas/dom.ts';
import type { AdvantageSide, RollCall } from '../../atlas/types.ts';

export type OpenFor = 'all' | 'statblocks' | 'scene';

export interface RollDialogSettings {
  /** Which clicked rolls open the dialog. */
  openFor: OpenFor;
  /** Roll at once on a plain click; Cmd-click (Ctrl-click) opens the dialog instead. */
  rollAtOnce: boolean;
  /** Show Atlas' "Show to players" switch in the dialog. */
  shareSwitch: boolean;
  /** Show a Target field on Tests and mark the roll Success or Fail. */
  target: boolean;
  /** Players shown a marked roll see its Outcome. */
  showOutcome: boolean;
}

export const DEFAULT_SETTINGS: RollDialogSettings = { openFor: 'all', rollAtOnce: false, shareSwitch: true, target: false, showOutcome: true };

export interface ClickKeys {
  metaKey: boolean;
  ctrlKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
}

/**
 * What a click asks for. Shift rolls with advantage and Alt (Option) with disadvantage, at once. The Mod key (Cmd on
 * a Mac, where Ctrl-click is a right-click; Ctrl elsewhere) swaps a plain click's choice between dialog and roll.
 */
export function clickIntent(keys: ClickKeys, isMac: boolean, rollAtOnce: boolean): 'roll' | 'dialog' | AdvantageSide {
  if (keys.shiftKey) return 'advantage';
  if (keys.altKey) return 'disadvantage';
  const mod = isMac ? keys.metaKey : keys.ctrlKey;
  return mod === rollAtOnce ? 'dialog' : 'roll';
}

// Only clicks on `ROLL_TARGETS`: some callers need the result at once, a rest's rolls and the
// GM's table log among them.

/**
 * The user's click (or Enter on a focused roll link) behind a roll, or null when it is not one of the roll targets:
 * an online player's roll arrives as a network message, the Stream Deck has no event, the tray's own formula is typed.
 */
export function userClick(event: Event | undefined): (Event & ClickKeys) | null {
  if (!event || (event.type !== 'click' && event.type !== 'keydown')) return null;
  const target = event.target as Element | null;
  return target?.closest?.(ROLL_TARGETS) ? (event as Event & ClickKeys) : null;
}

/** Whether a roll is one the settings open the dialog for. */
export function opensFor(call: Pick<RollCall, 'source' | 'origin'>, openFor: OpenFor): boolean {
  if (openFor === 'statblocks') return call.source?.type === 'statblock';
  if (openFor === 'scene') return Boolean(call.origin?.tokenId);
  return true;
}
