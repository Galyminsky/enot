import test from 'node:test';
import assert from 'node:assert/strict';
import { fractionCapacity, generateFractionBlock } from '../../assets/js/generator/core/fractions.js';

const levels = {
  TEST: { 'identify-fraction': 17 },
  EASY: { numerator: 45, denominator: 45 },
  NORMAL: { compare: 1001, reduce: 11, addition: 160, subtraction: 298 },
  HARD: { addition: 890, subtraction: 882, 'to-mixed-number': 213 },
};
const mixedCaps = { TEST: 17, EASY: 45, NORMAL: 1470, HARD: 1985 };
function seeded(seed) { return () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32); }
function commonDivisor(a, b) {
  for (let d = Math.min(Math.abs(a), b); d > 0; d--) if (a % d === 0 && b % d === 0) return d;
  return b;
}
function value(f) { const d = commonDivisor(f.numerator, f.denominator); return `${f.numerator / d}/${f.denominator / d}`; }
function record(f) { return `${f.numerator}/${f.denominator}`; }
function key(t) {
  if (t.type === 'identify-fraction') return value({ numerator: t.shadedParts, denominator: t.totalParts });
  if (t.type === 'numerator' || t.type === 'denominator') return record(t.source);
  if (t.source) return `${t.type}:${value(t.source)}`;
  const a = value(t.left), b = value(t.right);
  return `${t.type}:${(t.type === 'subtraction' ? [a, b] : [a, b].sort()).join('|')}`;
}
function sources(max) {
  const list = [];
  for (let d = 2; d <= max; d++) for (let n = 1; n < d; n++) list.push({ numerator: n, denominator: d });
  return list;
}
function commonMultiple(a, b) { let n = a; while (n % b !== 0) n += a; return n; }
function expected(level, type) {
  const set = new Set(), pool = sources({ TEST: 7, EASY: 10, NORMAL: 12, HARD: 15 }[level]);
  if (type === 'identify-fraction') for (const f of pool) set.add(value(f));
  else if (type === 'numerator' || type === 'denominator') for (const f of pool) set.add(record(f));
  else if (type === 'reduce') for (const f of pool) { if (commonDivisor(f.numerator, f.denominator) > 1) set.add(key({ type, source: f })); }
  else if (type === 'to-mixed-number') {
    for (let d = 2; d <= 15; d++) for (let whole = 1; whole <= 3; whole++) for (let r = 1; r < d; r++) set.add(key({ type, source: { numerator: whole * d + r, denominator: d } }));
  } else for (const left of pool) for (const right of pool) {
    if (type === 'compare') { if (record(left) !== record(right)) set.add(key({ type, left, right })); continue; }
    const a = left.denominator, b = right.denominator;
    if (commonMultiple(a, b) > (level === 'NORMAL' ? 24 : 60) || (level === 'HARD' && a === b)) continue;
    const numerator = left.numerator * b + (type === 'addition' ? 1 : -1) * right.numerator * a;
    const denominator = a * b;
    if (numerator <= 0 || numerator % denominator === 0 || (level === 'NORMAL' && numerator >= denominator)) continue;
    set.add(key({ type, left, right }));
  }
  return set;
}
function proper(f, max) {
  assert.ok(Number.isInteger(f.denominator) && f.denominator >= 2 && f.denominator <= max);
  assert.ok(Number.isInteger(f.numerator) && f.numerator > 0 && f.numerator < f.denominator);
}
function check(t, level) {
  assert.equal(t.difficulty, level);
  assert.ok(Object.hasOwn(levels[level], t.type));
  const { source, left, right, answer, type } = t;
  if (type === 'identify-fraction') {
    proper({ numerator: t.shadedParts, denominator: t.totalParts }, 7);
    assert.deepEqual(answer, { numerator: t.shadedParts, denominator: t.totalParts });
  } else if (type === 'numerator' || type === 'denominator') {
    proper(source, 10); assert.equal(answer, source[type]);
  } else if (type === 'to-mixed-number') {
    assert.ok(source.denominator >= 2 && source.denominator <= 15);
    assert.ok(answer.wholePart >= 1 && answer.wholePart <= 3);
    const f = answer.fractionalPart;
    proper(f, 15); assert.equal(commonDivisor(f.numerator, f.denominator), 1);
    assert.equal((answer.wholePart * f.denominator + f.numerator) * source.denominator, source.numerator * f.denominator);
  } else if (type === 'reduce') {
    proper(source, 12); proper(answer, 12); assert.notEqual(record(source), record(answer));
    assert.equal(commonDivisor(answer.numerator, answer.denominator), 1);
    assert.equal(source.numerator * answer.denominator, answer.numerator * source.denominator);
  } else {
    const max = level === 'NORMAL' ? 12 : 15;
    proper(left, max); proper(right, max);
    const a = left.numerator * right.denominator, b = right.numerator * left.denominator;
    if (type === 'compare') {
      assert.notEqual(record(left), record(right)); assert.equal(answer, a < b ? '<' : a > b ? '>' : '=');
    } else {
      assert.ok(commonMultiple(left.denominator, right.denominator) <= (level === 'NORMAL' ? 24 : 60));
      if (level === 'HARD') assert.notEqual(left.denominator, right.denominator);
      assert.ok(answer.numerator > 0 && answer.denominator > 1);
      if (level === 'NORMAL') assert.ok(answer.numerator < answer.denominator);
      assert.equal(commonDivisor(answer.numerator, answer.denominator), 1);
      assert.equal((type === 'addition' ? a + b : a - b) * answer.denominator, answer.numerator * left.denominator * right.denominator);
    }
  }
}
for (const [difficulty, types] of Object.entries(levels)) {
  for (const [type, capacity] of Object.entries(types)) {
    test(`${difficulty} ${type}: full catalog agrees with independent enumeration`, () => {
      assert.equal(fractionCapacity(difficulty, type), capacity);
      const reference = expected(difficulty, type);
      assert.equal(reference.size, capacity);
      for (const random of [seeded(27), () => 0, () => 1 - Number.EPSILON]) {
        const tasks = generateFractionBlock({ difficulty, type, count: capacity }, random);
        tasks.forEach(t => check(t, difficulty));
        assert.equal(tasks.length, capacity);
        assert.deepEqual(new Set(tasks.map(key)), reference);
      }
    });
  }
  test(`${difficulty}: mixed full capacity and source uniqueness`, () => {
    const count = mixedCaps[difficulty];
    assert.equal(fractionCapacity(difficulty), count);
    const tasks = generateFractionBlock({ difficulty, count }, seeded(52));
    tasks.forEach(t => check(t, difficulty));
    assert.equal(tasks.length, count);
    assert.equal(new Set(tasks.map(key)).size, count);
    assert.deepEqual(new Set(tasks.map(t => t.type)), new Set(Object.keys(types)));
  });
}
test('source session-sized mixed blocks retain exercise quotas and comparison sign diversity', () => {
  for (let seed = 0; seed < 64; seed++) {
    for (const [difficulty, quotas] of [['TEST', [8]], ['EASY', [8, 7]], ['NORMAL', [3, 3, 3, 3]], ['HARD', [3, 3, 4]]]) {
      const tasks = generateFractionBlock({ difficulty, count: quotas.reduce((a, b) => a + b) }, seeded(seed));
      tasks.forEach(t => check(t, difficulty));
      assert.equal(new Set(tasks.map(key)).size, tasks.length);
      assert.deepEqual(Object.keys(levels[difficulty]).map(type => tasks.filter(t => t.type === type).length), quotas);
      if (difficulty === 'NORMAL') assert.deepEqual(new Set(tasks.filter(t => t.type === 'compare').map(t => t.answer)), new Set(['<', '=', '>']));
    }
  }
});
test('source representations stay varied, including unreduced fractions and improper HARD sums', () => {
  const compare = generateFractionBlock({ difficulty: 'NORMAL', type: 'compare', count: levels.NORMAL.compare }, seeded(5));
  assert.ok(compare.some(t => t.answer === '=' && record(t.left) !== record(t.right)));
  const hard = generateFractionBlock({ difficulty: 'HARD', type: 'addition', count: levels.HARD.addition }, seeded(5));
  assert.ok(hard.some(t => t.answer.numerator > t.answer.denominator));
  const picture = generateFractionBlock({ difficulty: 'TEST', count: 17 }, () => 1 - Number.EPSILON);
  assert.ok(picture.some(t => commonDivisor(t.shadedParts, t.totalParts) > 1));
});
test('arbitrary counts, deterministic replay and isolation from caller mutation', () => {
  for (const difficulty of Object.keys(levels)) {
    for (const count of [1, 2, 3, 7, 17]) {
      const settings = Object.freeze({ difficulty, count });
      for (const random of [() => 0, () => 0.5, () => 1 - Number.EPSILON]) {
        const tasks = generateFractionBlock(settings, random);
        tasks.forEach(t => check(t, difficulty));
        assert.equal(tasks.length, count);
        assert.equal(new Set(tasks.map(key)).size, count);
      }
      const first = generateFractionBlock(settings, seeded(42));
      const snapshot = structuredClone(first);
      assert.deepEqual(generateFractionBlock(settings, seeded(42)), snapshot);
      for (const t of first) { if (t.source) t.source.numerator = -1; if (t.left) t.left.numerator = -1; if (typeof t.answer === 'object') t.answer.numerator = -1; }
      assert.deepEqual(generateFractionBlock(settings, seeded(42)), snapshot);
    }
  }
});
test('invalid difficulty, type, counts and random inputs fail explicitly', () => {
  for (const settings of [{ difficulty: 'toString', count: 1 }, { difficulty: 'TEST', type: 'reduce', count: 1 }, { difficulty: 'EASY', count: 46 }, { difficulty: 'NORMAL', type: 'reduce', count: 12 }, { difficulty: 'TEST', count: 0 }, { difficulty: 'TEST', count: 1.5 }, { difficulty: 'TEST', count: '2' }]) {
    assert.throws(() => generateFractionBlock(settings, () => assert.fail('unexpected sampling')), RangeError);
  }
  assert.throws(() => fractionCapacity('HARD', 'compare'), RangeError);
  assert.throws(() => generateFractionBlock({ difficulty: 'TEST', count: 1 }, () => 1), RangeError);
});
