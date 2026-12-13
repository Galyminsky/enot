import test from 'node:test';
import assert from 'node:assert/strict';
import {
  gcd, lcm, reduceFraction, exactDivide, randomInt, sampleWithoutReplacement,
} from '../../assets/js/generator/core/math-utils.js';

test('gcd: positive, signed and zero operands', () => {
  assert.equal(gcd(54, 24), 6);
  assert.equal(gcd(-54, 24), 6);
  assert.equal(gcd(0, -7), 7);
  assert.equal(gcd(0, 0), 0);
});

test('gcd: exhaustive independent divisor check for teaching ranges', () => {
  for (let a = 1; a <= 60; a++) {
    for (let b = 1; b <= 60; b++) {
      let expected = 1;
      for (let d = 1; d <= Math.min(a, b); d++) {
        if (a % d === 0 && b % d === 0) expected = d;
      }
      assert.equal(gcd(a, b), expected);
    }
  }
});

test('lcm: sign, zero and overflow', () => {
  assert.equal(lcm(12, 18), 36);
  assert.equal(lcm(-4, 6), 12);
  assert.equal(lcm(0, 0), 0);
  assert.equal(lcm(7, 0), 0);
  assert.throws(() => lcm(Number.MAX_SAFE_INTEGER, 2), RangeError);
});

test('lcm: independent search of common multiples', () => {
  for (let a = 1; a <= 15; a++) {
    for (let b = 1; b <= 15; b++) {
      let expected = a;
      while (expected % b !== 0) expected += a;
      assert.equal(lcm(a, b), expected);
    }
  }
});

test('fractions: reduction, signs and canonical zero', () => {
  assert.deepEqual(reduceFraction(6, 12), { numerator: 1, denominator: 2 });
  assert.deepEqual(reduceFraction(7, -21), { numerator: -1, denominator: 3 });
  assert.deepEqual(reduceFraction(-8, -12), { numerator: 2, denominator: 3 });
  assert.deepEqual(reduceFraction(0, -9), { numerator: 0, denominator: 1 });
  assert.throws(() => reduceFraction(1, 0), RangeError);
});

test('fractions: preserve value and produce coprime components', () => {
  for (let n = -30; n <= 30; n++) {
    for (let d = -15; d <= 15; d++) {
      if (d === 0) continue;
      const reduced = reduceFraction(n, d);
      assert.ok(reduced.numerator * d === n * reduced.denominator);
      assert.ok(reduced.denominator > 0);
      assert.equal(gcd(reduced.numerator, reduced.denominator), 1);
    }
  }
});

test('exact division rejects zero divisor and remainders', () => {
  assert.equal(exactDivide(36, 6), 6);
  assert.equal(exactDivide(-12, 3), -4);
  assert.equal(exactDivide(0, -3), 0);
  assert.throws(() => exactDivide(5, 2), RangeError);
  assert.throws(() => exactDivide(0, 0), RangeError);
});

test('integer helpers reject invalid numeric inputs', () => {
  for (const bad of [NaN, Infinity, 1.5, '2', Number.MAX_SAFE_INTEGER + 1]) {
    for (const fn of [gcd, lcm, reduceFraction, exactDivide]) {
      assert.throws(() => fn(bad, 2), RangeError);
      assert.throws(() => fn(2, bad), RangeError);
    }
  }
});

test('randomInt: inclusive endpoints and reproducible injected randomness', () => {
  assert.equal(randomInt(-3, 3, () => 0), -3);
  assert.equal(randomInt(-3, 3, () => 1 - Number.EPSILON), 3);
  assert.equal(randomInt(4, 4, () => 0.5), 4);
  assert.equal(randomInt(1, 10, () => 0.5), 6);
});

test('randomInt: invalid bounds and random sources', () => {
  assert.throws(() => randomInt(3, 2), RangeError);
  assert.throws(() => randomInt(0, Number.MAX_SAFE_INTEGER), RangeError);
  assert.throws(() => randomInt(0.5, 4), RangeError);
  for (const value of [-0.1, 1, NaN, Infinity, '0.5']) {
    assert.throws(() => randomInt(1, 2, () => value), RangeError);
  }
});

test('sampling: empty, partial and full selection without mutation', () => {
  const pool = Object.freeze([1, 2, 3, 4]);
  assert.deepEqual(sampleWithoutReplacement([], 0), []);
  assert.deepEqual(sampleWithoutReplacement(pool, 0), []);
  assert.deepEqual(sampleWithoutReplacement(pool, 2, () => 0), [1, 2]);
  const full = sampleWithoutReplacement(pool, 4, () => 0.99);
  assert.equal(new Set(full).size, 4);
  assert.deepEqual(full.slice().sort(), [...pool]);
  assert.deepEqual(pool, [1, 2, 3, 4]);
});

test('sampling: rejects impossible counts and terminates with constant random source', () => {
  for (const count of [-1, 1.5, 5]) {
    assert.throws(() => sampleWithoutReplacement([1, 2, 3, 4], count), RangeError);
  }
  assert.throws(() => sampleWithoutReplacement(null, 0), TypeError);
  const pool = Array.from({ length: 496 }, (_, i) => i);
  for (const random of [() => 0, () => 0.5, () => 0.999999]) {
    let calls = 0;
    const result = sampleWithoutReplacement(pool, pool.length, () => {
      calls++;
      return random();
    });
    assert.equal(new Set(result).size, pool.length);
    assert.equal(calls, pool.length);
  }
});
