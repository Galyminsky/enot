import { randomInt } from '../math-utils.js';
import { solutionStep, solutionKey } from './solution.js';

const BASIC = ['DISTANCE', 'SPEED', 'TIME'];
const COMPOSITE = ['MEETING', 'OPPOSITE_DIRECTIONS'];
const SCENARIOS = { TEST: BASIC, EASY: BASIC, NORMAL: [...BASIC, ...COMPOSITE], HARD: [...COMPOSITE, 'CATCH_UP'] };
const SPEEDS = { PEDESTRIAN: [3, 6], CYCLIST: [8, 20], BUS: [40, 80], CAR: [40, 100], TRAIN: [60, 120] };
const HOURS = { TEST: [1, 4], EASY: [2, 6], NORMAL: [3, 4], HARD: [4, 6] };
const KM = 'KILOMETERS', SPEED = 'KILOMETERS_PER_HOUR', TIME = 'HOURS';
const cache = new Map();
const range = (min, max) => Array.from({ length: Math.max(0, max - min + 1) }, (_, i) => min + i);

export function movementScenarios(difficulty) {
  if (!Object.hasOwn(SCENARIOS, difficulty)) throw new RangeError('Unknown movement difficulty');
  return SCENARIOS[difficulty].slice();
}

function actorsFor(level, scenario) {
  if (level === 'TEST') return ['PEDESTRIAN'];
  if (level === 'EASY') return ['CYCLIST'];
  return level === 'NORMAL' && BASIC.includes(scenario) ? ['BUS', 'CAR', 'TRAIN'] : ['BUS', 'CAR'];
}
function speedsFor(actor, level) {
  return range(...SPEEDS[actor]).filter(v => level === 'NORMAL' ? v % 5 === 0 || v % 2 === 0 : level === 'HARD' ? v % 5 !== 0 : true);
}

function taskFrom(difficulty, scenario, actor, v, w, t) {
  let data, steps;
  switch (scenario) {
    case 'DISTANCE':
      data = { speedKmPerHour: v, timeHours: t };
      steps = [solutionStep('multiplication', v, t, KM)]; break;
    case 'SPEED':
      data = { distanceKm: v * t, timeHours: t };
      steps = [solutionStep('division', data.distanceKm, t, SPEED)]; break;
    case 'TIME':
      data = { distanceKm: v * t, speedKmPerHour: v };
      steps = [solutionStep('division', data.distanceKm, v, TIME)]; break;
    case 'MEETING': case 'OPPOSITE_DIRECTIONS':
      data = { firstSpeedKmPerHour: v, secondSpeedKmPerHour: w, timeHours: t };
      steps = [solutionStep('addition', v, w, SPEED), solutionStep('multiplication', v + w, t, KM)]; break;
    case 'CATCH_UP':
      data = { initialGapKm: (w - v) * t, leaderSpeedKmPerHour: v, pursuerSpeedKmPerHour: w };
      steps = [solutionStep('subtraction', w, v, SPEED), solutionStep('division', data.initialGapKm, w - v, TIME)]; break;
    default: throw new RangeError('Unknown movement scenario');
  }
  const last = steps[steps.length - 1];
  return { category: 'MOVEMENT', difficulty, scenario, firstObject: actor, secondObject: w === null ? null : actor,
    data, solutionSteps: steps, answer: last.result, answerUnit: last.resultUnit };
}

// Meeting and opposite directions have identical arithmetic. They share one pool.
function poolFor(difficulty, scenario) {
  const representative = COMPOSITE.includes(scenario) ? 'MEETING' : scenario;
  const cacheKey = `${difficulty}:${representative}`;
  if (!cache.has(cacheKey)) {
    const groups = new Map();
    function append(actor, v, w, t) {
      const key = solutionKey(taskFrom(difficulty, representative, actor, v, w, t).solutionSteps);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push({ actor, v, w, t });
    }
    for (const actor of actorsFor(difficulty, representative)) {
      const speeds = speedsFor(actor, difficulty);
      for (const v of speeds) {
        if (BASIC.includes(representative)) {
          for (const t of range(...HOURS[difficulty])) append(actor, v, null, t);
        } else if (representative === 'CATCH_UP') {
          for (const w of speeds) if (w - v >= 11) {
            for (const t of range(1, Math.min(3, Math.floor(120 / (w - v))))) append(actor, v, w, t);
          }
        } else {
          for (const w of speeds) if (w >= v) for (const t of range(...HOURS[difficulty])) append(actor, v, w, t);
        }
      }
    }
    cache.set(cacheKey, [...groups.values()]);
  }
  return cache.get(cacheKey);
}

function selectedScenarios(difficulty, scenario) {
  const allowed = movementScenarios(difficulty);
  if (scenario === 'mixed') return allowed;
  if (!allowed.includes(scenario)) throw new RangeError('Movement scenario is unavailable at this difficulty');
  return [scenario];
}

export function movementCapacity(difficulty, scenario = 'mixed') {
  const pools = new Set(selectedScenarios(difficulty, scenario).map(s => poolFor(difficulty, s)));
  return [...pools].reduce((sum, pool) => sum + pool.length, 0);
}

export function generateMovementBlock({ difficulty, scenario = 'mixed', count }, random = Math.random) {
  const scenarios = selectedScenarios(difficulty, scenario);
  const capacity = movementCapacity(difficulty, scenario);
  if (!Number.isSafeInteger(count) || count < 1 || count > capacity) throw new RangeError(`Movement count must be between 1 and ${capacity}`);
  const pools = new Map();
  const states = scenarios.map(s => {
    const source = poolFor(difficulty, s);
    if (!pools.has(source)) pools.set(source, source.slice());
    return { scenario: s, pool: pools.get(source), used: 0, actor: null, variant: null };
  });
  const tasks = [];
  let previous = null;
  for (let i = 0; i < count; i++) {
    const available = states.filter(s => s.pool.length);
    const min = Math.min(...available.map(s => s.used));
    let choices = available.filter(s => s.used === min);
    if (choices.some(s => s !== previous)) choices = choices.filter(s => s !== previous);
    const state = choices[randomInt(0, choices.length - 1, random)];
    const index = randomInt(0, state.pool.length - 1, random);
    const group = state.pool[index];
    state.pool[index] = state.pool[state.pool.length - 1];
    state.pool.pop();
    const other = group.filter(p => p.actor !== state.actor);
    const variants = other.length ? other : group;
    let { actor, v, w, t } = variants[randomInt(0, variants.length - 1, random)];
    if (COMPOSITE.includes(state.scenario) && v !== w && randomInt(0, 1, random)) [v, w] = [w, v];
    const task = taskFrom(difficulty, state.scenario, actor, v, w, t);
    state.variant = state.variant === null ? randomInt(0, 1, random) : 1 - state.variant;
    state.actor = actor;
    state.used++;
    previous = state;
    tasks.push({ ...task, templateVariant: state.variant });
  }
  return tasks;
}
