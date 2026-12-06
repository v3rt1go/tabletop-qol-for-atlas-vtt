import { Plugin, PluginSettingTab, type Command, type ViewCreator } from 'obsidian';
import type { ModuleContext, SuiteModule } from './module.ts';
import { rollDialog } from './modules/roll-dialog/index.ts';
import { rollLog } from './modules/roll-log/index.ts';
import { drawModules } from './module-list.ts';
import { addSuiteButton } from './toolbar-button.ts';

// Every module of the suite, in the order the settings list them.
// shortcut: `any` lets modules with different settings share one list; a second module is the time to revisit
const MODULES: readonly SuiteModule<any>[] = [rollDialog, rollLog];

interface SavedModule {
  enabled?: boolean;
  settings?: object;
}

interface SuiteData {
  modules: Record<string, SavedModule>;
}

export default class TabletopSuite extends Plugin {
  private data: SuiteData = { modules: {} };
  private readonly contexts = new Map<string, ModuleContext<object>>();
  private readonly running = new Map<string, () => void>();
  // Obsidian keeps a view type and a command for the plugin's life and refuses a second registration, so a module
  // turned off and on again swaps in its latest factory and callback here
  private readonly views = new Map<string, ViewCreator>();
  private readonly commands = new Map<string, (() => void) | null>();
  // Each module's view types, closed when the user turns it off; left open on unload, so Obsidian keeps their place
  private readonly moduleViews = new Map<string, Set<string>>();

  async onload(): Promise<void> {
    this.data = { modules: {}, ...((await this.loadData()) as Partial<SuiteData> | null) };
    this.addSettingTab(new SuiteSettingTab(this));
    this.addCommand({ id: 'open-settings', name: 'Open settings', callback: () => this.openSettings() });
    this.app.workspace.onLayoutReady(() => {
      for (const module of MODULES) if (this.isEnabled(module)) this.start(module);
      this.register(addSuiteButton(this));
    });
  }

  onunload(): void {
    for (const stop of this.running.values()) stop();
    this.running.clear();
  }

  get modules(): readonly SuiteModule<object>[] {
    return MODULES;
  }

  isEnabled(module: SuiteModule<object>): boolean {
    return this.data.modules[module.id]?.enabled ?? true;
  }

  async setEnabled(module: SuiteModule<object>, enabled: boolean): Promise<void> {
    this.saved(module).enabled = enabled;
    await this.saveData(this.data);
    if (enabled) {
      this.start(module);
      return;
    }
    this.stop(module);
    for (const type of this.moduleViews.get(module.id) ?? []) this.app.workspace.detachLeavesOfType(type);
  }

  /** The module's settings, its defaults filled in, kept in this plugin's data so a change is saved with it. */
  context(module: SuiteModule<object>): ModuleContext<object> {
    let context = this.contexts.get(module.id);
    if (!context) {
      const saved = this.saved(module);
      saved.settings = { ...module.defaults, ...saved.settings };
      context = {
        app: this.app,
        settings: saved.settings,
        save: () => this.saveData(this.data),
        registerView: (type, factory) => this.registerModuleView(module.id, type, factory),
        addCommand: (command) => this.addModuleCommand(command),
        addRibbonIcon: (icon, title, callback) => this.addRibbonIcon(icon, title, callback),
      };
      this.contexts.set(module.id, context);
    }
    return context;
  }

  private registerModuleView(moduleId: string, type: string, factory: ViewCreator): void {
    let types = this.moduleViews.get(moduleId);
    if (!types) this.moduleViews.set(moduleId, (types = new Set()));
    types.add(type);
    if (!this.views.has(type)) this.registerView(type, (leaf) => this.views.get(type)!(leaf));
    this.views.set(type, factory);
  }

  private addModuleCommand({ callback, ...command }: Command & { callback: () => void }): () => void {
    if (!this.commands.has(command.id)) {
      this.addCommand({
        ...command,
        checkCallback: (checking) => {
          const run = this.commands.get(command.id);
          if (!run) return false;
          if (!checking) run();
          return true;
        },
      });
    }
    this.commands.set(command.id, callback);
    return () => void this.commands.set(command.id, null);
  }

  private saved(module: SuiteModule<object>): SavedModule {
    return (this.data.modules[module.id] ??= {});
  }

  private start(module: SuiteModule<object>): void {
    if (!this.running.has(module.id)) this.running.set(module.id, module.start(this.context(module)));
  }

  private stop(module: SuiteModule<object>): void {
    this.running.get(module.id)?.();
    this.running.delete(module.id);
  }

  private openSettings(): void {
    // shortcut: Obsidian's settings window is not in its typings
    const setting = (this.app as unknown as { setting?: { open(): void; openTabById(id: string): void } }).setting;
    setting?.open();
    setting?.openTabById(this.manifest.id);
  }
}

/** Every module with its switch and settings, drawn as the toolbar button's window draws them. */
class SuiteSettingTab extends PluginSettingTab {
  constructor(private readonly suite: TabletopSuite) {
    super(suite.app, suite);
  }

  display(): void {
    drawModules(this.containerEl, this.suite);
  }
}
