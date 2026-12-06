import { ItemView, setIcon, type WorkspaceLeaf } from 'obsidian';
import { outcomeLabel } from '../roll-dialog/dice.ts';
import { rowParts, showsMap, type RollLogSettings } from './entries.ts';

export const VIEW_TYPE = 'tabletop-qol-roll-log';

/** What the panel draws from, and what it asks of the running module. */
export interface RollLog {
  settings: RollLogSettings;
  /** Rolls whose result waits for their dice to land. */
  inAir: ReadonlySet<string>;
  /** The open panels, redrawn when the log changes. */
  views: Set<RollLogView>;
  clearLabel(): string;
  clear(): void;
}

const MARKS = { advantage: 'Advantage', disadvantage: 'Disadvantage', high: 'Critical', low: 'Critical fail' } as const;

/** The roll log in Obsidian's sidebar: a header with the count and Clear, then every roll, newest first. */
export class RollLogView extends ItemView {
  private readonly time = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' });

  constructor(leaf: WorkspaceLeaf, private readonly log: RollLog) {
    super(leaf);
  }

  getViewType(): string {
    return VIEW_TYPE;
  }

  getDisplayText(): string {
    return 'Roll log';
  }

  getIcon(): string {
    return 'dice';
  }

  async onOpen(): Promise<void> {
    this.log.views.add(this);
    this.draw();
  }

  async onClose(): Promise<void> {
    this.log.views.delete(this);
  }

  draw(): void {
    const { entries, mapName } = this.log.settings;
    const el = this.contentEl;
    el.empty();
    el.addClass('tabletop-suite-roll-log');

    const header = el.createDiv({ cls: 'tabletop-suite-roll-log__header' });
    header.createSpan({ text: entries.length === 1 ? '1 roll' : `${entries.length} rolls` });
    const clear = header.createEl('button', { cls: 'clickable-icon', attr: { 'aria-label': this.log.clearLabel() } });
    setIcon(clear, 'trash-2');
    clear.addEventListener('click', () => this.log.clear());

    if (!entries.length) {
      el.createEl('p', { cls: 'tabletop-suite-roll-log__empty', text: 'No rolls yet. Rolls made on any map show here.' });
      return;
    }
    const withMap = showsMap(entries, mapName);
    const list = el.createEl('ol', { cls: 'tabletop-suite-roll-log__list' });
    for (const roll of entries) {
      const row = rowParts(roll, !this.log.inAir.has(roll.id));
      const item = list.createEl('li', { cls: 'tabletop-suite-roll-log__row' });
      if (row.crit) item.addClass(`tabletop-suite-roll-log__row--crit-${row.crit}`);

      const top = item.createDiv({ cls: 'tabletop-suite-roll-log__meta' });
      if (roll.timestamp) top.createEl('time', { text: this.time.format(roll.timestamp), attr: { datetime: new Date(roll.timestamp).toISOString() } });
      if (withMap && roll.map) top.createSpan({ text: roll.map });
      for (const mark of [row.advantage, row.crit]) {
        if (mark) top.createSpan({ cls: `tabletop-suite-roll-log__mark tabletop-suite-roll-log__mark--${mark}`, text: MARKS[mark] });
      }
      if (row.outcome) {
        top.createSpan({
          cls: `tabletop-suite-roll-log__mark tabletop-suite-roll-log__mark--${row.outcome.result}`,
          text: outcomeLabel(row.outcome.result), attr: { 'aria-label': row.outcome.tooltip },
        });
      }
      if (row.who || row.what) {
        const said = item.createDiv({ cls: 'tabletop-suite-roll-log__said' });
        if (row.who) said.createSpan({ cls: 'tabletop-suite-roll-log__who', text: row.who });
        if (row.what) said.createSpan({ text: row.what });
      }

      const result = item.createDiv({ cls: 'tabletop-suite-roll-log__result' });
      const how = result.createDiv({ cls: 'tabletop-suite-roll-log__how' });
      how.createDiv({ cls: 'tabletop-suite-roll-log__formula', text: row.formula });
      if (row.dice.length) {
        const dice = how.createDiv({ cls: 'tabletop-suite-roll-log__dice' });
        for (const die of row.dice) dice.createEl(die.dropped ? 's' : 'span', { text: die.value });
      }
      result.createDiv({ cls: 'tabletop-suite-roll-log__total', text: row.total });
    }
  }
}
