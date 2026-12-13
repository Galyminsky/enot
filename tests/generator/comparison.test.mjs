import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { comparisonCapacity, generateComparisonBlock, MAX_COMPARISON_BLOCK_SIZE } from '../../assets/js/generator/core/comparison.js';

const levels = ['TEST', 'EASY', 'NORMAL', 'HARD'];
function seeded(seed) { return () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32); }
function sideKey(s) {
  if (s.kind === 'number') return `N:${s.value}`;
  const operands = [s.firstOperand, s.secondOperand];
  if (['addition', 'multiplication'].includes(s.operation)) operands.sort((a, b) => a - b);
  return `${s.operation}:${operands.join(':')}`;
}
function key(t) { return [sideKey(t.left), sideKey(t.right)].sort().join('|'); }
function inRange(v, lo, hi) { assert.ok(Number.isInteger(v) && v >= lo && v <= hi, `${v} not in ${lo}..${hi}`); }
function isArithmetic(s) { return ['addition', 'subtraction'].includes(s.operation); }
function independentlyComplex(s, level) {
  if (!isArithmetic(s)) return s.secondOperand >= 6 && (s.operation === 'division' ? s.value : s.firstOperand) >= 6;
  const a = String(s.firstOperand).padStart(4, '0'), b = String(s.secondOperand).padStart(4, '0');
  const indices = level === 'NORMAL' ? [3] : [0, 1, 2, 3];
  return indices.some(i => s.operation === 'addition' ? Number(a[i]) + Number(b[i]) >= 10 : Number(a[i]) < Number(b[i]));
}
function evaluate(s, level) {
  if (s.kind === 'number') return s.value;
  const { firstOperand: a, secondOperand: b, operation } = s;
  inRange(a, 1, 1000); inRange(b, 1, 1000);
  const max = level === 'NORMAL' ? 9 : 10;
  let value;
  if (operation === 'addition') { value = a + b; inRange(value, level === 'NORMAL' ? 20 : 2, level === 'NORMAL' ? 100 : 1000); }
  else if (operation === 'subtraction') { value = a - b; inRange(a, 1, level === 'NORMAL' ? 100 : 1000); inRange(value, 2, 999); }
  else if (operation === 'multiplication') { inRange(a, 2, max); inRange(b, 2, max); value = a * b; }
  else { assert.equal(operation, 'division'); inRange(b, 2, max); assert.equal(a % b, 0); value = a / b; inRange(value, 2, max); }
  assert.equal(value, s.value);
  assert.equal(s.complex, independentlyComplex(s, level));
  return value;
}
function checkBlock(tasks, level, count) {
  assert.equal(tasks.length, count);
  assert.equal(new Set(tasks.map(key)).size, count);
  const signs = { '<': 0, '=': 0, '>': 0 }, groups = {}, distances = [0, 0, 0, 0];
  let complex = 0, last, run = 0;
  for (const t of tasks) {
    assert.equal(t.difficulty, level);
    const { left, right } = t;
    const a = evaluate(left, level), b = evaluate(right, level);
    const sign = a < b ? '<' : a > b ? '>' : '=';
    assert.equal(t.answer, sign); signs[sign]++;
    run = last === sign ? run + 1 : 1; last = sign; assert.ok(run <= 3);
    const delta = Math.abs(a - b);
    let caps, group;
    if (level === 'TEST' || level === 'EASY') {
      assert.equal(left.kind, 'number'); assert.equal(right.kind, 'number');
      inRange(a, 0, level === 'TEST' ? 10 : 100); inRange(b, 0, level === 'TEST' ? 10 : 100);
      caps = level === 'TEST' ? [10] : [5, 30, 99]; group = 'numbers';
      if (a >= 10 && a <= 99 && b >= 10 && b <= 99) complex++;
    } else if (level === 'NORMAL') {
      assert.notEqual(left.kind, right.kind);
      const e = left.kind === 'expression' ? left : right, n = left.kind === 'number' ? left : right;
      group = e.operation;
      inRange(n.value, 2, group === 'division' ? 18 : 100);
      caps = group === 'division' ? [2, 5, 9] : group === 'multiplication' ? [4, 12, 25] : [5, 15, 35];
      complex += Number(e.complex);
    } else {
      assert.equal(left.kind, 'expression'); assert.equal(right.kind, 'expression'); assert.notEqual(sideKey(left), sideKey(right));
      const ar = isArithmetic(left), br = isArithmetic(right);
      group = ar && br ? 'arithmetic' : !ar && !br ? 'tabular' : 'mixed';
      if (group === 'arithmetic') {
        caps = [10, 50, 200];
        for (const e of [left, right]) {
          if (e.operation === 'addition') { assert.ok([e.firstOperand, e.secondOperand].some(v => v >= 100 && v <= 999)); inRange(e.value, 100, 1000); }
          else { inRange(e.firstOperand, 100, 1000); inRange(e.value, 100, 999); }
        }
      } else if (group === 'tabular') caps = [5, 20, 80];
      else {
        const e = ar ? left : right, tab = ar ? right : left;
        inRange(e.value, 2, tab.operation === 'multiplication' ? 100 : 20);
        caps = tab.operation === 'multiplication' ? [5, 15, 40] : [2, 6, 18];
      }
      complex += Number(left.complex) + Number(right.complex);
    }
    const distance = delta === 0 ? 0 : caps.findIndex(max => delta <= max) + 1;
    assert.ok(delta === 0 || distance > 0);
    distances[distance]++; groups[group] = (groups[group] ?? 0) + 1;
  }
  assert.ok(Math.abs(signs['<'] - signs['>']) <= 1);
  return { signs, groups, distances, complex };
}

for (const [difficulty, cap] of [['TEST', 66], ['EASY', 5150]]) {
  test(`${difficulty}: complete catalog equals independently enumerated number pairs`, () => {
    const expected = new Set();
    const max = difficulty === 'TEST' ? 10 : 100;
    for (let a = 0; a <= max; a++) for (let b = a; b <= max; b++) if (difficulty === 'TEST' || b - a <= 99) expected.add([`N:${a}`, `N:${b}`].sort().join('|'));
    assert.equal(comparisonCapacity(difficulty), cap);
    const tasks = generateComparisonBlock({ difficulty, count: cap }, seeded(1));
    checkBlock(tasks, difficulty, cap);
    assert.deepEqual(new Set(tasks.map(key)), expected);
  });
}
for (const [difficulty, count, equal] of [['TEST', 24, 3], ['EASY', 45, 5], ['NORMAL', 36, 12], ['HARD', 30, 10]]) {
  test(`${difficulty}: 64 seeds preserve source sign quotas, ranges and distinct tasks`, () => {
    for (let seed = 0; seed < 64; seed++) {
      const tasks = generateComparisonBlock({ difficulty, count }, seeded(seed));
      const { signs, groups, distances, complex } = checkBlock(tasks, difficulty, count);
      assert.equal(signs['='], equal);
      if (difficulty === 'NORMAL') assert.deepEqual(Object.values(groups).sort(), [9, 9, 9, 9]);
      if (difficulty === 'HARD') assert.deepEqual(Object.values(groups).sort(), [10, 10, 10]);
      if (difficulty !== 'TEST') {
        const unequal = count - equal;
        for (const [i, ratio] of [[1, 0.3], [2, 0.35], [3, 0.35]]) assert.ok(Math.abs(distances[i] - unequal * ratio) <= 3);
        const target = difficulty === 'EASY' ? 0.8 * count : difficulty === 'NORMAL' ? 22 : 42;
        assert.ok(Math.abs(complex - target) <= 4, `${difficulty}: complexity ${complex}`);
      }
    }
  });
}
test('arbitrary counts, constant random sources, independent calls and stable replay', () => {
  for (const difficulty of levels) {
    for (const count of [1, 2, 3, 7, 17, Math.min(100, comparisonCapacity(difficulty))]) {
      const settings = Object.freeze({ difficulty, count });
      for (const value of [0, 0.5, 1 - Number.EPSILON]) checkBlock(generateComparisonBlock(settings, () => value), difficulty, count);
      assert.deepEqual(generateComparisonBlock(settings, seeded(42)), generateComparisonBlock(settings, seeded(42)));
    }
  }
});
test('large expression blocks terminate and stay unique without materializing the pair catalog', () => {
  for (const difficulty of ['NORMAL', 'HARD']) {
    const tasks = generateComparisonBlock({ difficulty, count: 1000 }, seeded(52));
    checkBlock(tasks, difficulty, 1000);
  }
});

test('indexed comparison catalogs preserve exact capacity and baseline replay distributions', () => {
  assert.equal(comparisonCapacity('NORMAL'), 426592);
  assert.equal(comparisonCapacity('HARD'), 89232018);
  const baseline = JSON.parse(readFileSync(new URL('./fixtures/comparison-replay.json', import.meta.url), 'utf8'));
  for (const { difficulty, count, seeds, sha256 } of baseline) {
    const hash = createHash('sha256');
    for (let seed = 0; seed < seeds; seed++) hash.update(JSON.stringify(generateComparisonBlock({ difficulty, count }, seeded(seed))));
    assert.equal(hash.digest('hex'), sha256);
  }
});

test('comparison resource-limit blocks preserve uniqueness and sign rules at RNG boundaries', () => {
  for (const difficulty of ['NORMAL', 'HARD']) for (const value of [0, 0.5, 1 - Number.EPSILON]) {
    checkBlock(generateComparisonBlock({ difficulty, count: MAX_COMPARISON_BLOCK_SIZE }, () => value), difficulty, MAX_COMPARISON_BLOCK_SIZE);
  }
});
test('invalid levels and counts are rejected without sampling', () => {
  for (const settings of [{ difficulty: 'toString', count: 1 }, { difficulty: 'TEST', count: 67 }, { difficulty: 'HARD', count: MAX_COMPARISON_BLOCK_SIZE + 1 }, { difficulty: 'TEST', count: 0 }, { difficulty: 'TEST', count: 1.5 }, { difficulty: 'TEST', count: '2' }]) {
    assert.throws(() => generateComparisonBlock(settings, () => assert.fail('unexpected sampling')), RangeError);
  }
  assert.throws(() => comparisonCapacity('UNKNOWN'), RangeError);
  assert.throws(() => generateComparisonBlock({ difficulty: 'TEST', count: 1 }, () => 1), RangeError);
});
