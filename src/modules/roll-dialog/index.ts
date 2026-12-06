import { Notice, Platform, Setting } from 'obsidian';
import { interceptRolls, markOutcomes } from '../../atlas/internals.ts';
import type { RollResult } from '../../atlas/types.ts';
import type { SuiteModule } from '../../module.ts';
import { clickIntent, DEFAULT_SETTINGS, opensFor, userClick, type OpenFor, type RollDialogSettings } from './clicks.ts';
import { outcomeIn, unmarked, withSide } from './dice.ts';
import { rollMarked } from './mark.ts';
import { RollDialog } from './dialog.ts';

const MOD_KEY = Platform.isMacOS ? 'Cmd' : 'Ctrl';
const ALT_KEY = Platform.isMacOS ? 'Option' : 'Alt';

// The chip after a marked roll's name in Atlas: the name says Success or Fail in words
const outcomeIcon = (outcome: string): string => (outcome === 'success' ? '✓' : '✕');

export const rollDialog: SuiteModule<RollDialogSettings> = {
  id: 'roll-dialog',
  name: 'Roll dialog',
  description: `Before a roll you click, asks for advantage or disadvantage, a modifier and a flavor, and shows the dice it will throw. `
    + `Shift-click rolls with advantage, ${ALT_KEY}-click with disadvantage, ${MOD_KEY}-click skips the dialog.`,
  defaults: DEFAULT_SETTINGS,

  start({ app, settings }) {
    // Atlas' cards and log entries of marked rolls, shown with their Outcome and, to the GM, their Target number
    const stopOutcomes = markOutcomes(app, (roll, name) => {
      if (!settings.target) return null;
      const mark = (roll as RollResult | null)?.tabletopQol;
      if (mark) return { outcome: mark.outcome, label: `${outcomeIcon(mark.outcome)} ${mark.under ? '≤' : '≥'}${mark.target}` };
      // A row Atlas draws from a copy of the roll (Atlas Online's table log): only its name says the Outcome
      const said = roll ? null : outcomeIn(name);
      return said && { outcome: said, label: outcomeIcon(said) };
    });
    const stopRolls = interceptRolls(app, (asked, roll) => {
      // A re-roll of a marked roll (Atlas' "Roll again"): its own name back, compared again with its Target number
      const { source, again } = unmarked(asked.source);
      const call = { ...asked, source };
      const make: typeof roll = (made) => (again && settings.target ? rollMarked(app, settings, made, roll, again.target, again.under) : roll(made));
      const click = userClick(activeWindow.event ?? window.event);
      if (!click || !opensFor(call, settings.openFor)) return make(call);
      const intent = clickIntent(click, Platform.isMacOS, settings.rollAtOnce);
      if (intent === 'roll') return make(call);
      if (intent !== 'dialog') return make({ ...call, options: withSide(call.options, intent) });
      new RollDialog(app, call, roll, settings, again).open();
      // shortcut: the caller reads null as "no roll made" and shows nothing; the dialog makes the roll later
      return null;
    }, () => new Notice('Tabletop QoL: the roll dialog does not work with this version of Atlas VTT.'));
    return () => { stopRolls(); stopOutcomes(); };
  },

  settings(el, { settings, save }) {
    new Setting(el).setName('Open the dialog for').setDesc('The rolls you click that ask before rolling. The others roll at once.')
      .addDropdown((dropdown) => dropdown
        .addOptions({ all: 'Every roll', statblocks: 'Statblock rolls only', scene: 'Rolls of tokens on the scene' })
        .setValue(settings.openFor)
        .onChange(async (value) => { settings.openFor = value as OpenFor; await save(); }));
    new Setting(el).setName('Roll at once by default').setDesc(`A plain click rolls without the dialog, and ${MOD_KEY}-click opens it.`)
      .addToggle((toggle) => toggle.setValue(settings.rollAtOnce)
        .onChange(async (value) => { settings.rollAtOnce = value; await save(); }));
    new Setting(el).setName('"Show to players" switch').setDesc('Shows Atlas\' own "Show to players" switch in the dialog. It changes the setting for every roll, as the dice tray\'s switch does.')
      .addToggle((toggle) => toggle.setValue(settings.shareSwitch)
        .onChange(async (value) => { settings.shareSwitch = value; await save(); }));
    let outcomeSetting: Setting | undefined;
    new Setting(el).setName('Target number').setDesc('Shows a Target field on attacks, saves and other Tests, and marks the roll Success or Fail.')
      .addToggle((toggle) => toggle.setValue(settings.target)
        .onChange(async (value) => { settings.target = value; outcomeSetting?.settingEl.toggle(value); await save(); }));
    outcomeSetting = new Setting(el).setName('Show the outcome to players').setDesc('Players shown the roll also see Success or Fail, never the Target number.')
      .addToggle((toggle) => toggle.setValue(settings.showOutcome)
        .onChange(async (value) => { settings.showOutcome = value; await save(); }));
    outcomeSetting.settingEl.toggle(settings.target);
  },
};
