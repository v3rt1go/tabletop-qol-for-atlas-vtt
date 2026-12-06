# Tabletop QoL for Atlas VTT

An Obsidian plugin (id `tabletop-qol`) of modules for Atlas VTT: the roll dialog and the roll log. `src/main.ts` holds the module list; each module is in `src/modules/<id>/`.

- Every reach into Atlas (DOM names, internals) lives in `src/atlas/`. `npm test` fails on one outside it (`src/reach-boundary.test.ts`).
- Prefer Atlas' official API where it has a call for the job.
- A reach that wraps or replaces an Atlas method changes what every caller of it sees: list every caller in Atlas' source and what it does with the value before the change is ready.
- `npm test` runs the unit tests; `npm run build` type-checks and builds `main.js`.

## Checking a change in Obsidian

Details and `eval` tips: `docs/obsidian-check.md`. In short: the test vault (`../test-vault`, stock Atlas, the plugin linked in as `.obsidian/plugins/tabletop-qol`) runs in the owner's Obsidian. Drive it with the Obsidian CLI; every command takes `vault=test-vault`.

1. `npm run reload`: type-checks, builds and reloads the plugin.
2. Exercise the change with `obsidian vault=test-vault eval code="(async()=>{ …; return result })()"` (an expression; top-level `return` is a syntax error).
3. Screenshots: `npm run shot -- <absolute path>.png` brings Obsidian to the front, takes the shot and gives focus back. Look at it before any scripted click: the owner may be using Obsidian.

Public screenshots show only the plugin's own UI or Atlas' starter content, never third-party maps or art.

## Releasing

Bump `version` in `manifest.json` and `package.json`, add it to `versions.json`, commit, then `npm run build` and `gh release create <version> main.js manifest.json styles.css` (the tag is the bare version, as Obsidian and BRAT expect).

## Where planning lives

Issues, milestones, plans and decisions for this plugin live in the private repository `v3rt1go/tabletop-suite` (local `../atlas-extensions`, start at `docs/HANDOFF.md`). File issues there: `gh … -R v3rt1go/tabletop-suite`, never on this repository. Commit here as you work; push this repository only when publishing a release.
