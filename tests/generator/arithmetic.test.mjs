import test from 'node:test';
import assert from 'node:assert/strict';
import { arithmeticCapacity, generateArithmeticBlock } from '../../assets/js/generator/core/arithmetic.js';

const operations = ['addition', 'subtraction', 'multiplication', 'division'];
const formats = ['result', 'missing-operand', 'mixed'];
const levels = {
  TEST: [10, 3, 36, 66, 6, 9],
  EASY: [10, 5, 36, 66, 15, 25],
  NORMAL: [20, 10, 121, 231, 55, 100],
  HARD: [30, 12, 256, 496, 78, 144],
};
function seeded(seed) {
  return () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32);
}
function key(operation, a, b) {
  const pair = operation === 'addition' || operation === 'multiplication' ? [Math.min(a, b), Math.max(a, b)] : [a, b];
  return pair.join(':');
}
function expectedFacts(operation, maxSum, maxFactor) {
  const facts = new Set();
  const max = ['addition', 'subtraction'].includes(operation) ? maxSum : maxFactor ** 2;
  for (let a = 0; a <= max; a++) {
    for (let b = 0; b <= max; b++) {
      const valid = operation === 'addition' ? a + b <= maxSum
        : operation === 'subtraction' ? b <= a
        : operation === 'multiplication' ? a >= 1 && b >= 1 && a <= maxFactor && b <= maxFactor
        : b >= 1 && b <= maxFactor && a % b === 0 && a / b >= 1 && a / b <= maxFactor;
      if (valid) facts.add(key(operation, a, b));
    }
  }
  return facts;
}
function checkTask(task, operation, difficulty, format, maxSum, maxFactor) {
  const { firstOperand: a, secondOperand: b, result, answer, unknownPosition } = task;
  assert.equal(task.operation, operation);
  assert.equal(task.difficulty, difficulty);
  assert.ok([a, b, result, answer].every(Number.isSafeInteger));
  assert.ok(a >= 0 && b >= 0 && result >= 0);
  if (operation === 'addition') { assert.equal(a + b, result); assert.ok(result <= maxSum); }
  if (operation === 'subtraction') { assert.equal(b + result, a); assert.ok(a <= maxSum); }
  if (operation === 'multiplication') { assert.equal(a * b, result); assert.ok(a >= 1 && a <= maxFactor && b >= 1 && b <= maxFactor); }
  if (operation === 'division') { assert.equal(b * result, a); assert.ok(b >= 1 && b <= maxFactor && result >= 1 && result <= maxFactor); }
  assert.ok(['result', 'second-operand'].includes(unknownPosition));
  if (format === 'result') assert.equal(unknownPosition, 'result');
  if (format === 'missing-operand') assert.equal(unknownPosition, 'second-operand');
  assert.equal(answer, unknownPosition === 'result' ? result : b);
}
for (const [difficulty, [maxSum, maxFactor, ...capacities]] of Object.entries(levels)) {
  for (const [index, operation] of operations.entries()) {
    test(`${difficulty} ${operation}: exact capacity and exhaustive unique blocks in all formats`, () => {
      const capacity = capacities[index];
      assert.equal(arithmeticCapacity(operation, difficulty), capacity);
      const expected = expectedFacts(operation, maxSum, maxFactor);
      assert.equal(expected.size, capacity);
      for (const format of formats) {
        const tasks = generateArithmeticBlock({ operation, difficulty, format, count: capacity }, seeded(14));
        assert.equal(tasks.length, capacity);
        const keys = new Set();
        for (const task of tasks) {
          checkTask(task, operation, difficulty, format, maxSum, maxFactor);
          keys.add(key(operation, task.firstOperand, task.secondOperand));
        }
        assert.deepEqual(keys, expected);
        if (format === 'mixed') {
          const results = tasks.filter(t => t.unknownPosition === 'result').length;
          assert.ok(Math.abs(results * 2 - capacity) <= 1);
        }
      }
    });
  }
}
test('mixed blocks keep balanced formats at every supported count', () => {
  for (const difficulty of Object.keys(levels)) {
    for (const operation of operations) {
      for (let count = 1; count <= Math.min(20, arithmeticCapacity(operation, difficulty)); count++) {
        const tasks = generateArithmeticBlock({ operation, difficulty, format: 'mixed', count }, seeded(count));
        const results = tasks.filter(t => t.unknownPosition === 'result').length;
        assert.ok(Math.abs(results * 2 - count) <= 1);
        assert.equal(new Set(tasks.map(t => key(operation, t.firstOperand, t.secondOperand))).size, count);
      }
    }
  }
});
test('source probabilities select the expected categories before depletion', () => {
  const weights = { TEST: [30, 30, 40], EASY: [15, 20, 25], NORMAL: [10, 15, 15], HARD: [5, 10, 10] };
  for (const [difficulty, [zero, one, unit]] of Object.entries(weights)) {
    for (const operation of operations) {
      for (let ticket = 1; ticket <= 100; ticket++) {
        let calls = 0;
        const [t] = generateArithmeticBlock({ operation, difficulty, format: 'result', count: 1 }, () => calls++ === 0 ? (ticket - 0.5) / 100 : 0);
        const [a, b] = operation === 'subtraction' ? [t.secondOperand, t.result]
          : operation === 'division' ? [t.secondOperand, t.result] : [t.firstOperand, t.secondOperand];
        if (operation === 'addition' || operation === 'subtraction') {
          assert.equal(a === 0 || b === 0 ? 0 : a === 1 || b === 1 ? 1 : 2, ticket <= zero ? 0 : ticket <= zero + one ? 1 : 2);
        } else assert.equal(a === 1 || b === 1, ticket <= unit);
      }
    }
  }
});
test('full capacity terminates even with constant random sources; no shared history', () => {
  for (const difficulty of Object.keys(levels)) {
    for (const operation of operations) {
      const count = arithmeticCapacity(operation, difficulty);
      const settings = Object.freeze({ operation, difficulty, format: 'mixed', count });
      for (const value of [0, 0.5, 1 - Number.EPSILON]) {
        let calls = 0;
        const tasks = generateArithmeticBlock(settings, () => { calls++; return value; });
        assert.ok(calls <= count * 4 + 1);
        assert.equal(new Set(tasks.map(t => key(operation, t.firstOperand, t.secondOperand))).size, count);
      }
      assert.deepEqual(generateArithmeticBlock(settings, seeded(42)), generateArithmeticBlock(settings, seeded(42)));
    }
  }
});
test('invalid operation, difficulty, format and count are rejected before sampling', () => {
  const settings = { operation: 'multiplication', difficulty: 'TEST', format: 'result', count: 6 };
  for (const bad of [{ operation: 'power' }, { difficulty: 'toString' }, { difficulty: 'UNKNOWN' }, { format: 'unknown' }, { count: 7 }, { count: 0 }, { count: -1 }, { count: 2.5 }, { count: NaN }, { count: '2' }]) {
    assert.throws(() => generateArithmeticBlock({ ...settings, ...bad }, () => { assert.fail('unexpected sampling'); }), RangeError);
  }
  assert.throws(() => arithmeticCapacity('power', 'TEST'), RangeError);
  assert.throws(() => generateArithmeticBlock(settings, () => 1), RangeError);
});
