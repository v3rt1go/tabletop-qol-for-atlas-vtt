// Atlas VTT's DOM names the suite uses, as Atlas 0.22.1 has them. Plain constants with no Obsidian import, so code
// tested outside Obsidian can use them. Re-check each against Atlas' source after an Atlas release.

/**
 * What a user clicks to roll a formula they did not write: statblock and note roll links, saved rolls, a row of the
 * dice tray's history.
 */
export const ROLL_TARGETS = '.atlas-dice-link, .atlas-dice-presets__roll, .atlas-dice-tray__history-row';

/** Atlas' classes for an Obsidian modal (`ATLAS_NATIVE_MODAL_CLASSES`): its close control and title look like Atlas' windows. */
export const NATIVE_MODAL_CLASSES = ['atlas-vtt-plugin', 'atlas-native-modal'] as const;

/** Atlas' toolbar button markup (`ToolButton`): the wrapper and the button. */
export const TOOL_BUTTON = { item: 'atlas-tool-button', button: 'btn btn--toolbar btn--icon clickable-icon' } as const;

/** Atlas' tooltip markup (`tooltip.scss`, global classes, 300 ms delay). */
export const TOOLTIP = { content: 'tooltip-content', inner: 'tooltip-inner', label: 'tooltip-label', delayMs: 300 } as const;
