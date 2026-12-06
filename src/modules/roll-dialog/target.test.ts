import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { RollingDice } from '../../atlas/types.ts';
import { holdsSetDice, labelsBesides, outcome, outcomeIn, readTarget, setWay, targetCondition, targetHint, targetName, targetText, unmarked } from './dice.ts';

const d20: RollingDice = { dice: [{ count: 1, sides: 20 }], crit: 'natural' };

test('setWay: the dice set\'s critical rule decides, none or a missing rule lets the GM pick', () => {
  assert.equal(setWay({ dice: [], crit: 'roll-under' }), 'under');
  for (const crit of ['natural', 'doubles', 'high-total'] as const) assert.equal(setWay({ dice: [], crit }), 'over');
  assert.equal(setWay({ dice: [], crit: 'none' }), undefined);
  assert.equal(setWay({ dice: [] }), undefined); // an older Atlas
});

test('holdsSetDice: a Test holds all of the set\'s dice, with or without an advantage rule', () => {
  assert.equal(holdsSetDice('1d20+5', d20), true);
  assert.equal(holdsSetDice('+5', d20), true);
  assert.equal(holdsSetDice('1d20+5+1d4', d20), true); // Blessed
  assert.equal(holdsSetDice('1d8+3', d20), false); // damage
  assert.equal(holdsSetDice('2d6', d20), false);
  assert.equal(holdsSetDice('+1', { dice: [] }), false);
});

test('readTarget: a whole number, else none', () => {
  assert.equal(readTarget(''), undefined);
  assert.equal(readTarget(' 15 '), 15);
  assert.equal(readTarget('-2'), -2);
  assert.equal(readTarget('1.5'), undefined);
  assert.equal(readTarget('abc'), undefined);
  assert.equal(readTarget('15abc'), undefined);
});

test('outcome: meet or beat, roll under, and Atlas\' crit first', () => {
  assert.equal(outcome(15, 15, false, null), 'success');
  assert.equal(outcome(16, 15, false, null), 'success');
  assert.equal(outcome(14, 15, false, null), 'fail');
  assert.equal(outcome(40, 40, true, null), 'success');
  assert.equal(outcome(39, 40, true, null), 'success');
  assert.equal(outcome(41, 40, true, null), 'fail');
  assert.equal(outcome(10, 15, false, 'high'), 'success');
  assert.equal(outcome(25, 15, false, 'low'), 'fail');
  assert.equal(outcome(1, 0, true, 'high'), 'success'); // a d100 01 above its target
  assert.equal(outcome(20, 40, true, 'low'), 'fail');
});

test('targetText and targetHint', () => {
  assert.equal(targetText(15, false), 'vs 15');
  assert.equal(targetText(40, true), 'vs 40 or under');
  assert.equal(targetHint(15, false), 'Needs 15 or more');
  assert.equal(targetHint(40, true), 'Needs 40 or less');
});

test('targetName: the suffix, the Target number only when asked, the name cut and never the suffix', () => {
  assert.equal(targetName('Scimitar · from behind', 15, false, 'success', false), 'Scimitar · from behind: Success');
  assert.equal(targetName('Scimitar · from behind', 15, false, 'success', true), 'Scimitar · from behind · vs 15: Success');
  assert.equal(targetName('Spot Hidden', 40, true, 'fail', true), 'Spot Hidden · vs 40 or under: Fail');
  assert.equal(targetName(undefined, 15, false, 'fail', false), 'Fail');
  assert.equal(targetName(undefined, 15, false, 'fail', true), 'vs 15: Fail');
  const cut = targetName('x'.repeat(300), 15, false, 'success', true);
  assert.equal(cut.length, 200);
  assert.ok(cut.endsWith('… · vs 15: Success'));
  assert.equal(targetName('x'.repeat(185), 15, false, 'fail', true).length, 199); // fits: not cut
});

test('outcomeIn: the Outcome a name as Atlas shows it ends with, or before its labels', () => {
  assert.equal(outcomeIn('Scimitar · from behind: Success'), 'success');
  assert.equal(outcomeIn('from behind · vs 15: Fail'), 'fail');
  assert.equal(outcomeIn('Dex: Success + Dex'), 'success'); // Atlas joins the formula's labels after it
  assert.equal(outcomeIn('Fail'), 'fail');
  assert.equal(outcomeIn('Success + Dex'), 'success');
  assert.equal(outcomeIn('Hit Points'), null);
  assert.equal(outcomeIn('Successful Strike'), null);
  assert.equal(outcomeIn('Note: Failure'), null);
});

test('targetCondition: the Target number and the Way to succeed, in words', () => {
  assert.equal(targetCondition(15, false), 'Target 15 or more');
  assert.equal(targetCondition(40, true), 'Target 40 or less');
});

test('unmarked: a re-roll of a marked roll gets its name back and its Target number to compare again', () => {
  const marked = { type: 'statblock' as const, tokenName: 'Goblin', abilityName: 'Str: Fail', tabletopQol: { target: 15, under: false, name: 'Str' } };
  assert.deepEqual(unmarked(marked), { source: { type: 'statblock', tokenName: 'Goblin', abilityName: 'Str' }, again: { target: 15, under: false } });
  // A roll that had no name has none again
  assert.deepEqual(unmarked({ type: 'toolbar', abilityName: 'Success', tabletopQol: { target: 12, under: true } }), { source: { type: 'toolbar' }, again: { target: 12, under: true } });
  const plain = { type: 'toolbar' as const, abilityName: 'Perception' };
  assert.deepEqual(unmarked(plain), { source: plain });
  assert.deepEqual(unmarked(undefined), { source: undefined });
  // Odd stashes are left alone: the source came back from a saved map
  assert.deepEqual(unmarked({ type: 'toolbar', tabletopQol: { target: '15' } } as never), { source: { type: 'toolbar', tabletopQol: { target: '15' } } });
});

test('labelsBesides: the labels Atlas would have merged with the name are dropped', () => {
  const dex = [{ label: 'Dex', value: 2 }, { label: 'Bless', value: 1 }];
  assert.deepEqual(labelsBesides(dex, 'dex'), [{ label: 'Bless', value: 1 }]);
  assert.deepEqual(labelsBesides(dex, 'Dex · from behind'), dex);
  assert.deepEqual(labelsBesides([{ label: 'Sleight of Hand', value: 3 }], 'Sleight-of Hand!'), [{ label: 'Sleight of Hand', value: 3 }]);
  assert.deepEqual(labelsBesides([{ label: 'Sleight of Hand', value: 3 }], 'Sleight of  Hand!'), []);
  assert.equal(labelsBesides(undefined, 'Dex'), undefined);
});
