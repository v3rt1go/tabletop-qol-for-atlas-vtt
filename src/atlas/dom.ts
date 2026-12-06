// Atlas VTT's DOM names the suite uses, as Atlas 0.22.1 has them. Plain constants with no Obsidian import, so code
// tested outside Obsidian can use them. Re-check each against Atlas' source after an Atlas release.

/**
 * What a user clicks to roll a formula they did not write: statblock and note roll links, saved rolls, a row of the
 * dice tray's history.
 */
export const ROLL_TARGETS = '.atlas-dice-link, .atlas-dice-presets__roll, .atlas-dice-tray__history-row';

/**
 * A roll as Atlas shows it, and the element in it that names the roll: its card over the map, an entry of the dice log
 * (titled "Table log"), a row of Atlas Online's table log.
 */
export const ROLL_CARDS = '.atlas-dice-roll, .dice-log-entry, .atlas-online-log__roll';
export const ROLL_CARD_NAMES = '.atlas-dice-roll__label, .dice-log-entry__ability-name, .atlas-online-log__roll-ability';
/** Where in each the plugin's Outcome chip goes, after the name: the card's header, the entry's name, the row's name. */
export const ROLL_CARD_PILLS = '.atlas-dice-roll__who, .dice-log-entry__ability-name, .atlas-online-log__roll-ability';

/** Atlas' classes for an Obsidian modal (`ATLAS_NATIVE_MODAL_CLASSES`): its close control and title look like Atlas' windows. */
export const NATIVE_MODAL_CLASSES = ['atlas-vtt-plugin', 'atlas-native-modal'] as const;

/** Atlas' toolbar button markup (`ToolButton`): the wrapper and the button. */
export const TOOL_BUTTON = { item: 'atlas-tool-button', button: 'btn btn--toolbar btn--icon clickable-icon' } as const;

/** Atlas' tooltip markup (`tooltip.scss`, global classes, 300 ms delay). */
export const TOOLTIP = { content: 'tooltip-content', inner: 'tooltip-inner', label: 'tooltip-label', delayMs: 300 } as const;
