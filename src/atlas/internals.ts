// Every reach into Atlas VTT's internals is in this file: Atlas has no official calls for these.
// Each one checks what it finds and gives up quietly when an Atlas release has changed it.
import type { App, EventRef } from 'obsidian';
import type { DiceTool, RollCall, RollResult } from './types.ts';

const ATLAS_PLUGIN = 'atlas-vtt';
const ATLAS_MAP_VIEW = 'atlas-vtt';
const INTERCEPTED = Symbol('tabletop-qol intercepted');

interface AtlasSettings {
  get(name: 'localPlayerView'): { showDiceRolls?: unknown } | undefined;
  set(name: 'localPlayerView', change: { showDiceRolls: boolean }): void;
}

/** Atlas' settings service, or null where this Atlas has none the suite can read. */
function atlasSettings(app: App): AtlasSettings | null {
  // shortcut: Obsidian's plugin registry is not in its typings
  const settings = (app as unknown as { plugins?: { plugins?: Record<string, { settingsService?: AtlasSettings }> } })
    .plugins?.plugins?.[ATLAS_PLUGIN]?.settingsService;
  return typeof settings?.get === 'function' && typeof settings.set === 'function' ? settings : null;
}

/**
 * Atlas' "Show to players" setting, the one the dice tray's switch changes: whether the GM's rolls reach the
 * players. Null where this Atlas has no such setting.
 */
export function showRollsToPlayers(app: App): { shown(): boolean; set(shown: boolean): void } | null {
  const settings = atlasSettings(app);
  if (!settings || typeof settings.get('localPlayerView')?.showDiceRolls !== 'boolean') return null;
  return {
    shown: () => settings.get('localPlayerView')?.showDiceRolls === true,
    set: (shown) => settings.set('localPlayerView', { showDiceRolls: shown }),
  };
}

/** The dice tool of any open map. All maps share its class. */
function anyDiceTool(app: App): DiceTool | null {
  for (const leaf of app.workspace.getLeavesOfType(ATLAS_MAP_VIEW)) {
    const view = leaf.view as unknown as { serviceManager?: { getToolController?(): { getDiceTool?(): DiceTool } | undefined } };
    const tool = view.serviceManager?.getToolController?.()?.getDiceTool?.();
    if (tool) return tool;
  }
  return null;
}

interface MapBus {
  on(event: 'dice-rolled', listener: (roll: unknown) => void): unknown;
  off(event: 'dice-rolled', listener: (roll: unknown) => void): unknown;
}

/**
 * Calls `listener` with every roll any open map's dice tool makes (`dice-rolled` on the map's bus), and the map's
 * name. Maps opened later and popouts are joined when the layout changes. Returns what stops it.
 */
export function onRolled(app: App, listener: (roll: unknown, map: string | undefined) => void): () => void {
  const joined = new Map<MapBus, (roll: unknown) => void>();

  const join = (): void => {
    const open = new Set<MapBus>();
    for (const leaf of app.workspace.getLeavesOfType(ATLAS_MAP_VIEW)) {
      const view = leaf.view as unknown as { file?: { basename?: string } | null; serviceManager?: { getEventBus?(): MapBus } };
      const bus = view.serviceManager?.getEventBus?.();
      if (typeof bus?.on !== 'function' || typeof bus.off !== 'function') continue;
      open.add(bus);
      if (joined.has(bus)) continue;
      // Atlas' emitter calls listeners in turn with no `try`: a throw would skip its own log and online sharing.
      // Only `on`, never `prependListener`, and the roll is only read: holding it breaks Atlas Online's roll attribution.
      const heard = (roll: unknown): void => {
        try { listener(roll, view.file?.basename); } catch (error) { console.error('[Tabletop QoL] roll log:', error); }
      };
      bus.on('dice-rolled', heard);
      joined.set(bus, heard);
    }
    for (const [bus, heard] of joined) {
      if (open.has(bus)) continue;
      bus.off('dice-rolled', heard);
      joined.delete(bus);
    }
  };

  join();
  const layout: EventRef = app.workspace.on('layout-change', join);
  return () => {
    app.workspace.offref(layout);
    for (const [bus, heard] of joined) bus.off('dice-rolled', heard);
    joined.clear();
  };
}

/**
 * Empties Atlas' dice log on every open map, as its own clear button does: for the scene each map shows. Other scenes
 * and closed maps keep theirs. Skips a map it can't reach.
 */
export function clearDiceLogs(app: App): void {
  for (const leaf of app.workspace.getLeavesOfType(ATLAS_MAP_VIEW)) {
    const view = leaf.view as unknown as { serviceManager?: { getToolController?(): { getDiceTool?(): DiceTool } | undefined } };
    view.serviceManager?.getToolController?.()?.getDiceTool?.()?.clearHistory?.();
  }
}

/** Makes the roll as Atlas would have, with no interception. */
export type Roll = (call: RollCall) => unknown;

/**
 * Sends every roll any map makes through `intercept`, which returns Atlas' result or null while it holds the roll.
 * Wraps `rollDice` on the class of Atlas' dice tool once a map is open, so every map and every caller goes through
 * it. Returns what undoes it. `unsupported` is called once when Atlas has no such method.
 */
export function interceptRolls(app: App, intercept: (call: RollCall, roll: Roll) => unknown, unsupported: () => void): () => void {
  const restores: (() => void)[] = [];
  let warned = false;

  const wrap = (): void => {
    const tool = anyDiceTool(app);
    if (!tool) return; // no map open yet; tried again when the layout changes
    const proto = Object.getPrototypeOf(tool) as DiceTool & { rollDice: { [INTERCEPTED]?: true } };
    const original = proto.rollDice;
    if (typeof original !== 'function') {
      if (!warned) unsupported();
      warned = true;
      return;
    }
    if (original[INTERCEPTED]) return;
    const roll: Roll = (call) => original.call(call.tool, call.formula, call.source, call.origin, call.options);
    const rollDice = function (this: DiceTool, ...[formula, source, origin, options]: Parameters<DiceTool['rollDice']>): unknown {
      return intercept({ tool: this, formula, source, origin, options }, roll);
    };
    proto.rollDice = Object.assign(rollDice, { [INTERCEPTED]: true as const });
    restores.push(() => { proto.rollDice = original; });
  };

  wrap();
  const layout: EventRef = app.workspace.on('layout-change', wrap);
  return () => {
    app.workspace.offref(layout);
    while (restores.length) restores.pop()?.();
  };
}

/**
 * Calls `mark` with the first roll `tool` announces while `run` makes it, before Atlas' own listeners read it, so a
 * change shows on Atlas' card, in its dice log and in what it shares with players. Returns what `run` returns. Where
 * the tool has no bus Atlas' way, the roll is made unmarked.
 */
export function markRoll<T>(tool: DiceTool, mark: (roll: RollResult) => void, run: () => T): T {
  const bus = (tool as unknown as { eventBus?: Partial<MapBus> & { prependListener?: MapBus['on'] } }).eventBus;
  if (typeof bus?.prependListener !== 'function' || typeof bus.off !== 'function') return run();
  let marked = false;
  // `prependListener` breaks `onRolled`'s rule on purpose: that rule guards against holding a roll, which breaks Atlas
  // Online's roll attribution. This holds nothing: two fields change in the same synchronous emit, before any Atlas
  // listener runs. See docs/15-target-number.md in tabletop-suite, "Marking the roll".
  const listener = (roll: unknown): void => {
    if (marked) return;
    marked = true;
    try {
      if (typeof roll === 'object' && roll !== null && typeof (roll as RollResult).total === 'number') mark(roll as RollResult);
    } catch (error) { console.error('[Tabletop QoL] target number:', error); }
  };
  bus.prependListener('dice-rolled', listener);
  try { return run(); } finally { bus.off('dice-rolled', listener); }
}

/**
 * Keeps an element made by `make` first in every map's toolbar end slot, just before Atlas' GM view switch. Only the
 * GM's toolbar has that slot. React redraws the toolbar and drops foreign nodes, so each map is watched and the element
 * put back. Returns what removes it.
 */
export function addToolbarEnd(app: App, make: () => HTMLElement): () => void {
  const placed = new Map<HTMLElement, { element: HTMLElement; observer: MutationObserver }>();
  const place = (map: HTMLElement, element: HTMLElement): void => {
    const end = map.querySelector('.atlas-main-toolbar > .atlas-toolbar-end');
    if (end && end.firstElementChild !== element) end.prepend(element);
  };
  const forget = (map: HTMLElement): void => {
    const entry = placed.get(map);
    entry?.observer.disconnect();
    entry?.element.remove();
    placed.delete(map);
  };
  const scan = (): void => {
    const maps = new Set(app.workspace.getLeavesOfType(ATLAS_MAP_VIEW).map((leaf) => leaf.view.containerEl));
    for (const map of placed.keys()) if (!maps.has(map)) forget(map);
    for (const map of maps) {
      if (placed.has(map)) continue;
      const element = make();
      const observer = new MutationObserver(() => place(map, element));
      observer.observe(map, { childList: true, subtree: true });
      placed.set(map, { element, observer });
      place(map, element);
    }
  };

  scan();
  const layout: EventRef = app.workspace.on('layout-change', scan);
  return () => {
    app.workspace.offref(layout);
    for (const map of [...placed.keys()]) forget(map);
  };
}
