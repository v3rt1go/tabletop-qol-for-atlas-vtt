import type { App, Command, Plugin, ViewCreator } from 'obsidian';

/** What a module gets from the suite: its settings, kept between sessions, and how to save them. */
export interface ModuleContext<S> {
  app: App;
  /** Read when needed, not copied: the settings tab changes it in place. */
  settings: S;
  save(): Promise<void>;
  /**
   * Registers a view type once for the plugin's life; a later call for the same type replaces its factory. Its leaves
   * close when the user turns the module off.
   */
  registerView(type: string, factory: ViewCreator): void;
  /** Adds a command, offered until what this returns is called. Registered once per id for the plugin's life. */
  addCommand(command: Command & { callback: () => void }): () => void;
  /** Obsidian's own; the caller removes the icon when it stops. */
  addRibbonIcon: Plugin['addRibbonIcon'];
}

/** One add-on of the suite, turned on and off in the suite's settings. */
export interface SuiteModule<S extends object> {
  id: string;
  name: string;
  description: string;
  defaults: S;
  /** Starts the module; returns what stops it. */
  start(context: ModuleContext<S>): () => void;
  /** Draws the module's own settings, shown under its switch while it is on. */
  settings?(el: HTMLElement, context: ModuleContext<S>): void;
}
