import { ButtonComponent, ExtraButtonComponent, Modal, Notice, Setting, type App } from 'obsidian';
import { markRoll, showRollsToPlayers, type Roll } from '../../atlas/internals.ts';
import type { RollCall, RollingDice, RollResult, Side } from '../../atlas/types.ts';
import type { RollDialogSettings } from './clicks.ts';
import {
  addedNumber, completed, holdsSetDice, outcome, outcomeLabel, readTarget, rolledFormula, rollTitle, setWay, sidedFormula, sidesFor, targetHint, targetName,
  targetText, thrownDice, withFlavor, withSide, type DrawnDie,
} from './dice.ts';

// Left to right as on screen; Normal in the middle
const SIDES: readonly [Side, string][] = [['advantage', 'Advantage'], ['normal', 'Normal'], ['disadvantage', 'Disadvantage']];

// One outline per die type, in a 100 x 100 box; other dice are drawn as a circle
const DIE_SHAPES: Record<number, string> = {
  4: 'M50 8 94 88H6Z', 6: 'M12 12H88V88H12Z', 8: 'M50 4 94 50 50 96 6 50Z', 10: 'M50 4 94 44 50 96 6 44Z',
  12: 'M50 4 96 38 78 94H22L4 38Z', 20: 'M50 3 93 27V73L50 97 7 73V27Z',
};
const MAX_DRAWN = 12;

/** Draws the dice a roll throws and the number it adds; the die a side adds takes that side's colour. */
function renderDice(el: HTMLElement, dice: DrawnDie[], added: number): void {
  el.empty();
  const counts = new Map<number, number>();
  for (const { sides } of dice) counts.set(sides, (counts.get(sides) ?? 0) + 1);
  const spoken = [...counts].map(([sides, n]) => `${n}d${sides}`).join(' + ');
  el.setAttr('aria-label', added === 0 ? spoken : `${spoken} ${added > 0 ? '+' : '-'} ${Math.abs(added)}`);
  for (const die of dice.slice(0, MAX_DRAWN)) {
    const cls = die.side ? ['tabletop-suite-die', `tabletop-suite-die--${die.side}`] : ['tabletop-suite-die'];
    const svg = el.createSvg('svg', { cls, attr: { viewBox: '0 0 100 100', 'aria-hidden': 'true' } });
    const shape = DIE_SHAPES[die.sides];
    if (shape) svg.createSvg('path', { attr: { d: shape } });
    else svg.createSvg('circle', { attr: { cx: 50, cy: 50, r: 45 } });
    svg.createSvg('text', { attr: { x: 50, y: die.sides === 4 ? 64 : 52 } }).textContent = String(die.sides);
  }
  if (dice.length > MAX_DRAWN) el.createSpan({ cls: 'tabletop-suite-dice__more', text: `+${dice.length - MAX_DRAWN}` });
  if (added !== 0) el.createSpan({ cls: 'tabletop-suite-dice__added', text: added > 0 ? `+${added}` : `−${-added}` });
}

/** Asks for a side of advantage, a modifier and a flavor, then makes the roll through Atlas. */
export class RollDialog extends Modal {
  private readonly rolling: RollingDice;
  private readonly sides: Side[];
  private side: Side;
  private modifier = '';
  private flavor = '';
  private formulaEl!: HTMLElement;
  private diceEl!: HTMLElement;
  private errorEl!: HTMLElement;
  private rollButton!: ButtonComponent;
  private sideButtons: [Side, HTMLButtonElement][] = [];
  private target: number | undefined;
  /** Roll under; fixed by the set's critical rule, else the GM's pick, Meet or beat on every new dialog. */
  private under = false;
  private targetSetting?: Setting;
  private wayButtons: [boolean, HTMLButtonElement][] = [];

  constructor(app: App, private readonly call: RollCall, private readonly roll: Roll, private readonly settings: RollDialogSettings) {
    super(app);
    // The dice set's dice and rules: what a bare bonus rolls and what advantage does
    this.rolling = call.tool.rollingDice?.(call.options?.set) ?? { dice: [] };
    this.sides = sidesFor(call.formula, this.rolling);
    // Normal unless the click already chose a side (Atlas' own right-click menu on a statblock roll)
    const asked = call.options?.advantage;
    this.side = asked && this.sides.includes(asked) ? asked : 'normal';
  }

  onOpen(): void {
    const { contentEl } = this;
    this.modalEl.addClass('tabletop-suite-roll');
    this.setTitle(rollTitle(this.call.source));
    this.formulaEl = contentEl.createDiv({ cls: 'tabletop-suite-roll__formula' });
    this.diceEl = contentEl.createDiv({ cls: 'tabletop-suite-dice', attr: { role: 'img' } });

    // A roll advantage cannot change (damage, plain dice) gets no side buttons
    if (this.sides.length) {
      const group = contentEl.createDiv({ cls: 'tabletop-suite-roll__sides', attr: { role: 'group', 'aria-label': 'Side of advantage' } });
      this.sideButtons = SIDES.filter(([side]) => side === 'normal' || this.sides.includes(side)).map(([side, label]) => {
        const button = group.createEl('button', { text: label, cls: `tabletop-suite-roll__side--${side}` });
        button.addEventListener('click', () => { this.side = side; this.refresh(); });
        return [side, button];
      });
    }

    new Setting(contentEl).setName('Modifier').setDesc('A dice formula: 1d4, +2, -1d6 + 1').addText((text) => {
      text.setPlaceholder('+2').onChange((value) => { this.modifier = value; this.refresh(); });
      window.setTimeout(() => text.inputEl.focus(), 0);
    });
    new Setting(contentEl).setName('Flavor').setDesc('Optional: what the roll is for')
      .addText((text) => text.onChange((value) => { this.flavor = value; }));
    if (this.settings.target && holdsSetDice(this.call.formula, this.rolling)) this.addTarget(contentEl);

    this.errorEl = contentEl.createDiv({ cls: 'tabletop-suite-roll__error', attr: { role: 'alert' } });
    const footer = contentEl.createDiv({ cls: 'tabletop-suite-roll__footer' });
    this.addShareSwitch(footer);
    this.rollButton = new ButtonComponent(footer).setButtonText('Roll').setCta().onClick(() => this.submit());
    this.scope.register([], 'Enter', (event) => { event.preventDefault(); this.submit(); return false; });
    this.refresh();
  }

  /** Atlas' own "Show to players" setting, shared with the dice tray: it stays as set for every later roll. */
  private addShareSwitch(footer: HTMLElement): void {
    const players = this.settings.shareSwitch ? showRollsToPlayers(this.app) : null;
    if (!players) return void footer.createDiv(); // keeps Roll on the right
    const toggle = new ExtraButtonComponent(footer);
    const show = (): void => {
      const on = players.shown();
      toggle.setIcon(on ? 'eye' : 'eye-off').setTooltip(on ? 'Shown to players' : 'Hidden from players');
      toggle.extraSettingsEl.setAttr('aria-pressed', String(on));
      toggle.extraSettingsEl.toggleClass('is-active', on);
    };
    toggle.onClick(() => { players.set(!players.shown()); show(); });
    show();
  }

  /** The Target field, and the Way to succeed: the set's, else a switch starting at Meet or beat. */
  private addTarget(contentEl: HTMLElement): void {
    const way = setWay(this.rolling);
    this.under = way === 'under';
    this.targetSetting = new Setting(contentEl).setName('Target').addText((text) => {
      text.inputEl.inputMode = 'numeric';
      text.onChange((value) => { this.target = readTarget(value); this.refreshTarget(); });
    });
    if (!way) {
      const group = this.targetSetting.controlEl.createDiv({ cls: 'tabletop-suite-roll__ways', attr: { role: 'group', 'aria-label': 'Way to succeed' } });
      this.wayButtons = ([[false, 'Meet or beat'], [true, 'Roll under']] as const).map(([under, label]) => {
        const button = group.createEl('button', { text: label });
        button.addEventListener('click', () => { this.under = under; this.refreshTarget(); });
        return [under, button];
      });
    }
    this.refreshTarget();
  }

  private refreshTarget(): void {
    this.targetSetting?.setDesc(this.target === undefined ? '' : targetHint(this.target, this.under));
    for (const [under, button] of this.wayButtons) {
      button.toggleClass('is-active', under === this.under);
      button.setAttr('aria-pressed', String(under === this.under));
    }
  }

  /** Writes the Outcome onto Atlas' roll: in its ability name as the settings and "Show to players" allow, else a notice. */
  private mark(roll: RollResult, target: number, under: boolean): void {
    const result = outcome(roll.total, target, under, roll.crit ?? null);
    const name = roll.source?.abilityName;
    roll.tabletopQol = { target, under, outcome: result, ...(name && { name }) };
    // Unknown counts as shown: the Target number must never reach players
    const hidden = showRollsToPlayers(this.app)?.shown() === false;
    if (hidden || this.settings.showOutcome) {
      roll.source = { ...(roll.source ?? { type: 'toolbar' }), abilityName: targetName(name, target, under, result, hidden) };
    } else {
      new Notice(`${name ? `${name} ` : ''}${targetText(target, under)}: ${outcomeLabel(result)} (hidden from players)`);
    }
  }

  private formula(): string {
    return rolledFormula(this.call.formula, this.modifier, this.rolling.dice);
  }

  private refresh(): void {
    const shown = completed(this.formula(), this.rolling.dice);
    this.formulaEl.setText(sidedFormula(shown, this.rolling, this.side));
    renderDice(this.diceEl, thrownDice(shown, this.rolling, this.side), addedNumber(shown, this.rolling, this.side));
    for (const [side, button] of this.sideButtons) {
      button.toggleClass('is-active', side === this.side);
      button.setAttr('aria-pressed', String(side === this.side));
    }
    const problem = this.call.tool.checkRoll?.(this.formula(), withSide(this.call.options, this.side));
    this.errorEl.setText(problem ? `Atlas can't roll this formula (${problem.code}).` : '');
    this.rollButton.setDisabled(Boolean(problem));
  }

  private submit(): void {
    if (this.rollButton.disabled) return;
    const call = {
      ...this.call, formula: this.formula(), source: withFlavor(this.call.source, this.flavor), options: withSide(this.call.options, this.side),
    };
    const { target, under } = this;
    const result = target === undefined || !this.targetSetting
      ? this.roll(call)
      : markRoll(call.tool, (roll) => this.mark(roll, target, under), () => this.roll(call));
    if (result === null) return void this.errorEl.setText('Atlas did not make this roll.');
    this.close();
  }

  onClose(): void {
    this.contentEl.empty();
  }
}
