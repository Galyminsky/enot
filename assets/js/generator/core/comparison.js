import { randomInt } from './math-utils.js';

const LEVELS = ['TEST', 'EASY', 'NORMAL', 'HARD'];
const OPS = ['addition', 'subtraction', 'multiplication', 'division'];
const CAPS = { addition: [5, 15, 35], subtraction: [5, 15, 35], multiplication: [4, 12, 25], division: [2, 5, 9] };
const DISTANCE_WEIGHTS = [0, 0.3, 0.35, 0.35];
const catalogs = new Map();
// Resource guard for one in-memory block, separate from mathematical catalog capacity.
export const MAX_COMPARISON_BLOCK_SIZE = 10000;

function isComplex(operation, a, b, value, level) {
  let complex;
  if (operation === 'multiplication' || operation === 'division') {
    complex = b >= 6 && (operation === 'division' ? value : a) >= 6;
  } else {
    complex = false;
    for (let x = a, y = b; x || y; x = Math.floor(x / 10), y = Math.floor(y / 10)) {
      if (operation === 'addition' ? x % 10 + y % 10 >= 10 : x % 10 < y % 10) complex = true;
      if (level === 'NORMAL') break;
    }
  }
  return complex;
}

function expression(operation, a, b, value, level, complex = isComplex(operation, a, b, value, level)) {
  return Object.freeze({ kind: 'expression', operation, firstOperand: a, secondOperand: b, value, complex });
}

function numbers(min, max) {
  return Array.from({ length: max - min + 1 }, (_, i) => Object.freeze({ kind: 'number', value: min + i }));
}

function normalExpressions() {
  const out = [];
  const add = (op, a, b, v) => out.push(expression(op, a, b, v, 'NORMAL'));
  for (let a = 1; a <= 99; a++) for (let b = a; a + b <= 100; b++) if (a + b >= 20) add('addition', a, b, a + b);
  for (let a = 3; a <= 100; a++) for (let b = 1; b <= a - 2; b++) add('subtraction', a, b, a - b);
  for (let a = 2; a <= 9; a++) for (let b = a; b <= 9; b++) add('multiplication', a, b, a * b);
  for (let b = 2; b <= 9; b++) for (let q = 2; q <= 9; q++) add('division', b * q, b, q);
  return out;
}

// Preserve the Android HARD catalog's six candidates per result, operation and complexity.
function hardExpressions(mixed) {
  const out = [];
  let counts;
  function add(op, a, b, v) {
    const complex = isComplex(op, a, b, v, 'HARD');
    const index = Number(complex);
    if (counts[index] < 6) {
      out.push(expression(op, a, b, v, 'HARD', complex));
      counts[index]++;
    }
    return counts[0] === 6 && counts[1] === 6;
  }
  for (let v = mixed ? 2 : 101; v <= (mixed ? 100 : 1000); v++) {
    counts = [0, 0];
    for (let a = mixed ? 1 : 100; a <= (mixed ? Math.floor(v / 2) : Math.min(999, v - 1)); a++) {
      const b = v - a;
      if (!mixed && b >= 100 && a > b) continue;
      if (add('addition', a, b, v)) break;
    }
  }
  for (let v = mixed ? 2 : 100; v <= (mixed ? 100 : 999); v++) {
    counts = [0, 0];
    for (let a = v + 1; a <= 1000; a++) if (add('subtraction', a, a - v, v)) break;
  }
  return out;
}

function tabularExpressions() {
  const out = [];
  for (let a = 2; a <= 10; a++) for (let b = a; b <= 10; b++) out.push(expression('multiplication', a, b, a * b, 'HARD'));
  for (let b = 2; b <= 10; b++) for (let q = 2; q <= 10; q++) out.push(expression('division', b * q, b, q, 'HARD'));
  return out;
}

// Each row represents an interval of right-side candidates, not a materialized list of pairs.
// Disjoint source pools or increasing indices in a shared pool guarantee canonical uniqueness.
function buildCatalog(level) {
  if (!LEVELS.includes(level)) throw new RangeError('Unknown comparison difficulty');
  const buckets = new Map();
  const indexes = new Map();
  function rows(group, a, b, caps, complexity, same = false, diagonal = false) {
    if (!a.length || !b.length) return;
    if (!indexes.has(b)) {
      const right = b.slice().sort((x, y) => x.value - y.value);
      // Every value is an integer <= 1000. Prefix indexes replace repeated
      // binary searches without constructing any pairs; equal values stay stable.
      const starts = new Uint32Array(right.at(-1).value + 2);
      let index = 0;
      for (let value = 0; value < starts.length; value++) {
        while (index < right.length && right[index].value < value) index++;
        starts[value] = index;
      }
      indexes.set(b, { right, starts });
    }
    const { right, starts } = indexes.get(b);
    const bound = value => value < 0 ? 0 : value >= starts.length ? right.length : starts[value];
    const left = same ? right : a;
    function append(x, from, to, distance) {
      if (to <= from) return;
      const key = `${group}:${distance}:${complexity}`;
      if (!buckets.has(key)) buckets.set(key, { group, distance, complexity, total: 0, rows: [] });
      const bucket = buckets.get(key);
      bucket.total += to - from;
      bucket.rows.push({ left: x, right, from, end: bucket.total });
    }
    for (const [i, x] of left.entries()) {
      const minimum = same ? i + (diagonal ? 0 : 1) : 0;
      const range = (lo, hi, distance) => append(x, Math.max(minimum, bound(lo)), bound(hi + 1), distance);
      range(x.value, x.value, 0);
      let low = 1;
      for (const [j, high] of caps.entries()) {
        range(x.value + low, x.value + high, j + 1);
        if (!same) range(x.value - high, x.value - low, j + 1);
        low = high + 1;
      }
    }
  }
  function split(pool) { return [pool.filter(e => !e.complex), pool.filter(e => e.complex)]; }
  function within(group, pool, caps) {
    const [ordinary, complex] = split(pool);
    rows(group, ordinary, ordinary, caps, 0, true);
    rows(group, ordinary, complex, caps, 1);
    rows(group, complex, complex, caps, 2, true);
  }
  if (level === 'TEST') {
    const pool = numbers(0, 10);
    rows('numbers', pool, pool, [10], 0, true, true);
  } else if (level === 'EASY') {
    const pool = numbers(0, 100);
    const two = pool.filter(n => n.value >= 10 && n.value <= 99);
    const other = pool.filter(n => n.value < 10 || n.value > 99);
    rows('numbers', two, two, [5, 30, 99], 1, true, true);
    rows('numbers', other, other, [5, 30, 99], 0, true, true);
    rows('numbers', other, two, [5, 30, 99], 0);
  } else if (level === 'NORMAL') {
    const all = normalExpressions();
    for (const op of OPS) {
      const [ordinary, complex] = split(all.filter(e => e.operation === op));
      const pool = numbers(2, op === 'division' ? 18 : 100);
      rows(op, ordinary, pool, CAPS[op], 0);
      rows(op, complex, pool, CAPS[op], 1);
    }
  } else {
    const tabular = tabularExpressions();
    within('arithmetic', hardExpressions(false), [10, 50, 200]);
    within('tabular', tabular, [5, 20, 80]);
    const mixed = hardExpressions(true);
    for (const op of ['multiplication', 'division']) {
      const [a0, a1] = split(mixed.filter(e => e.value <= (op === 'division' ? 20 : 100)));
      const [b0, b1] = split(tabular.filter(e => e.operation === op));
      const caps = op === 'division' ? [2, 6, 18] : [5, 15, 40];
      for (const [i, a] of [a0, a1].entries()) for (const [j, b] of [b0, b1].entries()) rows('mixed', a, b, caps, i + j);
    }
  }
  return [...buckets.values()];
}

function catalog(level) {
  if (!catalogs.has(level)) catalogs.set(level, buildCatalog(level));
  return catalogs.get(level);
}

export function comparisonCapacity(difficulty) {
  return catalog(difficulty).reduce((sum, bucket) => sum + bucket.total, 0);
}

function pairAt(bucket, index) {
  const rank = bucket.swaps.get(index) ?? index;
  let lo = 0, hi = bucket.rows.length;
  while (lo < hi) { const mid = Math.floor((lo + hi) / 2); if (bucket.rows[mid].end <= rank) lo = mid + 1; else hi = mid; }
  const row = bucket.rows[lo];
  const previousEnd = lo === 0 ? 0 : bucket.rows[lo - 1].end;
  return [row.left, row.right[row.from + rank - previousEnd]];
}

function expressionKey(side) {
  return `${side.operation}:${side.firstOperand}:${side.secondOperand}`;
}

// Sparse Fisher–Yates over virtual ranks, with bounded preference for fresh expressions.
function draw(bucket, random, usedExpressions) {
  let index = randomInt(0, bucket.remaining - 1, random);
  let pair = pairAt(bucket, index);
  if (usedExpressions) {
    const reuse = sides => sides.filter(s => s.kind === 'expression' && usedExpressions.has(expressionKey(s))).length;
    let score = reuse(pair);
    for (let i = 0; score > 0 && i < 3; i++) {
      const candidateIndex = randomInt(0, bucket.remaining - 1, random);
      const candidate = pairAt(bucket, candidateIndex);
      const candidateScore = reuse(candidate);
      if (candidateScore < score) { index = candidateIndex; pair = candidate; score = candidateScore; }
    }
    for (const side of pair) if (side.kind === 'expression') usedExpressions.add(expressionKey(side));
  }
  const last = --bucket.remaining;
  if (index !== last) bucket.swaps.set(index, bucket.swaps.get(last) ?? last);
  bucket.swaps.delete(last);
  return pair;
}

function signCounts(level, count, equalCapacity, unequalCapacity, random) {
  const proportion = level === 'TEST' ? 3 / 24 : level === 'EASY' ? 5 / 45 : 1 / 3;
  const target = count * proportion;
  const rounded = Math.floor(target) + (target % 1 > randomInt(0, 999999, random) / 1000000 ? 1 : 0);
  const equal = Math.max(count - unequalCapacity, Math.min(equalCapacity, rounded));
  const less = Math.floor((count - equal) / 2) + ((count - equal) % 2 ? randomInt(0, 1, random) : 0);
  return [less, equal, count - equal - less];
}

function nextSign(remaining, last, run, random) {
  const options = remaining.map((n, i) => i).filter(i => remaining[i] > 0);
  const feasible = options.filter(i => {
    const nextRun = i === last ? run + 1 : 1;
    if (nextRun > 3) return false;
    const rest = remaining.map((n, j) => n - (i === j ? 1 : 0));
    const total = rest.reduce((a, b) => a + b, 0);
    return rest.every((n, j) => n <= 3 * (total - n + 1) - (i === j ? nextRun : 0));
  });
  const choices = feasible.length ? feasible : options;
  let ticket = randomInt(1, choices.reduce((n, i) => n + remaining[i], 0), random);
  return choices.find(i => (ticket -= remaining[i]) <= 0);
}

function pickClosest(options, score, random) {
  const best = Math.min(...options.map(score));
  const tied = options.filter(o => Math.abs(score(o) - best) < 1e-9);
  return tied[randomInt(0, tied.length - 1, random)];
}

// Editable worksheets need the same prefix for every count. Draw one equality
// per round and randomize pairs of opposite inequalities independently.
function progressiveSigns(level, equalLeft, unequalLeft, random) {
  const period = level === 'TEST' ? 8 : level === 'EASY' ? 9 : 3;
  let slot, opposite;
  return i => {
    if (i % period === 0) slot = randomInt(0, period - 1, random);
    // Spread any surplus equalities at the end of a finite number catalog.
    if (!unequalLeft || (equalLeft && (i % period === slot || equalLeft > unequalLeft))) {
      equalLeft--;
      return 1;
    }
    unequalLeft--;
    if (opposite !== undefined) {
      const sign = opposite;
      opposite = undefined;
      return sign;
    }
    const sign = randomInt(0, 1, random) * 2;
    opposite = 2 - sign;
    return sign;
  };
}

export function generateComparisonBlock({ difficulty, count }, random = Math.random, { progressive = false } = {}) {
  const buckets = catalog(difficulty).map(b => ({ ...b, remaining: b.total, swaps: new Map() }));
  const capacity = buckets.reduce((sum, b) => sum + b.total, 0);
  const limit = Math.min(capacity, MAX_COMPARISON_BLOCK_SIZE);
  if (!Number.isSafeInteger(count) || count < 1 || count > limit) throw new RangeError(`Comparison count must be between 1 and ${limit}`);
  const equalCapacity = buckets.filter(b => b.distance === 0).reduce((sum, b) => sum + b.total, 0);
  const progressiveSign = progressive && progressiveSigns(difficulty, equalCapacity, capacity - equalCapacity, random);
  const signs = !progressive && signCounts(difficulty, count, equalCapacity, capacity - equalCapacity, random);
  const groupCounts = new Map();
  const distances = [0, 0, 0, 0];
  let lastSign = -1, run = 0, lastGroup, complexity = 0, unequal = 0;
  const target = { TEST: 0, EASY: 0.8, NORMAL: 22 / 36, HARD: 1.4 }[difficulty];
  const tasks = [];
  const usedExpressions = difficulty === 'NORMAL' || difficulty === 'HARD' ? new Set() : null;
  for (let i = 0; i < count; i++) {
    const sign = progressive ? progressiveSign(i) : nextSign(signs, lastSign, run, random);
    if (!progressive) signs[sign]--;
    run = sign === lastSign ? run + 1 : 1;
    lastSign = sign;
    let options = buckets.filter(b => b.remaining > 0 && (b.distance === 0) === (sign === 1));
    const minGroup = Math.min(...options.map(b => groupCounts.get(b.group) ?? 0));
    options = options.filter(b => (groupCounts.get(b.group) ?? 0) === minGroup);
    if (options.some(b => b.group !== lastGroup)) options = options.filter(b => b.group !== lastGroup);
    if (sign !== 1 && difficulty !== 'TEST') {
      const distance = pickClosest(options, b => distances[b.distance] - (unequal + 1) * DISTANCE_WEIGHTS[b.distance], random).distance;
      options = options.filter(b => b.distance === distance);
      distances[distance]++;
    }
    if (sign !== 1) unequal++;
    const bucket = pickClosest(options, b => Math.abs(complexity + b.complexity - (i + 1) * target), random);
    complexity += bucket.complexity;
    lastGroup = bucket.group;
    groupCounts.set(bucket.group, (groupCounts.get(bucket.group) ?? 0) + 1);
    let [left, right] = draw(bucket, random, usedExpressions);
    if (sign === 1 ? randomInt(0, 1, random) : (left.value < right.value) !== (sign === 0)) [left, right] = [right, left];
    tasks.push({ difficulty, left, right, answer: ['<', '=', '>'][sign] });
  }
  return tasks;
}
