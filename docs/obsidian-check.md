# Checking a change in Obsidian

The test vault (`../test-vault`, stock Atlas, this repository linked in as `.obsidian/plugins/tabletop-qol`) runs in the user's Obsidian. Drive it with the Obsidian CLI (`obsidian help`); every command takes `vault=test-vault`.

## Steps

1. `npm run reload`. It type-checks, builds and reloads the plugin; ends on `Reloaded: tabletop-qol`.
2. Exercise the change with `obsidian vault=test-vault eval code="…"` until each behaviour the change touches has a result printed from the app.
3. For anything the user will look at: `npm run shot -- <scratchpad>/name.png`, then read the image. Done when the picture shows the change as the user will see it.

## eval

- The code is an expression: `return` at the top level is a syntax error. For steps and waits, wrap it: `(async()=>{ …; return result })()`.
- `app`, `document`, `activeWindow`, `activeDocument` are Obsidian's. `require('obsidian')` fails: reach Obsidian classes through a plugin instance, `app.plugins.plugins['tabletop-qol']`.
- Atlas maps: `app.workspace.getLeavesOfType('atlas-vtt')`; a map's store is `view.atlasStore`, its dice tool `view.serviceManager.getToolController().getDiceTool()`.
- A `Modal` opens in Obsidian's active window, which may be the separate Settings window. Before a scripted click that opens one: `window.dispatchEvent(new FocusEvent('focus'))`, then check `activeWindow === window`. Close stray modals with their header button (`.modal-header-button`), not by removing them.
- Scripted pointer events have no real pointer: stub `el.setPointerCapture = () => {}` before dispatching a drag.
- Clean up what you made in the vault (notes, open tabs) and put settings back.

## Screenshots

`npm run shot` (`scripts/obsidian-shot.sh`) brings Obsidian to the front, takes the screenshot and gives focus back to the app that had it. The owner allowed this (2026-12-05). Plain `obsidian dev:screenshot` returns an old frame while Obsidian is in the background (`document.visibilityState === 'hidden'`).

The user may be working in Obsidian: look at the screenshot before any scripted click, and leave their open dialogs alone.
