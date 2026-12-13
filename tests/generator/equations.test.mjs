import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { equationCapacity, equationSolutions, evaluateEquationExpression, generateEquationBlock, MAX_ADVANCED_EQUATION_BLOCK_SIZE } from '../../assets/js/generator/core/equations.js';

const basic = ['X_PLUS_A', 'A_PLUS_X', 'X_MINUS_A', 'A_MINUS_X'];
const easy = [...basic, 'ADD_RESULT', 'SUBTRACT_RESULT', 'X_TIMES_A', 'A_TIMES_X', 'MULTIPLY_RESULT', 'X_DIV_A', 'A_DIV_X', 'DIVIDE_RESULT'];
const levels = { TEST: basic, EASY: easy, NORMAL: Array.from({length: 8}, (_, i) => `NORMAL_${i+1}`), HARD: Array.from({length: 8}, (_, i) => `HARD_${i+1}`) };
function seeded(seed) { return () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32); }
function canonical(n) {
  if (n.kind === 'number') return String(n.value);
  if (n.kind === 'variable') return 'x';
  if (n.kind === 'group') return canonical(n.expression);
  const parts = [canonical(n.left), canonical(n.right)];
  if (['addition', 'multiplication'].includes(n.operation)) parts.sort();
  return `${n.operation}(${parts.join(',')})`;
}
function key(t) { return [canonical(t.left), canonical(t.right)].sort().join('='); }
// Independent arithmetic evaluator, not the implementation's validation function.
function reference(n, x, max) {
  let value;
  if (n.kind === 'number') value = n.value;
  else if (n.kind === 'variable') value = x;
  else if (n.kind === 'group') value = reference(n.expression, x, max);
  else {
    assert.equal(n.kind, 'binary');
    const a = reference(n.left, x, max), b = reference(n.right, x, max);
    if (a === null || b === null) return null;
    if (n.operation === 'addition') value = a + b;
    else if (n.operation === 'subtraction') value = a - b;
    else if (n.operation === 'multiplication') value = a * b;
    else { assert.equal(n.operation, 'division'); if (!b) return null; value = a / b; }
  }
  return Number.isInteger(value) && value >= 0 && value <= max ? value : null;
}
function check(t, difficulty, template) {
  assert.equal(t.difficulty, difficulty);
  assert.ok(levels[difficulty].includes(t.template));
  if (template !== 'mixed') assert.equal(t.template, template);
  const maxX = difficulty === 'TEST' ? 20 : 100;
  const max = ['TEST', 'EASY'].includes(difficulty) ? maxX : 1000;
  const solutions = [];
  for (let x = 0; x <= maxX; x++) {
    const l = reference(t.left, x, max), r = reference(t.right, x, max);
    if (l !== null && r !== null && l === r) solutions.push(x);
  }
  assert.deepEqual(solutions, [t.answer]);
  assert.deepEqual(equationSolutions(t), solutions);
  assert.equal(evaluateEquationExpression(t.left, t.answer, max), evaluateEquationExpression(t.right, t.answer, max));
}
for (const [difficulty, templates] of Object.entries(levels)) {
  test(`${difficulty}: every template generates distinct equations with exactly one solution`, () => {
    for (const template of templates) for (let seed = 0; seed < 16; seed++) {
      const tasks = generateEquationBlock({ difficulty, template, count: 12 }, seeded(seed));
      assert.equal(new Set(tasks.map(key)).size, tasks.length);
      tasks.forEach(t => check(t, difficulty, template));
    }
  });
  test(`${difficulty}: mixed blocks are reproducible, cover all templates, and do not share state`, () => {
    const settings = Object.freeze({ difficulty, count: 120 });
    for (let seed = 0; seed < 8; seed++) {
      const tasks = generateEquationBlock(settings, seeded(seed));
      assert.equal(new Set(tasks.map(key)).size, tasks.length);
      tasks.forEach(t => check(t, difficulty, 'mixed'));
      assert.deepEqual(new Set(tasks.map(t => t.template)), new Set(templates));
      const snapshot = structuredClone(tasks);
      assert.deepEqual(generateEquationBlock(settings, seeded(seed)), snapshot);
      tasks[0].left.kind = 'invalid';
      assert.deepEqual(generateEquationBlock(settings, seeded(seed)), snapshot);
    }
  });
}
test('elementary exact catalog capacities and commutative uniqueness', () => {
  assert.equal(equationCapacity('TEST'), 3 * 21 * 22 / 2);
  assert.equal(equationCapacity('EASY'), 23680);
  for (const difficulty of ['TEST', 'EASY']) {
    const count = equationCapacity(difficulty);
    const tasks = generateEquationBlock({ difficulty, count }, () => 0);
    assert.equal(tasks.length, count);
    assert.equal(new Set(tasks.map(key)).size, count);
    for (const t of tasks) check(t, difficulty, 'mixed');
    assert.throws(() => generateEquationBlock({ difficulty, count: count + 1 }), RangeError);
    for (const template of levels[difficulty]) {
      const cap = equationCapacity(difficulty, template);
      const block = generateEquationBlock({ difficulty, template, count: cap }, () => 1 - Number.EPSILON);
      assert.equal(new Set(block.map(key)).size, cap);
      assert.ok(block.every(t => t.template === template));
    }
  }
});
test('advanced mixed blocks cover templates in rounds and keep uniqueness at large counts', () => {
  for (const difficulty of ['NORMAL', 'HARD']) {
    assert.equal(equationCapacity(difficulty), null);
    const tasks = generateEquationBlock({ difficulty, count: 800 }, seeded(33));
    assert.equal(new Set(tasks.map(key)).size, 800);
    for (let i = 0; i < tasks.length; i += 8) assert.equal(new Set(tasks.slice(i, i + 8).map(t => t.template)).size, 8);
    tasks.forEach(t => check(t, difficulty, 'mixed'));
  }
});

function noTemplateTriples(tasks) {
  for (let i = 2; i < tasks.length; i++) {
    assert.ok(tasks[i].template !== tasks[i - 1].template || tasks[i].template !== tasks[i - 2].template,
      `Triple at ${i}: ${tasks[i].template}`);
  }
}

test('elementary mixed blocks avoid triples for seeds 0..999 and replay exactly', () => {
  for (const difficulty of ['TEST', 'EASY']) for (let seed = 0; seed < 1000; seed++) {
    for (const count of [30, 120]) {
      const settings = { difficulty, count };
      const tasks = generateEquationBlock(settings, seeded(seed));
      noTemplateTriples(tasks);
      assert.equal(new Set(tasks.map(key)).size, count);
      assert.deepEqual(generateEquationBlock(settings, seeded(seed)), tasks);
    }
  }
});

test('elementary mixed scheduling completes boundary and full catalogs even with constant RNG', () => {
  for (const difficulty of ['TEST', 'EASY']) {
    const capacity = equationCapacity(difficulty);
    for (const count of [1, 2, 3, capacity - 2, capacity - 1, capacity]) {
      for (const value of [0, 0.5, 1 - Number.EPSILON]) {
        const tasks = generateEquationBlock({ difficulty, count }, () => value);
        noTemplateTriples(tasks);
        assert.equal(tasks.length, count);
        assert.equal(new Set(tasks.map(key)).size, count);
      }
    }
  }
});

test('explicit elementary templates retain baseline seeded output', () => {
  const baseline = JSON.parse(readFileSync(new URL('./fixtures/elementary-explicit-replay.json', import.meta.url), 'utf8'));
  for (const { difficulty, template, sha256 } of baseline) {
    const tasks = generateEquationBlock({ difficulty, template, count: 12 }, seeded(42));
    assert.equal(createHash('sha256').update(JSON.stringify(tasks)).digest('hex'), sha256);
  }
});

test('optimized elementary catalogs retain every baseline mathematical identity', () => {
  const baseline = JSON.parse(readFileSync(new URL('./fixtures/elementary-catalogs.json', import.meta.url), 'utf8'));
  for (const { difficulty, template, capacity, sha256 } of baseline) {
    assert.equal(equationCapacity(difficulty, template), capacity);
    const tasks = generateEquationBlock({ difficulty, template, count: capacity }, seeded(23));
    const keys = tasks.map(key).sort();
    assert.equal(new Set(keys).size, capacity);
    assert.equal(createHash('sha256').update(keys.join('\n')).digest('hex'), sha256);
  }
});
test('invalid arithmetic, invalid structure, ambiguous equations and bounds are rejected', () => {
  const n = value => ({ kind: 'number', value });
  const x = { kind: 'variable' };
  const op = (operation, left, right) => ({ kind: 'binary', operation, left, right });
  assert.equal(evaluateEquationExpression(op('division', n(2), n(0)), 0), null);
  assert.equal(evaluateEquationExpression(op('division', n(5), n(2)), 0), null);
  assert.equal(evaluateEquationExpression(op('subtraction', n(1), n(2)), 0), null);
  assert.equal(evaluateEquationExpression(op('addition', n(1000), n(1)), 0), null);
  assert.equal(evaluateEquationExpression(op('addition', n(1), x), 4), 5);
  assert.deepEqual(equationSolutions({ difficulty: 'TEST', template: 'X_PLUS_A', left: op('addition', x, n(21)), right: n(21) }), []);
  assert.deepEqual(equationSolutions({ difficulty: 'TEST', template: 'X_PLUS_A', left: op('subtraction', x, n(1)), right: n(1) }), []);
  assert.deepEqual(equationSolutions({ difficulty: 'EASY', template: 'A_DIV_X', left: op('division', n(0), x), right: n(0) }), [1,2,3,4,5,6,7,8,9,10]);
  assert.deepEqual(equationSolutions({ difficulty: 'HARD', template: 'HARD_4', left: op('division', op('multiplication', n(2), {kind:'group',expression:op('addition',x,n(3))}), n(2)), right: n(5) }), []);
});
test('invalid settings and exhausted search fail explicitly without returning partial tasks', () => {
  for (const settings of [{difficulty:'INVALID',count:1},{difficulty:'TEST',template:'HARD_1',count:1},{difficulty:'TEST',count:0},{difficulty:'EASY',count:1.5},{difficulty:'HARD',count:MAX_ADVANCED_EQUATION_BLOCK_SIZE+1}]) {
    assert.throws(() => generateEquationBlock(settings, () => assert.fail('unexpected sampling')), RangeError);
  }
  assert.throws(() => generateEquationBlock({difficulty:'HARD',template:'HARD_8',count:1}, () => 0), /exhausted.*4096/);
  assert.throws(() => generateEquationBlock({difficulty:'NORMAL',template:'NORMAL_1',count:2}, () => 0), /exhausted.*4096/);
  assert.throws(() => generateEquationBlock({difficulty:'TEST',count:1}, () => 1), RangeError);
});
