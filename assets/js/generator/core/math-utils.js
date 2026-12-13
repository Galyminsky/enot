/** Shared integer arithmetic and bounded sampling; no UI or task-specific rules. */
function requireInteger(value) {
  if (!Number.isSafeInteger(value)) throw new RangeError('Expected a safe integer');
}

export function gcd(a, b) {
  requireInteger(a);
  requireInteger(b);
  a = Math.abs(a);
  b = Math.abs(b);
  while (b !== 0) [a, b] = [b, a % b];
  return a;
}

export function lcm(a, b) {
  const divisor = gcd(a, b);
  if (a === 0 || b === 0) return 0;
  const result = Math.abs((a / divisor) * b);
  requireInteger(result);
  return result;
}

export function reduceFraction(numerator, denominator) {
  requireInteger(numerator);
  requireInteger(denominator);
  if (denominator === 0) throw new RangeError('Denominator must not be zero');
  if (numerator === 0) return { numerator: 0, denominator: 1 };
  const divisor = gcd(numerator, denominator);
  const sign = denominator < 0 ? -1 : 1;
  return {
    numerator: (numerator / divisor) * sign,
    denominator: Math.abs(denominator / divisor),
  };
}

export function exactDivide(dividend, divisor) {
  requireInteger(dividend);
  requireInteger(divisor);
  if (divisor === 0 || dividend % divisor !== 0) {
    throw new RangeError('Division must be exact with a nonzero divisor');
  }
  return dividend === 0 ? 0 : dividend / divisor;
}

/** Inclusive integer range. The supplied random function must return a value in [0, 1). */
export function randomInt(min, max, random = Math.random) {
  requireInteger(min);
  requireInteger(max);
  const size = max - min + 1;
  if (min > max || !Number.isSafeInteger(size)) throw new RangeError('Invalid range');
  const value = random();
  if (!Number.isFinite(value) || value < 0 || value >= 1) {
    throw new RangeError('Random value must be in [0, 1)');
  }
  return min + Math.min(size - 1, Math.floor(value * size));
}

/** Partial Fisher–Yates sampling. Uniqueness is by index; callers supply a deduplicated pool. */
export function sampleWithoutReplacement(pool, count, random = Math.random) {
  if (!Array.isArray(pool)) throw new TypeError('Expected an array');
  requireInteger(count);
  if (count < 0 || count > pool.length) throw new RangeError('Invalid sample size');
  const copy = pool.slice();
  for (let i = 0; i < count; i++) {
    const j = randomInt(i, copy.length - 1, random);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, count);
}
