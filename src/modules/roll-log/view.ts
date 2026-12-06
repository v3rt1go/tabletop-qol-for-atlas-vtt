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
      if (row.outcome) item.addClass(`tabletop-suite-roll-log__row--${row.outcome.result}`);

      // Who rolled, when and where; then what for
      const head = item.createDiv({ cls: 'tabletop-suite-roll-log__head' });
      head.createSpan({ cls: 'tabletop-suite-roll-log__who', text: row.who || row.what });
      const when = head.createSpan({ cls: 'tabletop-suite-roll-log__when' });
      if (withMap && roll.map) when.createSpan({ text: roll.map });
      if (roll.timestamp) when.createEl('time', { text: this.time.format(roll.timestamp), attr: { datetime: new Date(roll.timestamp).toISOString() } });
      if (row.who && row.what) item.createDiv({ cls: 'tabletop-suite-roll-log__what', text: row.what });

      const marks: [string, string, string?][] = [];
      if (row.advantage) marks.push([row.advantage, MARKS[row.advantage]]);
      if (row.crit) marks.push([row.crit, MARKS[row.crit]]);
      if (row.outcome) marks.push([row.outcome.result, outcomeLabel(row.outcome.result), row.outcome.tooltip]);
      if (marks.length) {
        const pills = item.createDiv({ cls: 'tabletop-suite-roll-log__marks' });
        for (const [kind, text, tooltip] of marks) {
          pills.createSpan({ cls: `tabletop-suite-roll-log__mark tabletop-suite-roll-log__mark--${kind}`, text, attr: tooltip ? { 'aria-label': tooltip } : {} });
        }
      }

      const summary = item.createDiv({ cls: 'tabletop-suite-roll-log__summary' });
      summary.createSpan({ cls: 'tabletop-suite-roll-log__formula', text: row.formula });
      summary.createSpan({ cls: 'tabletop-suite-roll-log__total', text: row.total });

      if (row.dice.length || row.added) {
        const dice = item.createDiv({ cls: 'tabletop-suite-roll-log__dice' });
        for (const die of row.dice) {
          const pill = dice.createSpan({ cls: `tabletop-suite-roll-log__die${die.dropped ? ' tabletop-suite-roll-log__die--dropped' : ''}` });
          if (die.colour) pill.createSpan({ cls: 'tabletop-suite-roll-log__swatch', attr: { style: `background-color: ${die.colour}` } });
          pill.appendText(die.text);
        }
        if (row.added) dice.createSpan({ cls: 'tabletop-suite-roll-log__die', text: row.added });
      }
    }
  }
}
