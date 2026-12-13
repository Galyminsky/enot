import { lcm, reduceFraction, randomInt } from './math-utils.js';

const TYPES = {
  TEST: ['identify-fraction'],
  EASY: ['numerator', 'denominator'],
  NORMAL: ['compare', 'reduce', 'addition', 'subtraction'],
  HARD: ['addition', 'subtraction', 'to-mixed-number'],
};
const WEIGHTS = { TEST: [1], EASY: [8, 7], NORMAL: [1, 1, 1, 1], HARD: [3, 3, 4] };
const catalogs = new Map();
const fraction = (numerator, denominator) => ({ numerator, denominator });
const record = f => `${f.numerator}/${f.denominator}`;
const reduced = f => reduceFraction(f.numerator, f.denominator);
const valueKey = f => record(reduced(f));
const unordered = (a, b) => [valueKey(a), valueKey(b)].sort().join('|');
const cross = (a, b) => a.numerator * b.denominator - b.numerator * a.denominator;

function typesFor(difficulty, type) {
  if (!Object.hasOwn(TYPES, difficulty)) throw new RangeError('Unknown fraction difficulty');
  const types = TYPES[difficulty];
  if (type === 'mixed') return types;
  if (!types.includes(type)) throw new RangeError('Fraction type is unavailable at this difficulty');
  return [type];
}

function properFractions(max) {
  const pool = [];
  for (let d = 2; d <= max; d++) for (let n = 1; n < d; n++) pool.push(fraction(n, d));
  return pool;
}

// A canonical identity can have several original representations. Retain them all,
// but draw each identity only once per block, as in FractionCanonicalKey.kt.
function buildCatalog(difficulty, type) {
  const groups = new Map();
  function add(key, task) {
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(task);
  }
  const sources = properFractions({ TEST: 7, EASY: 10, NORMAL: 12, HARD: 15 }[difficulty]);
  if (type === 'identify-fraction') {
    for (const source of sources) add(valueKey(source), {
      totalParts: source.denominator, shadedParts: source.numerator, answer: source,
    });
  } else if (type === 'components') {
    for (const source of sources) add(record(source), { source });
  } else if (type === 'reduce') {
    for (const source of sources) {
      const answer = reduced(source);
      if (record(source) !== record(answer)) add(record(answer), { source, answer });
    }
  } else if (type === 'to-mixed-number') {
    for (let d = 2; d <= 15; d++) for (let n = d + 1; n < 4 * d; n++) {
      if (n % d === 0) continue;
      const source = fraction(n, d);
      add(valueKey(source), { source, answer: { wholePart: Math.floor(n / d), fractionalPart: reduceFraction(n % d, d) } });
    }
  } else {
    for (const [i, left] of sources.entries()) for (const [j, right] of sources.entries()) {
      if (type === 'compare') {
        if (j <= i) continue; // different records, including equivalent fractions
        const delta = cross(left, right);
        add(unordered(left, right), { left, right, answer: delta < 0 ? '<' : delta > 0 ? '>' : '=' });
        continue;
      }
      if (type === 'addition' && j < i) continue;
      const common = lcm(left.denominator, right.denominator);
      if (difficulty === 'HARD' ? left.denominator === right.denominator || common > 60 : common > 24) continue;
      const a = left.numerator * (common / left.denominator);
      const b = right.numerator * (common / right.denominator);
      const answer = reduceFraction(type === 'addition' ? a + b : a - b, common);
      if (answer.numerator <= 0 || answer.denominator === 1) continue;
      if (difficulty === 'NORMAL' && answer.numerator >= answer.denominator) continue;
      const key = type === 'addition' ? unordered(left, right) : `${valueKey(left)}|${valueKey(right)}`;
      add(key, { left, right, answer });
    }
  }
  return [...groups.values()];
}

function catalog(difficulty, type) {
  const key = `${difficulty}:${type}`;
  if (!catalogs.has(key)) catalogs.set(key, buildCatalog(difficulty, type));
  return catalogs.get(key);
}

export function fractionCapacity(difficulty, type = 'mixed') {
  const types = typesFor(difficulty, type);
  if (difficulty === 'EASY') return catalog(difficulty, 'components').length;
  return types.reduce((sum, t) => sum + catalog(difficulty, t).length, 0);
}

function draw(pool, random) {
  const index = randomInt(0, pool.length - 1, random);
  const group = pool[index];
  pool[index] = pool[pool.length - 1];
  pool.pop();
  return structuredClone(group[randomInt(0, group.length - 1, random)]);
}

function pickBalanced(choices, score, random) {
  const best = Math.min(...choices.map(score));
  const tied = choices.filter(choice => score(choice) === best);
  return tied[randomInt(0, tied.length - 1, random)];
}

export function generateFractionBlock({ difficulty, type = 'mixed', count }, random = Math.random) {
  const types = typesFor(difficulty, type);
  const capacity = fractionCapacity(difficulty, type);
  if (!Number.isSafeInteger(count) || count < 1 || count > capacity) {
    throw new RangeError(`Fraction count must be between 1 and ${capacity}`);
  }
  const componentPool = difficulty === 'EASY' ? catalog(difficulty, 'components').slice() : null;
  const states = types.map(t => ({ type: t, used: 0, weight: WEIGHTS[difficulty][TYPES[difficulty].indexOf(t)],
    pool: componentPool ?? catalog(difficulty, t).slice() }));
  const compare = states.find(s => s.type === 'compare');
  if (compare) {
    compare.equal = compare.pool.filter(g => g[0].answer === '=');
    compare.unequal = compare.pool.filter(g => g[0].answer !== '=');
  }
  const signs = { '<': 0, '=': 0, '>': 0 };
  const tasks = [];
  for (let i = 0; i < count; i++) {
    const state = pickBalanced(states.filter(s => s === compare ? s.equal.length + s.unequal.length : s.pool.length),
      s => s.used / s.weight, random);
    let task;
    if (state === compare) {
      const available = ['<', '=', '>'].filter(sign => sign === '=' ? state.equal.length : state.unequal.length);
      const sign = pickBalanced(available, s => signs[s], random);
      task = draw(sign === '=' ? state.equal : state.unequal, random);
      if (sign === '=' ? randomInt(0, 1, random) : task.answer !== sign) [task.left, task.right] = [task.right, task.left];
      task.answer = sign;
      signs[sign]++;
    } else {
      task = draw(state.pool, random);
      if (state.type === 'numerator' || state.type === 'denominator') task.answer = task.source[state.type];
      if (state.type === 'addition' && randomInt(0, 1, random)) [task.left, task.right] = [task.right, task.left];
    }
    state.used++;
    tasks.push({ difficulty, type: state.type, ...task });
  }
  return tasks;
}
