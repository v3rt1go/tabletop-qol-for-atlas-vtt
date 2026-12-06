import assert from 'node:assert/strict';
import { test } from 'node:test';
import { clickIntent, opensFor, userClick } from './clicks.ts';

const keys = (held: Partial<Record<'metaKey' | 'ctrlKey' | 'shiftKey' | 'altKey', boolean>> = {}) =>
  ({ metaKey: false, ctrlKey: false, shiftKey: false, altKey: false, ...held });

test('keys on a click', () => {
  assert.equal(clickIntent(keys(), true, false), 'dialog');
  assert.equal(clickIntent(keys({ metaKey: true }), true, false), 'roll');
  assert.equal(clickIntent(keys({ ctrlKey: true }), true, false), 'dialog'); // on a Mac Ctrl-click is a right-click
  assert.equal(clickIntent(keys({ ctrlKey: true }), false, false), 'roll');
  assert.equal(clickIntent(keys({ shiftKey: true }), false, false), 'advantage');
  assert.equal(clickIntent(keys({ altKey: true }), true, true), 'disadvantage');
  // Roll at once by default: the Mod key opens the dialog instead
  assert.equal(clickIntent(keys(), true, true), 'roll');
  assert.equal(clickIntent(keys({ metaKey: true }), true, true), 'dialog');
});

test('which clicks are the user\'s', () => {
  const inside = (...classes: string[]) => ({ closest: (selector: string) => (classes.some((c) => selector.includes(c)) ? {} : null) });
  const click = (target: object) => ({ type: 'click', target }) as unknown as Event;
  assert.equal(userClick(undefined), null);
  assert.equal(userClick({ type: 'message' } as Event), null); // an online player's roll arrives as a network message
  const link = click(inside('atlas-dice-link'));
  assert.equal(userClick(link), link);
  const saved = click(inside('atlas-dice-presets__roll'));
  assert.equal(userClick(saved), saved);
  const repeat = click(inside('atlas-dice-tray__content', 'atlas-dice-tray__history-row'));
  assert.equal(userClick(repeat), repeat);
  const enter = { type: 'keydown', target: inside('atlas-dice-link') } as unknown as Event;
  assert.equal(userClick(enter), enter);
  assert.equal(userClick(click(inside('atlas-dice-tray__content'))), null); // the tray's own formula
  assert.equal(userClick(click(inside())), null); // a rest's roll button, the table log's send button
});

test('which rolls open the dialog', () => {
  const statblock = { source: { type: 'statblock' as const } };
  const onScene = { source: { type: 'statblock' as const }, origin: { viewId: 'v', mapPath: 'm', tokenId: 't' } };
  const tray = { source: undefined };
  assert.equal(opensFor(tray, 'all'), true);
  assert.equal(opensFor(tray, 'statblocks'), false);
  assert.equal(opensFor(statblock, 'statblocks'), true);
  assert.equal(opensFor(statblock, 'scene'), false);
  assert.equal(opensFor(onScene, 'scene'), true);
});
