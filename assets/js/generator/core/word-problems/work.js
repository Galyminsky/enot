import { randomInt } from '../math-utils.js';
import { solutionStep, solutionKey } from './solution.js';

const BASIC = ['VOLUME', 'PRODUCTIVITY', 'TIME'];
const SCENARIOS = { TEST: BASIC, EASY: BASIC, NORMAL: ['JOINT_PRODUCTIVITY', 'JOINT_WORK'], HARD: ['JOINT_WORK', 'JOINT_TIME', 'REMAINING'] };
const RATES = { TEST: [2, 8], EASY: [5, 15], NORMAL: [8, 20], HARD: [12, 30] };
const HOURS = { TEST: [1, 4], EASY: [2, 6], NORMAL: [2, 4], HARD: [2, 6] };
const CONTEXTS = ['DETAILS', 'HARVEST', 'TREES', 'CRAFTS', 'PACKAGES'];
const cache = new Map();

export function workScenarios(difficulty) {
  if (!Object.hasOwn(SCENARIOS, difficulty)) throw new RangeError('Unknown work difficulty');
  return SCENARIOS[difficulty].slice();
}

function selected(difficulty, scenario) {
  const allowed = workScenarios(difficulty);
  if (scenario === 'mixed') return allowed;
  if (!allowed.includes(scenario)) throw new RangeError('Work scenario is unavailable at this difficulty');
  return [scenario];
}

function taskFrom(difficulty, scenario, context, a, b, t, remainder) {
  const volumeUnit = context === 'HARVEST' ? 'KILOGRAMS' : 'PIECES';
  const rateUnit = context === 'HARVEST' ? 'KILOGRAMS_PER_HOUR' : 'PIECES_PER_HOUR';
  const steps = [];
  const step = (op, l, r, unit, allowZero = false) => {
    const s = solutionStep(op, l, r, unit, { allowZero });
    steps.push(s);
    return s.result;
  };
  let data;
  if (scenario === 'VOLUME') {
    data = { productivity: a, hours: t, context };
    step('multiplication', a, t, volumeUnit);
  } else if (scenario === 'PRODUCTIVITY') {
    data = { volume: a * t, hours: t, context };
    step('division', data.volume, t, rateUnit);
  } else if (scenario === 'TIME') {
    data = { volume: a * t, productivity: a, context };
    step('division', data.volume, a, 'HOURS');
  } else {
    const productivity = { first: a, second: b, context };
    const rate = step('addition', a, b, rateUnit);
    if (scenario === 'JOINT_PRODUCTIVITY') data = productivity;
    else if (scenario === 'JOINT_TIME') {
      data = { productivity, volume: rate * t };
      step('division', data.volume, rate, 'HOURS');
    } else {
      const work = { productivity, hours: t };
      const volume = step('multiplication', rate, t, volumeUnit);
      if (scenario === 'JOINT_WORK') data = work;
      else if (scenario === 'REMAINING') {
        data = { work, totalVolume: volume + remainder };
        step('subtraction', data.totalVolume, volume, volumeUnit, true);
      } else throw new RangeError('Unknown work scenario');
    }
  }
  const last = steps.at(-1);
  return { category: 'WORK', difficulty, scenario, context, data, solutionSteps: steps, answer: last.result, answerUnit: last.resultUnit };
}

// Deduplicate by the source application's mathematical solution key. The 101
// remaining-volume variants are virtual ranks over unique base computations.
function catalog(difficulty, scenario) {
  const id = difficulty + ':' + scenario;
  if (cache.has(id)) return cache.get(id);
  const [min, max] = RATES[difficulty], [minT, maxT] = HOURS[difficulty];
  const groups = new Map();
  for (let a = min; a <= max; a++) {
    for (let b = BASIC.includes(scenario) ? 0 : a; b <= (BASIC.includes(scenario) ? 0 : max); b++) {
      for (let t = minT; t <= (scenario === 'JOINT_PRODUCTIVITY' ? minT : maxT); t++) {
        for (const context of CONTEXTS) {
          const task = taskFrom(difficulty, scenario, context, a, b, t, 0);
          const key = solutionKey(task.solutionSteps);
          if (!groups.has(key)) groups.set(key, []);
          groups.get(key).push({ a, b, t, context });
        }
      }
    }
  }
  const rows = [...groups.values()], variants = scenario === 'REMAINING' ? 101 : 1;
  const result = { rows, variants, capacity: rows.length * variants };
  cache.set(id, result);
  return result;
}

export function workCapacity(difficulty, scenario = 'mixed') {
  return selected(difficulty, scenario).reduce((sum, s) => sum + catalog(difficulty, s).capacity, 0);
}

function draw(state, random) {
  const index = randomInt(0, state.remaining - 1, random);
  const rank = state.swaps.get(index) ?? index;
  const last = --state.remaining;
  if (index !== last) state.swaps.set(index, state.swaps.get(last) ?? last);
  state.swaps.delete(last);
  return [state.rows[Math.floor(rank / state.variants)], rank % state.variants];
}

export function generateWorkBlock({ difficulty, scenario = 'mixed', count }, random = Math.random) {
  const scenarios = selected(difficulty, scenario);
  const capacity = workCapacity(difficulty, scenario);
  if (!Number.isSafeInteger(count) || count < 1 || count > capacity) throw new RangeError('Work count must be between 1 and ' + capacity);
  const states = scenarios.map(s => ({ scenario: s, ...catalog(difficulty, s), remaining: catalog(difficulty, s).capacity, swaps: new Map(), used: 0, context: null, variant: null }));
  const tasks = [];
  let previous = null;
  for (let i = 0; i < count; i++) {
    const available = states.filter(s => s.remaining > 0);
    const min = Math.min(...available.map(s => s.used));
    let choices = available.filter(s => s.used === min);
    if (choices.some(s => s !== previous)) choices = choices.filter(s => s !== previous);
    const state = choices[randomInt(0, choices.length - 1, random)];
    const [group, remainder] = draw(state, random);
    const alternatives = group.filter(p => p.context !== state.context);
    const options = alternatives.length ? alternatives : group;
    let { a, b, t, context } = options[randomInt(0, options.length - 1, random)];
    if (!BASIC.includes(state.scenario) && a !== b && randomInt(0, 1, random)) [a, b] = [b, a];
    const task = taskFrom(difficulty, state.scenario, context, a, b, t, remainder);
    state.variant = state.variant === null ? randomInt(0, 1, random) : 1 - state.variant;
    state.context = context;
    state.used++;
    previous = state;
    tasks.push({ ...task, templateVariant: state.variant });
  }
  return tasks;
}
