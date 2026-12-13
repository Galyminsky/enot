import { exactDivide, randomInt } from './math-utils.js';

const LEVELS = Object.freeze({
  TEST: { maxSum: 10, maxFactor: 3, zero: 30, one: 30, unit: 40 },
  EASY: { maxSum: 10, maxFactor: 5, zero: 15, one: 20, unit: 25 },
  NORMAL: { maxSum: 20, maxFactor: 10, zero: 10, one: 15, unit: 15 },
  HARD: { maxSum: 30, maxFactor: 12, zero: 5, one: 10, unit: 10 },
});
const OPERATIONS = ['addition', 'subtraction', 'multiplication', 'division'];
const FORMATS = ['result', 'missing-operand', 'mixed'];

function rulesFor(operation, difficulty) {
  if (!OPERATIONS.includes(operation) || !Object.hasOwn(LEVELS, difficulty)) {
    throw new RangeError('Unknown arithmetic operation or difficulty');
  }
  return LEVELS[difficulty];
}

// Each canonical fact is represented exactly once. Subtraction uses (subtrahend, difference),
// division uses (divisor, quotient), retaining the source app's category definitions.
function buildPools(operation, difficulty) {
  const rules = rulesFor(operation, difficulty);
  const additive = operation === 'addition' || operation === 'subtraction';
  const commutative = operation === 'addition' || operation === 'multiplication';
  const weights = additive
    ? [rules.zero, rules.one, 100 - rules.zero - rules.one]
    : [rules.unit, 100 - rules.unit];
  const pools = weights.map(weight => ({ weight, pairs: [] }));
  const min = additive ? 0 : 1;
  const max = additive ? rules.maxSum : rules.maxFactor;
  for (let a = min; a <= max; a++) {
    const end = additive ? max - a : max;
    for (let b = commutative ? a : min; b <= end; b++) {
      const category = additive
        ? (a === 0 || b === 0 ? 0 : a === 1 || b === 1 ? 1 : 2)
        : (a === 1 || b === 1 ? 0 : 1);
      pools[category].pairs.push([a, b]);
    }
  }
  return pools;
}

/** Maximum distinct mathematical facts, independent of the displayed unknown position. */
export function arithmeticCapacity(operation, difficulty) {
  return buildPools(operation, difficulty).reduce((sum, pool) => sum + pool.pairs.length, 0);
}

function drawPair(pools, random) {
  const available = pools.filter(pool => pool.pairs.length > 0);
  let ticket = randomInt(1, available.reduce((sum, pool) => sum + pool.weight, 0), random);
  const pool = available.find(candidate => (ticket -= candidate.weight) <= 0);
  const index = randomInt(0, pool.pairs.length - 1, random);
  const pair = pool.pairs[index];
  pool.pairs[index] = pool.pairs[pool.pairs.length - 1];
  pool.pairs.pop();
  return pair;
}

function createTask(operation, difficulty, pair, unknownPosition, random) {
  let [a, b] = pair;
  if ((operation === 'addition' || operation === 'multiplication') && a !== b && randomInt(0, 1, random)) {
    [a, b] = [b, a];
  }
  let firstOperand = a;
  let secondOperand = b;
  let result;
  switch (operation) {
    case 'addition': result = a + b; break;
    case 'subtraction': firstOperand = a + b; secondOperand = a; result = b; break;
    case 'multiplication': result = a * b; break;
    case 'division': firstOperand = a * b; secondOperand = a; result = exactDivide(firstOperand, secondOperand); break;
  }
  return {
    operation, difficulty, firstOperand, secondOperand, result, unknownPosition,
    answer: unknownPosition === 'result' ? result : secondOperand,
  };
}

/** Generate one complete block. Mixed blocks differ by at most one exercise per format. */
export function generateArithmeticBlock({ operation, difficulty, format, count }, random = Math.random) {
  const pools = buildPools(operation, difficulty);
  if (!FORMATS.includes(format)) throw new RangeError('Unknown arithmetic format');
  const capacity = pools.reduce((sum, pool) => sum + pool.pairs.length, 0);
  if (!Number.isSafeInteger(count) || count < 1 || count > capacity) {
    throw new RangeError(`Arithmetic count must be between 1 and ${capacity}`);
  }
  let resultsLeft = format === 'result' ? count : format === 'missing-operand' ? 0 : Math.floor(count / 2);
  if (format === 'mixed' && count % 2) resultsLeft += randomInt(0, 1, random);
  const tasks = [];
  for (let remaining = count; remaining > 0; remaining--) {
    const useResult = resultsLeft === remaining || (resultsLeft > 0 && randomInt(1, remaining, random) <= resultsLeft);
    if (useResult) resultsLeft--;
    tasks.push(createTask(operation, difficulty, drawPair(pools, random), useResult ? 'result' : 'second-operand', random));
  }
  return tasks;
}
