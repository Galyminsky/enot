import { randomInt } from '../math-utils.js';
import { solutionStep, solutionKey } from './solution.js';

const BASIC = ['SQUARE_PERIMETER', 'SQUARE_AREA', 'RECTANGLE_AREA', 'RECTANGLE_SIDE_BY_AREA', 'SQUARE_SIDE_BY_PERIMETER'];
const SCENARIOS = {
  TEST: BASIC,
  EASY: [...BASIC, 'RECTANGLE_PERIMETER', 'RECTANGLE_SIDE_BY_PERIMETER'],
  NORMAL: ['SQUARE_AREA_FROM_PERIMETER', 'RECTANGLE_AREA_FROM_PERIMETER', 'RECTANGLE_PERIMETER_FROM_AREA'],
  HARD: ['ENLARGED_SQUARE_AREA', 'REDUCED_RECTANGLE_PERIMETER', 'COMPARE_RECTANGLE_AREAS', 'RECTANGLE_AREA_INCREASE'],
};
const SIDES = { TEST: [2, 8], EASY: [3, 12], NORMAL: [4, 20], HARD: [5, 25] };
const METRIC = ['ROOM', 'PLOT', 'FLOWERBED', 'FENCE'];
const cache = new Map();

export function geometryScenarios(difficulty) {
  if (!Object.hasOwn(SCENARIOS, difficulty)) throw new RangeError('Unknown geometry difficulty');
  return SCENARIOS[difficulty].slice();
}

function taskFrom(difficulty, scenario, context, [a, b, c, d]) {
  const length = context === 'PAPER' ? 'CENTIMETERS' : 'METERS';
  const area = context === 'PAPER' ? 'SQUARE_CENTIMETERS' : 'SQUARE_METERS';
  const steps = [];
  const step = (op, l, r, unit = length) => {
    const s = solutionStep(op, l, r, unit);
    steps.push(s);
    return s.result;
  };
  const add = (l, r) => step('addition', l, r);
  const sub = (l, r) => step('subtraction', l, r);
  const div = (l, r) => step('division', l, r);
  const mul = (l, r, unit = length) => step('multiplication', l, r, unit);
  const rectangle = (first, second) => ({ first, second, context });
  const byArea = () => ({ area: a * b, knownSide: a, context });
  const byPerimeter = () => ({ perimeter: 2 * (a + b), knownSide: a, context });
  let data;
  switch (scenario) {
    case 'SQUARE_PERIMETER': data = { side: a, context }; mul(a, 4); break;
    case 'SQUARE_AREA': data = { side: a, context }; mul(a, a, area); break;
    case 'RECTANGLE_AREA': data = rectangle(a, b); mul(a, b, area); break;
    case 'RECTANGLE_PERIMETER': data = rectangle(a, b); mul(add(a, b), 2); break;
    case 'RECTANGLE_SIDE_BY_AREA': data = byArea(); div(data.area, a); break;
    case 'SQUARE_SIDE_BY_PERIMETER': data = { perimeter: 4 * a, context }; div(data.perimeter, 4); break;
    case 'RECTANGLE_SIDE_BY_PERIMETER': data = byPerimeter(); sub(div(data.perimeter, 2), a); break;
    case 'SQUARE_AREA_FROM_PERIMETER': data = { square: { perimeter: 4 * a, context } }; { const side = div(4 * a, 4); mul(side, side, area); } break;
    case 'RECTANGLE_AREA_FROM_PERIMETER': data = { rectangle: byPerimeter() }; mul(a, sub(div(2 * (a + b), 2), a), area); break;
    case 'RECTANGLE_PERIMETER_FROM_AREA': data = { rectangle: byArea() }; mul(add(a, div(a * b, a)), 2); break;
    case 'ENLARGED_SQUARE_AREA': data = { side: a, increase: c, context }; { const side = add(a, c); mul(side, side, area); } break;
    case 'REDUCED_RECTANGLE_PERIMETER': data = { ...rectangle(a, b), decrease: c }; mul(add(sub(a, c), b), 2); break;
    case 'COMPARE_RECTANGLE_AREAS': data = { first: rectangle(a, b), second: rectangle(c, d) }; step('subtraction', mul(a, b, area), mul(c, d, area), area); break;
    case 'RECTANGLE_AREA_INCREASE': {
      data = { rectangle: rectangle(a, b), increase: c };
      const original = mul(a, b, area);
      step('subtraction', mul(add(a, c), b, area), original, area); break;
    }
    default: throw new RangeError('Unknown geometry scenario');
  }
  const last = steps.at(-1);
  return { category: 'GEOMETRY', difficulty, scenario, context, data, solutionSteps: steps, answer: last.result, answerUnit: last.resultUnit };
}

// Canonicalize rotations only when the designated side is immaterial. Source rectangles
// are never squares; a resized rectangle may legitimately become a square.
function parameters(difficulty, scenario, append) {
  const [min, max] = SIDES[difficulty];
  const square = scenario.startsWith('SQUARE_') || scenario === 'ENLARGED_SQUARE_AREA';
  const changes = ['ENLARGED_SQUARE_AREA', 'REDUCED_RECTANGLE_PERIMETER', 'RECTANGLE_AREA_INCREASE'].includes(scenario);
  const oriented = scenario === 'REDUCED_RECTANGLE_PERIMETER' || scenario === 'RECTANGLE_AREA_INCREASE';
  for (let a = min; a <= max; a++) {
    if (square) {
      if (changes) for (let c = 1; c <= 5; c++) append([a, 0, c]);
      else append([a]);
      continue;
    }
    for (let b = oriented ? min : a + 1; b <= max; b++) {
      if (a === b) continue;
      if (scenario === 'COMPARE_RECTANGLE_AREAS') {
        for (let c = min; c < a; c++) for (let d = c + 1; d < b; d++) append([a, b, c, d]);
      } else if (changes) {
        for (let c = 1; c <= 5; c++) if (scenario !== 'REDUCED_RECTANGLE_PERIMETER' || c < a) append([a, b, c]);
      } else append([a, b]);
    }
  }
}

function catalog(difficulty, scenario) {
  const id = `${difficulty}:${scenario}`;
  if (!cache.has(id)) {
    const entries = new Map();
    parameters(difficulty, scenario, params => {
      for (const context of ['ROOM', 'PAPER']) {
        const key = solutionKey(taskFrom(difficulty, scenario, context, params).solutionSteps);
        if (!entries.has(key)) entries.set(key, { key, paper: context === 'PAPER', params });
      }
    });
    // Keep a shared rank-addressable catalog; a block owns only its sparse swaps.
    cache.set(id, [...entries.values()]);
  }
  return cache.get(id);
}

function selected(difficulty, scenario) {
  const allowed = geometryScenarios(difficulty);
  if (scenario === 'mixed') return allowed;
  if (!allowed.includes(scenario)) throw new RangeError('Geometry scenario is unavailable at this difficulty');
  return [scenario];
}

export function geometryCapacity(difficulty, scenario = 'mixed') {
  const scenarios = selected(difficulty, scenario);
  if (scenarios.length === 1) return catalog(difficulty, scenarios[0]).length;
  const id = `${difficulty}:mixed`;
  if (!cache.has(id)) {
    const keys = new Set();
    for (const s of scenarios) for (const entry of catalog(difficulty, s)) keys.add(entry.key);
    cache.set(id, keys.size);
  }
  return cache.get(id);
}

export function generateGeometryBlock({ difficulty, scenario = 'mixed', count }, random = Math.random) {
  const scenarios = selected(difficulty, scenario);
  const capacity = geometryCapacity(difficulty, scenario);
  if (!Number.isSafeInteger(count) || count < 1 || count > capacity) throw new RangeError(`Geometry count must be between 1 and ${capacity}`);
  const states = scenarios.map(s => {
    const source = catalog(difficulty, s);
    return { scenario: s, source, remaining: source.length, swaps: new Map(), used: 0, context: null, variant: null };
  });
  const used = new Set(), tasks = [];
  let previous = null;
  while (tasks.length < count) {
    const available = states.filter(s => s.remaining);
    const min = Math.min(...available.map(s => s.used));
    let choices = available.filter(s => s.used === min);
    if (choices.some(s => s !== previous)) choices = choices.filter(s => s !== previous);
    const state = choices[randomInt(0, choices.length - 1, random)];
    const index = randomInt(0, state.remaining - 1, random);
    const entry = state.source[state.swaps.get(index) ?? index];
    const last = --state.remaining;
    if (index !== last) state.swaps.set(index, state.swaps.get(last) ?? last);
    state.swaps.delete(last);
    const { key } = entry;
    if (used.has(key)) continue; // finite: every pass removes one catalog entry
    used.add(key);
    const contexts = entry.paper ? ['PAPER'] : METRIC.filter(c => c !== state.context);
    const context = contexts[randomInt(0, contexts.length - 1, random)];
    let params = entry.params;
    if (['RECTANGLE_AREA', 'RECTANGLE_PERIMETER', 'COMPARE_RECTANGLE_AREAS'].includes(state.scenario) && randomInt(0, 1, random)) {
      const [a, b, c, d] = params;
      params = [b, a, d, c];
    }
    state.variant = state.variant === null ? randomInt(0, 1, random) : 1 - state.variant;
    state.used++; state.context = context; previous = state;
    tasks.push({ ...taskFrom(difficulty, state.scenario, context, params), templateVariant: state.variant });
  }
  return tasks;
}
