import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { RollingDice, RollSource } from '../../atlas/types.ts';
import {
  addedNumber, completed, diceTerms, rolledFormula, rollTitle, sidedFormula, sidesFor, thrownDice, withFlavor, withModifier, withSide,
} from './dice.ts';

const dnd: RollingDice = { dice: [{ count: 1, sides: 20 }], advantage: { kind: 'keep' }, disadvantage: { kind: 'keep' } };
const daggerheart: RollingDice = { dice: [{ count: 1, sides: 12 }, { count: 1, sides: 12 }], advantage: { kind: 'die', sides: 6 }, disadvantage: { kind: 'die', sides: 6 } };
const edge: RollingDice = { dice: [{ count: 2, sides: 10 }], advantage: { kind: 'number', value: 2 } };

test('formula arithmetic', () => {
  assert.deepEqual(diceTerms('2d20kh1 - 1d4 + 3[d6 label]'), [
    { count: 2, sides: 20, negative: false, plain: false }, { count: 1, sides: 4, negative: true, plain: true },
  ]);
  assert.equal(completed('+2[Proficiency Bonus]', dnd.dice), '1d20 +2[Proficiency Bonus]');
  assert.equal(completed('5', daggerheart.dice), '1d12 + 1d12 + 5');
  assert.equal(completed('', dnd.dice), '1d20');
  assert.equal(completed('1d8+3', dnd.dice), '1d8+3');

  // A dice modifier on a bare bonus keeps the set's d20; a flat one leaves Atlas to add it
  assert.equal(rolledFormula('+2', '1d4', dnd.dice), '1d20 +2 + 1d4');
  assert.equal(rolledFormula('+2', '+1', dnd.dice), '+2 +1');

  assert.deepEqual(sidesFor('+2', dnd), ['advantage', 'disadvantage']);
  assert.deepEqual(sidesFor('1d20+5', dnd), ['advantage', 'disadvantage']);
  assert.deepEqual(sidesFor('1d8+3', dnd), []); // damage: no buttons
  assert.deepEqual(sidesFor('2d20kh1', dnd), []);
  assert.deepEqual(sidesFor('1d12+1d12+3', daggerheart), ['advantage', 'disadvantage']);
  assert.deepEqual(sidesFor('1d12+3', daggerheart), []);
  assert.deepEqual(sidesFor('2d10', edge), ['advantage']);
  assert.deepEqual(sidesFor('+1', { dice: [] }), []);

  assert.equal(sidedFormula('1d20 +2', dnd, 'normal'), '1d20 +2');
  assert.equal(sidedFormula('1d20 +2', dnd, 'advantage'), '2d20kh1 +2');
  assert.equal(sidedFormula('d20+5', dnd, 'disadvantage'), '2d20kl1+5');
  assert.equal(sidedFormula('1d12 + 1d12', daggerheart, 'disadvantage'), '1d12 + 1d12 - 1d6');
  assert.equal(sidedFormula('2d10', edge, 'advantage'), '2d10 + 2');

  assert.deepEqual(thrownDice('1d20 +2', dnd, 'advantage'), [{ sides: 20 }, { sides: 20, side: 'advantage' }]);
  assert.deepEqual(thrownDice('1d12 + 1d12', daggerheart, 'disadvantage'), [{ sides: 12 }, { sides: 12 }, { sides: 6, side: 'disadvantage' }]);
  assert.deepEqual(thrownDice('2d6+3', dnd, 'normal'), [{ sides: 6 }, { sides: 6 }]);
  // The side's die sits beside the set's dice, not after the modifier's
  assert.deepEqual(thrownDice('1d20 +4[Scimitar] +2d6kh1+100', dnd, 'advantage'), [{ sides: 20 }, { sides: 20, side: 'advantage' }, { sides: 6 }, { sides: 6 }]);
  assert.deepEqual(thrownDice('1d12 + 1d12 + 1d4', daggerheart, 'disadvantage'), [{ sides: 12 }, { sides: 12 }, { sides: 6, side: 'disadvantage' }, { sides: 4 }]);

  assert.equal(addedNumber('1d20 -1[Wis]', dnd, 'advantage'), -1);
  assert.equal(addedNumber('1d20 -1[Wis] + 1d4 + 3', dnd, 'normal'), 2);
  assert.equal(addedNumber('2d20kh1 + 5', dnd, 'normal'), 5); // the 1 of kh1 is no constant
  assert.equal(addedNumber('2d10 + 1', edge, 'advantage'), 3);
  assert.equal(addedNumber('1d8', dnd, 'normal'), 0);

  assert.equal(withModifier('1d20+2', ''), '1d20+2');
  assert.equal(withModifier('1d20+2', ' 1d4 '), '1d20+2 + 1d4');
  assert.equal(withModifier('1d20+2', '-1d6 + 1'), '1d20+2 -1d6 + 1');
  assert.equal(withModifier('1d20', '+3'), '1d20 +3');

  assert.deepEqual(withSide(undefined, 'advantage'), { advantage: 'advantage' });
  assert.equal(withSide({ advantage: 'advantage' }, 'normal'), undefined);
  assert.deepEqual(withSide({ set: 'x', advantage: 'advantage' }, 'normal'), { set: 'x' });
  assert.deepEqual(withSide({ set: 'x' }, 'disadvantage'), { set: 'x', advantage: 'disadvantage' });

  const bite: RollSource = { type: 'statblock', tokenName: 'Strixwolf Alpha', abilityName: 'Bite' };
  assert.equal(withFlavor(bite, '  '), bite);
  assert.deepEqual(withFlavor(bite, 'from behind'), { ...bite, abilityName: 'Bite · from behind' });
  assert.deepEqual(withFlavor(undefined, 'Perception'), { type: 'toolbar', abilityName: 'Perception' });

  assert.equal(rollTitle(bite), 'Strixwolf Alpha — Bite');
  assert.equal(rollTitle({ type: 'statblock', statblockPath: 'Monsters/Acid Burrower.md', abilityName: 'Claws' }), 'Acid Burrower — Claws');
  assert.equal(rollTitle(undefined), 'Roll');
});
