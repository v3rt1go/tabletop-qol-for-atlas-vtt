import { Setting, SettingGroup } from 'obsidian';
import type TabletopSuite from './main.ts';

// Modules whose settings the user folded away, for as long as Obsidian runs.
const folded = new Set<string>();

/**
 * Every module as a card: its name, what it does and its switch, then its own settings while it is on, which a
 * chevron folds away. Drawn the same in the settings tab and in the window the toolbar button opens.
 */
export function drawModules(el: HTMLElement, suite: TabletopSuite): void {
  const redraw = (): void => drawModules(el, suite);
  el.empty();
  for (const module of suite.modules) {
    const on = suite.isEnabled(module);
    const group = new SettingGroup(el).setHeading(module.name).addClass('tabletop-suite-module');
    const foldable = on && module.settings !== undefined;
    if (foldable) {
      const open = !folded.has(module.id);
      group.addExtraButton((button) => button
        .setIcon(open ? 'chevron-down' : 'chevron-right')
        .setTooltip(open ? 'Hide settings' : 'Show settings')
        .onClick(() => {
          if (open) folded.add(module.id);
          else folded.delete(module.id);
          redraw();
        }));
    }
    group.addSetting((setting) => setting.setName('Enabled').setDesc(module.description)
      .addToggle((toggle) => toggle.setValue(on).onChange(async (value) => {
        await suite.setEnabled(module, value);
        redraw();
      })));
    if (foldable && !folded.has(module.id)) module.settings?.(group.listEl, suite.context(module));
  }
}
