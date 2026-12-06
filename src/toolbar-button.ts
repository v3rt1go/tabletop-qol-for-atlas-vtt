import { Modal, setIcon } from 'obsidian';
import { NATIVE_MODAL_CLASSES, TOOL_BUTTON, TOOLTIP } from './atlas/dom.ts';
import { addToolbarEnd } from './atlas/internals.ts';
import type TabletopSuite from './main.ts';
import { drawModules } from './module-list.ts';

const NAME = 'Tabletop QoL for Atlas VTT';

/** The Suite's window: every module, its switch and its settings, as the settings tab shows them. */
class SuiteModal extends Modal {
  constructor(private readonly suite: TabletopSuite) {
    super(suite.app);
  }

  onOpen(): void {
    // Atlas' own classes for an Obsidian modal: its close control and title then look like Atlas' windows.
    this.modalEl.addClass(...NATIVE_MODAL_CLASSES, 'tabletop-suite-modal');
    this.setTitle(NAME);
    this.movable();
    this.contentEl.createEl('p', { cls: 'tabletop-suite-modal__intro', text: 'Add-ons for Atlas VTT. Turn each one on or off and change its settings here; changes apply at once.' });
    drawModules(this.contentEl.createDiv(), this.suite);
  }

  /** Moved by its title bar, as Atlas' random tables window is; the title bar stays inside the window. */
  private movable(): void {
    const { modalEl } = this;
    const handle = modalEl.querySelector<HTMLElement>('.modal-header') ?? this.titleEl;
    handle.addClass('tabletop-suite-modal__handle');
    let x = 0;
    let y = 0;
    handle.addEventListener('pointerdown', (down) => {
      if (down.button !== 0) return;
      const win = modalEl.win;
      // Where the window would be with no move, and how far the pointer is into it.
      const rect = modalEl.getBoundingClientRect();
      const left = rect.left - x;
      const top = rect.top - y;
      const grab = { x: down.clientX - x, y: down.clientY - y };
      const keep = 48; // px of the title bar that stay on screen
      const move = (event: PointerEvent): void => {
        x = Math.min(Math.max(event.clientX - grab.x, keep - left - rect.width), win.innerWidth - keep - left);
        y = Math.min(Math.max(event.clientY - grab.y, -top), win.innerHeight - keep - top);
        modalEl.style.translate = `${x}px ${y}px`;
      };
      const end = (): void => {
        handle.removeEventListener('pointermove', move);
        handle.removeEventListener('pointerup', end);
        handle.removeEventListener('pointercancel', end);
      };
      handle.setPointerCapture(down.pointerId);
      handle.addEventListener('pointermove', move);
      handle.addEventListener('pointerup', end);
      handle.addEventListener('pointercancel', end);
    });
  }

  onClose(): void {
    this.contentEl.empty();
  }
}

/**
 * A tooltip like Atlas' toolbar tooltips: their markup and classes (`tooltip.scss`, global, not under Atlas' root
 * class), above the button after Atlas' 300 ms delay. Obsidian's own tooltip does not show over Atlas' toolbar.
 */
function atlasTooltip(button: HTMLElement, text: string): void {
  let tip: HTMLElement | null = null;
  let timer = 0;
  const hide = (): void => {
    button.win.clearTimeout(timer);
    tip?.remove();
    tip = null;
  };
  button.addEventListener('pointerenter', (event) => {
    if (event.pointerType === 'touch') return;
    hide();
    timer = button.win.setTimeout(() => {
      if (!button.isConnected) return;
      const rect = button.getBoundingClientRect();
      tip = button.doc.body.createDiv({ cls: `${TOOLTIP.content} tabletop-suite-tooltip`, attr: { 'aria-hidden': 'true' } });
      tip.createDiv({ cls: TOOLTIP.inner }).createSpan({ cls: TOOLTIP.label, text });
      tip.style.left = `${rect.left + rect.width / 2}px`;
      tip.style.top = `${rect.top - 10}px`;
    }, TOOLTIP.delayMs);
  });
  button.addEventListener('pointerleave', hide);
  button.addEventListener('click', hide);
}

/** The Suite's button in each map's toolbar, just before the GM view switch; it opens the Suite's window. Returns what removes it. */
export function addSuiteButton(suite: TabletopSuite): () => void {
  return addToolbarEnd(suite.app, () => {
    // Atlas' own toolbar button markup, so it looks and sizes like its neighbours.
    const item = createDiv({ cls: TOOL_BUTTON.item });
    const button = item.createEl('button', {
      cls: TOOL_BUTTON.button,
      attr: { 'aria-label': `${NAME} modules`, 'aria-haspopup': 'dialog' },
    });
    atlasTooltip(button, `${NAME} modules`);
    setIcon(button, 'puzzle');
    button.addEventListener('click', () => new SuiteModal(suite).open());
    return item;
  });
}
