# Tabletop QoL for Atlas VTT

An [Obsidian](https://obsidian.md) plugin of quality-of-life add-ons for [Atlas VTT](https://github.com/atlas-vtt/atlas-vtt). Each add-on is a **module** you turn on and off by itself. There are two so far:

- **Roll dialog**: before a roll you click, asks for advantage or disadvantage, a modifier and a flavor.
- **Roll log**: every dice roll from every map in one panel in Obsidian's sidebar, kept until you clear it.

Tabletop QoL is a community plugin. It is not made, endorsed or supported by Atlas VTT or Atlas Online.

![The roll log in Obsidian's right sidebar](docs/img/roll-log.png)

## Requirements

- Obsidian desktop 1.13 or later (Windows, macOS or Linux). Mobile is not supported.
- Atlas VTT. Tested with Atlas 0.22.1. Tabletop QoL reaches into parts of Atlas that have no official API, so a new Atlas release can break a module until Tabletop QoL is updated. When it can't find what it needs, a module stops quietly or tells you once; it never breaks Atlas' own rolls.

## Install

Tabletop QoL is not in Obsidian's community plugin list yet.

**With BRAT** (gets updates automatically):

1. Install and enable the [BRAT](https://obsidian.md/plugins?id=obsidian42-brat) plugin from *Settings → Community plugins → Browse*.
2. Run the command *BRAT: Add a beta plugin for testing* (or open BRAT's settings and choose *Add beta plugin*).
3. Enter `https://github.com/v3rt1go/tabletop-qol-for-atlas-vtt` and choose *Add plugin*.
4. Turn on **Tabletop QoL for Atlas VTT** in *Settings → Community plugins*.

**By hand:**

1. Download `main.js`, `manifest.json` and `styles.css` from the [latest release](https://github.com/v3rt1go/tabletop-qol-for-atlas-vtt/releases/latest).
2. In your vault, make the folder `.obsidian/plugins/tabletop-qol/` (`.obsidian` is hidden; on macOS press `Cmd+Shift+.` in Finder to show it).
3. Put the three files in it.
4. In Obsidian, open *Settings → Community plugins*, turn off *Restricted mode* if it is on, reload the list, and turn on **Tabletop QoL for Atlas VTT**.

To update by hand, replace the three files with the ones from the newer release and reload Obsidian.

## Turning modules on and off

Both modules are on once the plugin is. Each has a card with an **Enabled** switch and, while it is on, its own settings. The cards are in two places, and a change in one shows in the other:

- *Settings → Tabletop QoL for Atlas VTT* (under *Community plugins* in the sidebar).
- The **puzzle button** that Tabletop QoL adds to Atlas' map toolbar (in the GM's view, just before the GM view switch). It opens a window you can move by its title bar.

## Roll dialog

Before a roll you click (in the dice tray, a statblock or a note), a dialog opens and asks how to roll:

- **Advantage, normal or disadvantage**, following the dice set's own rule: D&D keeps the best of two d20s, Daggerheart adds a d6. A roll advantage can't change, like damage, gets no buttons. If you chose a side in Atlas' own right-click menu, the dialog starts on it.
- **A modifier**: a number or dice, such as `+2`, `1d4` or `-1d6 + 1`.
- **A flavor**: a note that shows with the roll's name in Atlas' dice log.
- **The dice it will throw**, drawn as you change the choices, with the die that advantage adds in its colour.

Press **Roll** (or Enter) to roll through Atlas as usual: same 3D dice, same dice log, same sharing with players.

Shortcuts skip the dialog:

| Click | Rolls |
|---|---|
| Shift-click | with advantage |
| Alt-click (Option-click on a Mac) | with disadvantage |
| Ctrl-click (Cmd-click on a Mac) | at once, as clicked |

Only rolls you click open the dialog. Rolls Atlas makes by itself, such as a rest's or a player's online roll, go through untouched.

Settings:

- **Open the dialog for**: every roll (default), statblock rolls only, or rolls of tokens on the scene.
- **Roll at once by default**: a plain click rolls without the dialog, and Ctrl/Cmd-click opens it. Off by default.
- **"Show to players" switch**: shows Atlas' own "Show to players" switch in the dialog. It changes the setting for every roll, as the dice tray's switch does. Off by default.

## Roll log

A panel that lists every dice roll from every open map, newest first, until you clear it. Open it with the **dice icon** in the left ribbon or the command **Open roll log**. It opens in the right sidebar, beside Outline and Backlinks; drag it anywhere, as any Obsidian panel.

Atlas has its own dice log, inside the map, with the map's last 20 rolls. The roll log is for the GM's side of the screen: it keeps hundreds of rolls, from every map in one list, and they are still there after Obsidian restarts.

Each row shows:

- the time and, if you want it, the map's name;
- who rolled: the token or statblock's name (blank for a roll from the dice tray);
- what was rolled: the ability's name, with the roll dialog's flavor;
- the formula, the dice (dropped dice struck through) and the total;
- an Advantage or Disadvantage mark, and a Critical or Critical fail mark.

A new row shows at once with "…" in place of the total. The total and dice fill in a few seconds later, so the log doesn't spoil the 3D dice still in the air.

Which rolls are in it: every roll Atlas' dice tool makes on an open map, including online players' public rolls (under their token's name; Atlas doesn't record which player rolled). Not in it: a player's private roll to the GM (blind or whispered), a statblock roll made with no map open, and the table log's chat, images and loot.

The **Clear** button (trash icon, top right) empties the log.

Settings:

- **Rolls to keep**: 100, 250, 500 (default) or 1000. Past it the oldest roll is dropped. Lowering it drops the oldest at once.
- **Ask before clearing**: Clear asks first, in a confirm window. Off by default.
- **Clear Atlas' dice log too**: Clear also empties Atlas' own dice log on every open map, for the scene each map shows. Other scenes and closed maps keep their rolls. On by default.
- **Wait for dice**: how many seconds a total stays hidden, 0 to 10 (default 4). 0 shows it at once.
- **Show the map's name**: always, never, or with more than one map (default).

## Files Tabletop QoL writes

Only its own `data.json` in `.obsidian/plugins/tabletop-qol/`: which modules are on, their settings, and the roll log's rolls (about 150 KB at 500 rolls). Clear the roll log, or delete the file, to remove them. Clearing with "Clear Atlas' dice log too" on also empties Atlas' dice log in your open maps, as Atlas' own clear button does.

## Network use

None. Tabletop QoL talks to nothing on the internet.

## Licence

Tabletop QoL is licensed under the [GNU Affero General Public License v3.0](LICENSE) (AGPL-3.0-only), as Atlas VTT is.

## Building

`npm install`, then `npm run build` (type-checks and builds `main.js`), `npm run dev` (rebuilds on change) and `npm test`.
