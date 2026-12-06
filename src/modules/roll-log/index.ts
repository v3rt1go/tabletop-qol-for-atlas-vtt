import { ConfirmationModal, Setting } from 'obsidian';
import { clearDiceLogs, onRolled } from '../../atlas/internals.ts';
import type { SuiteModule } from '../../module.ts';
import { add, DEFAULT_SETTINGS, KEEP_CHOICES, readRoll, readSettings, type MapName, type RollLogSettings } from './entries.ts';
import { RollLogView, VIEW_TYPE, type RollLog } from './view.ts';

// A burst of rolls is one write to data.json
const SAVE_EVERY_MS = 2000;

// Redraws the running log's panels, for its settings; null while the module is off
let redraw: (() => void) | null = null;

export const rollLog: SuiteModule<RollLogSettings> = {
  id: 'roll-log',
  name: 'Roll log',
  description: 'Every dice roll of every map in one panel in the sidebar, kept until you clear it. Command: "Open roll log".',
  defaults: DEFAULT_SETTINGS,

  start(context) {
    const { app, settings } = context;
    Object.assign(settings, readSettings(settings)); // a hand-edited or older data.json can't break the panel
    const views = new Set<RollLogView>();
    const inAir = new Set<string>();
    const timers = new Set<number>();
    let saveTimer: number | null = null;
    let drawTimer: number | null = null;

    // Drawn after Atlas' roll returns, never inside its `dice-rolled` call
    const changed = (): void => {
      drawTimer ??= window.setTimeout(() => {
        drawTimer = null;
        for (const view of views) view.draw();
      }, 0);
    };
    redraw = changed;
    const saveSoon = (): void => {
      saveTimer ??= window.setTimeout(() => {
        saveTimer = null;
        void context.save();
      }, SAVE_EVERY_MS);
    };
    const clearLabel = (): string => (settings.clearAtlasLog ? 'Clear the roll log and Atlas\' dice log' : 'Clear the roll log');
    const clearNow = (): void => {
      settings.entries.length = 0;
      inAir.clear();
      if (settings.clearAtlasLog) clearDiceLogs(app);
      void context.save();
      changed();
    };
    const log: RollLog = {
      settings, inAir, views, clearLabel,
      clear: () => {
        if (!settings.confirmClear) return clearNow();
        new ConfirmationModal(app).setTitle(`${clearLabel()}?`)
          .addButton((button) => button.setButtonText('Clear').setWarning().onClick(clearNow))
          .addCancelButton()
          .open();
      },
    };

    const stopListening = onRolled(app, (value, map) => {
      const roll = readRoll(value, map);
      if (!roll || !add(settings.entries, roll, settings.keep)) return;
      if (settings.waitSeconds > 0) {
        // shortcut: fixed wait, not the real landing; replace with a landed event once Atlas emits one, and drop the setting
        inAir.add(roll.id);
        const timer = window.setTimeout(() => {
          timers.delete(timer);
          inAir.delete(roll.id);
          changed();
        }, settings.waitSeconds * 1000);
        timers.add(timer);
      }
      saveSoon();
      changed();
    });

    context.registerView(VIEW_TYPE, (leaf) => new RollLogView(leaf, log));
    const open = (): void => {
      const [view] = views;
      if (view) void app.workspace.revealLeaf(view.leaf);
      else void app.workspace.ensureSideLeaf(VIEW_TYPE, 'right', { active: true });
    };
    const removeCommand = context.addCommand({ id: 'open-roll-log', name: 'Open roll log', callback: open });
    const ribbon = context.addRibbonIcon('dice', 'Open roll log', open);

    return () => {
      stopListening();
      removeCommand();
      ribbon.remove();
      redraw = null;
      for (const timer of timers) window.clearTimeout(timer);
      if (drawTimer !== null) window.clearTimeout(drawTimer);
      if (saveTimer !== null) {
        window.clearTimeout(saveTimer);
        void context.save();
      }
    };
  },

  settings(el, { settings, save }) {
    const changed = async (): Promise<void> => {
      await save();
      redraw?.();
    };
    new Setting(el).setName('Rolls to keep').setDesc('The oldest roll is dropped past this. Lowering it drops them at once.')
      .addDropdown((dropdown) => dropdown
        .addOptions(Object.fromEntries(KEEP_CHOICES.map((keep) => [keep, String(keep)])))
        .setValue(String(settings.keep))
        .onChange(async (value) => {
          settings.keep = Number(value) as RollLogSettings['keep'];
          if (settings.entries.length > settings.keep) settings.entries.length = settings.keep;
          await changed();
        }));
    new Setting(el).setName('Ask before clearing').setDesc('Clear asks first, in a confirm window.')
      .addToggle((toggle) => toggle.setValue(settings.confirmClear)
        .onChange(async (value) => { settings.confirmClear = value; await changed(); }));
    new Setting(el).setName('Clear Atlas\' dice log too')
      .setDesc('Clear also empties Atlas\' own dice log on every open map, for the scene each map shows. Other scenes and closed maps keep their rolls.')
      .addToggle((toggle) => toggle.setValue(settings.clearAtlasLog)
        .onChange(async (value) => { settings.clearAtlasLog = value; await changed(); }));
    new Setting(el).setName('Wait for dice')
      .setDesc('Seconds a roll\'s result stays hidden, so it doesn\'t show before the 3D dice land. 0 shows it at once.')
      .addSlider((slider) => slider.setLimits(0, 10, 1).setValue(settings.waitSeconds).setDynamicTooltip()
        .onChange(async (value) => { settings.waitSeconds = value; await changed(); }));
    new Setting(el).setName('Show the map\'s name').setDesc('Each row\'s map.')
      .addDropdown((dropdown) => dropdown
        .addOptions({ always: 'Always', never: 'Never', several: 'With more than one map' })
        .setValue(settings.mapName)
        .onChange(async (value) => { settings.mapName = value as MapName; await changed(); }));
  },
};
