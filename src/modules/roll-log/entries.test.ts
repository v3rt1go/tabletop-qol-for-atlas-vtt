import assert from 'node:assert/strict';
import { test } from 'node:test';
import { add, DEFAULT_SETTINGS, readEntries, readRoll, readSettings, rowParts, showsMap, type LoggedRoll } from './entries.ts';

// A roll as Atlas 0.22.1 announces it with `dice-rolled`
const atlasRoll = {
  id: 'r1', timestamp: 1000, formula: '2d20kh1+5', modifiers: 5, total: 22, crit: null, advantage: 'advantage', player: 'Player',
  rolls: [{ die: 'd20', value: 17, max: 20 }, { die: 'd20', value: 3, max: 20, dropped: true }],
  source: { type: 'statblock', tokenName: 'Goblin', abilityName: 'Scimitar (sneaky)', tokenImagePath: 'x.png' },
};

const roll = (id: string, extra: Partial<LoggedRoll> = {}): LoggedRoll => ({ id, timestamp: 1, formula: '1d20', total: 10, rolls: [], ...extra });

test('readRoll keeps what the log shows and drops the rest', () => {
  assert.deepEqual(readRoll(atlasRoll, 'Cave'), {
    id: 'r1', timestamp: 1000, map: 'Cave', formula: '2d20kh1+5', total: 22, advantage: 'advantage',
    rolls: [{ die: 'd20', value: 17 }, { die: 'd20', value: 3, dropped: true }],
    source: { tokenName: 'Goblin', abilityName: 'Scimitar (sneaky)' },
  });
  // A saved entry reads back as it was, its map with it
  const saved = readRoll(atlasRoll, 'Cave');
  assert.deepEqual(readRoll(JSON.parse(JSON.stringify(saved))), saved);
});

test('readRoll: missing or odd fields', () => {
  assert.equal(readRoll(null), null);
  assert.equal(readRoll('r1'), null);
  assert.equal(readRoll({ ...atlasRoll, id: 3 }), null);
  assert.equal(readRoll({ ...atlasRoll, total: Number.NaN }), null);
  assert.equal(readRoll({ ...atlasRoll, total: '22' }), null);
  // A toolbar roll: no source, no map
  assert.deepEqual(readRoll({ id: 'r2', total: 4, formula: '1d6', rolls: [{ die: 'd6', value: 4 }], source: { type: 'toolbar' } }),
    { id: 'r2', timestamp: 0, formula: '1d6', total: 4, rolls: [{ die: 'd6', value: 4 }] });
  // Odd values are left out, not kept
  assert.deepEqual(readRoll({ id: 'r3', total: 1, formula: 7, rolls: [null, { die: 'd4' }, { die: 'd4', value: 1 }], crit: 'huge', advantage: 'yes', source: { tokenName: 5 } }),
    { id: 'r3', timestamp: 0, formula: '', total: 1, rolls: [{ die: 'd4', value: 1 }] });
  assert.deepEqual(readRoll({ id: 'r4', total: 1, rolls: 'none', crit: 'low' }), { id: 'r4', timestamp: 0, formula: '', total: 1, rolls: [], crit: 'low' });
});

test('readEntries: a bad list is empty, bad entries and repeats are dropped, the cap holds', () => {
  assert.deepEqual(readEntries(undefined, 500), []);
  assert.deepEqual(readEntries({}, 500), []);
  const saved = [roll('a'), { id: 1 }, roll('b'), roll('a'), roll('c')];
  assert.deepEqual(readEntries(saved, 500).map((r) => r.id), ['a', 'b', 'c']);
  assert.deepEqual(readEntries(saved, 2).map((r) => r.id), ['a', 'b']);
});

test('add: newest first, by id, capped', () => {
  const entries: LoggedRoll[] = [];
  assert.equal(add(entries, roll('a'), 2), true);
  assert.equal(add(entries, roll('b'), 2), true);
  assert.equal(add(entries, roll('a'), 2), false); // heard twice
  assert.equal(add(entries, roll('c'), 2), true);
  assert.deepEqual(entries.map((r) => r.id), ['c', 'b']);
});

test('readSettings: bad values fall back to their defaults', () => {
  assert.deepEqual(readSettings(undefined), DEFAULT_SETTINGS);
  assert.deepEqual(readSettings({ keep: 300, confirmClear: 'yes', clearAtlasLog: 0, waitSeconds: 11, mapName: 'some', entries: 'x' }), DEFAULT_SETTINGS);
  assert.deepEqual(readSettings({ waitSeconds: -1 }).waitSeconds, 4);
  assert.deepEqual(readSettings({ keep: 100, confirmClear: true, clearAtlasLog: false, waitSeconds: 0, mapName: 'never', entries: [roll('a')] }),
    { keep: 100, confirmClear: true, clearAtlasLog: false, waitSeconds: 0, mapName: 'never', entries: [roll('a')] });
  assert.equal(readSettings({ keep: 100, entries: Array.from({ length: 150 }, (_, i) => roll(String(i))) }).entries.length, 100);
});

test('rowParts: who and what for a toolbar, statblock and player roll', () => {
  const toolbar = rowParts(readRoll({ id: 't', total: 4, formula: '1d6', rolls: [{ die: 'd6', value: 4 }], player: 'Player', source: { type: 'toolbar' } })!, true);
  assert.equal(toolbar.who, '');
  assert.equal(toolbar.what, '');
  const statblock = rowParts(readRoll(atlasRoll, 'Cave')!, true);
  assert.deepEqual(statblock, {
    who: 'Goblin', what: 'Scimitar (sneaky)', formula: '2d20kh1+5', total: '22', advantage: 'advantage',
    dice: [{ value: '17', dropped: false }, { value: '3', dropped: true }],
  });
  // A player's public roll for a token carries the token's name and Atlas' fixed `player` label, never shown
  const player = rowParts(readRoll({ ...atlasRoll, player: 'Player', source: { type: 'toolbar', tokenName: 'Mira' } })!, true);
  assert.equal(player.who, 'Mira');
  assert.equal(player.what, '');
  assert.equal(rowParts(roll('c', { crit: 'high' }), true).crit, 'high');
});

test('rowParts: a row before its dice land shows no total, dice or critical', () => {
  const flying = rowParts(readRoll({ ...atlasRoll, crit: 'high' }, 'Cave')!, false);
  assert.equal(flying.total, '…');
  assert.deepEqual(flying.dice, []);
  assert.equal(flying.crit, undefined);
  assert.equal(flying.who, 'Goblin');
  assert.equal(flying.formula, '2d20kh1+5');
  assert.equal(flying.advantage, 'advantage');
});

test('showsMap', () => {
  const one = [roll('a', { map: 'Cave' }), roll('b', { map: 'Cave' })];
  const two = [...one, roll('c', { map: 'Town' })];
  assert.equal(showsMap(one, 'several'), false);
  assert.equal(showsMap(two, 'several'), true);
  assert.equal(showsMap(one, 'always'), true);
  assert.equal(showsMap(two, 'never'), false);
});

// A roll the roll dialog marked with its Target number
const marked = {
  ...atlasRoll, total: 18, source: { ...atlasRoll.source, abilityName: 'Scimitar · from behind: Fail' },
  tabletopQol: { target: 19, under: false, outcome: 'fail', name: 'Scimitar · from behind' },
};

test('readRoll: the Outcome, read field by field and saved', () => {
  const read = readRoll(marked, 'Cave')!;
  assert.deepEqual(read.tabletopQol, { target: 19, under: false, outcome: 'fail', name: 'Scimitar · from behind' });
  assert.deepEqual(readRoll(JSON.parse(JSON.stringify(read))), read);
  const odd = (tabletopQol: unknown) => readRoll({ ...marked, tabletopQol })!.tabletopQol;
  assert.deepEqual(odd({ target: 40, under: true, outcome: 'success' }), { target: 40, under: true, outcome: 'success' }); // no name
  assert.deepEqual(odd({ target: 19, under: false, outcome: 'fail', name: 'x'.repeat(201) }), { target: 19, under: false, outcome: 'fail' });
  assert.equal(odd({ target: '19', under: false, outcome: 'fail' }), undefined);
  assert.equal(odd({ target: Infinity, under: false, outcome: 'fail' }), undefined);
  assert.equal(odd({ target: 19, under: 'no', outcome: 'fail' }), undefined);
  assert.equal(odd({ target: 19, under: false, outcome: 'win' }), undefined);
  assert.equal(odd({ target: 19, outcome: 'fail' }), undefined);
  assert.equal(odd('fail'), undefined);
  assert.equal(readRoll(atlasRoll)!.tabletopQol, undefined);
});

test('rowParts: the Outcome mark after landing, its tooltip, and "what" without the suffix', () => {
  const landed = rowParts(readRoll(marked)!, true);
  assert.deepEqual(landed.outcome, { result: 'fail', tooltip: 'vs 19' });
  assert.equal(landed.what, 'Scimitar · from behind');
  assert.equal(rowParts(readRoll(marked)!, false).outcome, undefined);
  const under = rowParts(readRoll({ ...marked, tabletopQol: { target: 40, under: true, outcome: 'success' } })!, true);
  assert.deepEqual(under.outcome, { result: 'success', tooltip: 'vs 40 or under' });
  assert.equal(under.what, ''); // the roll had no name: the suffix alone is not shown
});
