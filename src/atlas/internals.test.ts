import assert from 'node:assert/strict';
import { test } from 'node:test';
import { markRoll } from './internals.ts';
import type { DiceTool, RollResult } from './types.ts';

// Atlas' emitter as far as markRoll uses it: listeners in order, a throw ends the emit
function fakeTool() {
  let listeners: ((roll: unknown) => void)[] = [];
  const seen: unknown[] = [];
  const eventBus = {
    on: (_: string, l: (roll: unknown) => void) => { listeners.push(l); },
    prependListener: (_: string, l: (roll: unknown) => void) => { listeners = [l, ...listeners]; },
    off: (_: string, l: (roll: unknown) => void) => { listeners = listeners.filter((x) => x !== l); },
    emit: (roll: unknown) => { for (const l of [...listeners]) l(roll); },
  };
  eventBus.on('dice-rolled', (roll) => seen.push(structuredClone(roll))); // Atlas' own listener reads what it gets
  const tool = { eventBus, rollDice: () => null } as unknown as DiceTool;
  return { tool, eventBus, seen, count: () => listeners.length };
}

test('markRoll marks the first roll before Atlas reads it, then leaves the bus as it was', () => {
  const { tool, eventBus, seen, count } = fakeTool();
  const made = markRoll(tool, (roll) => { roll.tabletopQol = { target: 15, under: false, outcome: 'success' }; }, () => {
    eventBus.emit({ total: 16 });
    eventBus.emit({ total: 3 });
    return 'made';
  });
  assert.equal(made, 'made');
  assert.deepEqual(seen, [{ total: 16, tabletopQol: { target: 15, under: false, outcome: 'success' } }, { total: 3 }]);
  assert.equal(count(), 1);
});

test('markRoll: a throw in mark leaves the roll to Atlas; a refused roll still removes the listener', () => {
  const { tool, eventBus, seen, count } = fakeTool();
  const error = console.error;
  const logged: unknown[] = [];
  console.error = (...args: unknown[]) => { logged.push(args[0]); };
  try {
    markRoll(tool, () => { throw new Error('boom'); }, () => eventBus.emit({ total: 7 }));
  } finally { console.error = error; }
  assert.deepEqual(seen, [{ total: 7 }]);
  assert.equal(logged.length, 1);
  assert.throws(() => markRoll(tool, () => {}, () => { throw new Error('refused'); }));
  assert.equal(count(), 1);
});

test('markRoll: no bus, the roll is made unmarked', () => {
  let marked = false;
  const result = markRoll({ rollDice: () => null } as DiceTool, (_: RollResult) => { marked = true; }, () => 4);
  assert.equal(result, 4);
  assert.equal(marked, false);
});
