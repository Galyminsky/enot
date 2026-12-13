import { randomInt } from './math-utils.js';

const BASIC = ['X_PLUS_A', 'A_PLUS_X', 'X_MINUS_A', 'A_MINUS_X'];
const EASY = [...BASIC, 'ADD_RESULT', 'SUBTRACT_RESULT', 'X_TIMES_A', 'A_TIMES_X', 'MULTIPLY_RESULT', 'X_DIV_A', 'A_DIV_X', 'DIVIDE_RESULT'];
const TEMPLATES = {
  TEST: BASIC, EASY,
  NORMAL: Array.from({ length: 8 }, (_, i) => `NORMAL_${i + 1}`),
  HARD: Array.from({ length: 8 }, (_, i) => `HARD_${i + 1}`),
};
const elementary = level => level === 'TEST' || level === 'EASY';
const maxX = level => level === 'TEST' ? 20 : 100;
const maxValue = level => elementary(level) ? maxX(level) : 1000;
const resultTemplates = ['ADD_RESULT', 'SUBTRACT_RESULT', 'MULTIPLY_RESULT', 'DIVIDE_RESULT'];
const MAX_ATTEMPTS = 4096;
export const MAX_ADVANCED_EQUATION_BLOCK_SIZE = 1000;
const catalogs = new Map();

function templatesFor(level, template) {
  if (!Object.hasOwn(TEMPLATES, level)) throw new RangeError('Unknown equation difficulty');
  const choices = TEMPLATES[level];
  if (template === 'mixed') return choices;
  if (!choices.includes(template)) throw new RangeError('Equation template is unavailable at this difficulty');
  return [template];
}

const number = value => ({ kind: 'number', value });
const xNode = () => ({ kind: 'variable' });
const binary = (operation, left, right) => ({ kind: 'binary', operation, left, right });
const add = (l, r) => binary('addition', l, r);
const sub = (l, r) => binary('subtraction', l, r);
const mul = (l, r) => binary('multiplication', l, r);
const div = (l, r) => binary('division', l, r);
const group = expression => ({ kind: 'group', expression });

function equation(difficulty, template, a, b, c, result) {
  const A = number(a), B = number(b), C = number(c), X = xNode();
  let left;
  switch (template) {
    case 'X_PLUS_A': left = add(X, A); break;
    case 'A_PLUS_X': left = add(A, X); break;
    case 'X_MINUS_A': left = sub(X, A); break;
    case 'A_MINUS_X': left = sub(A, X); break;
    case 'ADD_RESULT': left = add(A, B); break;
    case 'SUBTRACT_RESULT': left = sub(A, B); break;
    case 'X_TIMES_A': left = mul(X, A); break;
    case 'A_TIMES_X': left = mul(A, X); break;
    case 'MULTIPLY_RESULT': left = mul(A, B); break;
    case 'X_DIV_A': left = div(X, A); break;
    case 'A_DIV_X': left = div(A, X); break;
    case 'DIVIDE_RESULT': left = div(A, B); break;
    case 'NORMAL_1': left = add(mul(A, X), B); break;
    case 'NORMAL_2': left = sub(mul(A, X), B); break;
    case 'NORMAL_3': left = add(div(X, A), B); break;
    case 'NORMAL_4': left = sub(div(X, A), B); break;
    case 'NORMAL_5': left = add(div(A, X), B); break;
    case 'NORMAL_6': left = sub(div(A, X), B); break;
    case 'NORMAL_7': left = sub(A, mul(X, B)); break;
    case 'NORMAL_8': left = sub(A, div(X, B)); break;
    case 'HARD_1': left = sub(mul(A, group(add(X, B))), C); break;
    case 'HARD_2': left = add(mul(A, group(sub(X, B))), C); break;
    case 'HARD_3': left = add(mul(A, group(sub(B, X))), C); break;
    case 'HARD_4': left = div(mul(A, group(add(X, B))), C); break;
    case 'HARD_5': left = add(div(A, group(add(X, B))), C); break;
    case 'HARD_6': left = add(div(A, group(sub(B, X))), C); break;
    case 'HARD_7': left = sub(div(group(add(A, B)), X), C); break;
    case 'HARD_8': left = add(div(group(sub(A, B)), X), C); break;
    default: throw new RangeError('Unknown equation template');
  }
  return { difficulty, template, left, right: resultTemplates.includes(template) ? X : number(result) };
}

function inRange(value, min, max) { return Number.isSafeInteger(value) && value >= min && value <= max; }

// Every intermediate must be a nonnegative integer in the level's permitted range.
export function evaluateEquationExpression(node, x, maximum = 1000) {
  if (!node || !inRange(x, 0, maximum) || !inRange(maximum, 0, Number.MAX_SAFE_INTEGER)) return null;
  let value;
  switch (node.kind) {
    case 'number': value = node.value; break;
    case 'variable': value = x; break;
    case 'group': return evaluateEquationExpression(node.expression, x, maximum);
    case 'binary': {
      const a = evaluateEquationExpression(node.left, x, maximum), b = evaluateEquationExpression(node.right, x, maximum);
      if (a === null || b === null) return null;
      switch (node.operation) {
        case 'addition': value = a + b; break;
        case 'subtraction': value = a - b; break;
        case 'multiplication': value = a * b; break;
        case 'division': if (b === 0 || a % b !== 0) return null; value = a / b; break;
        default: return null;
      }
      break;
    }
    default: return null;
  }
  return inRange(value, 0, maximum) ? value : null;
}

// Match the declared template, not arbitrary text or an untrusted expression tree.
function parameters(task) {
  const pattern = equation(task.difficulty, task.template, -1, -2, -3, -4);
  const values = new Map();
  function match(actual, expected) {
    if (!actual || actual.kind !== expected.kind) return false;
    if (expected.kind === 'number') {
      const slot = expected.value, value = actual.value;
      if (!inRange(value, 0, slot === -4 ? 1000 : 100) || (values.has(slot) && values.get(slot) !== value)) return false;
      values.set(slot, value); return true;
    }
    if (expected.kind === 'variable') return true;
    if (expected.kind === 'group') return match(actual.expression, expected.expression);
    return actual.operation === expected.operation && match(actual.left, expected.left) && match(actual.right, expected.right);
  }
  return match(task.left, pattern.left) && match(task.right, pattern.right) ? values : null;
}

function validAt(task, p, x) {
  const { difficulty, template } = task;
  const a = p.get(-1) ?? 0, b = p.get(-2) ?? 0, c = p.get(-3) ?? 0;
  const maximum = maxValue(difficulty);
  const left = evaluateEquationExpression(task.left, x, maximum), right = evaluateEquationExpression(task.right, x, maximum);
  if (left === null || right === null || left !== right) return false;
  if (difficulty === 'TEST') return [...p.values()].every(v => v <= 20);
  if (difficulty === 'EASY') {
    const l = evaluateEquationExpression(task.left.left, x, maximum), r = evaluateEquationExpression(task.left.right, x, maximum);
    if (task.left.operation === 'multiplication') return inRange(l, 1, 10) && inRange(r, 1, 10);
    if (task.left.operation === 'division') return inRange(r, 1, 10) && left <= 10;
    return true;
  }
  switch (template) {
    case 'NORMAL_1': case 'NORMAL_2': return a >= 1 && b >= 1;
    case 'NORMAL_3': case 'NORMAL_4': return a >= 2 && b >= 1;
    case 'NORMAL_5': case 'NORMAL_6': return x >= 1 && a >= 1 && b >= 1;
    case 'NORMAL_7': case 'NORMAL_8': return b >= 2;
    case 'HARD_1': return a >= 2 && b >= 1 && c >= 1 && c !== a * b;
    case 'HARD_2': return a >= 2 && b >= 1 && c >= 1 && c !== a * b && x >= b;
    case 'HARD_3': return a >= 2 && b >= 1 && c >= 1 && b >= x;
    case 'HARD_4': return a >= 2 && b >= 1 && c >= 2 && a !== c;
    case 'HARD_5': return a >= 1 && b >= 1 && c >= 1 && x + b >= 2;
    case 'HARD_6': return a >= 1 && c >= 1 && b - x >= 2;
    case 'HARD_7': return a >= 1 && b >= 1 && c >= 1 && x >= 2;
    case 'HARD_8': return a > b && b >= 1 && c >= 1 && x >= 2;
    default: return false;
  }
}

export function equationSolutions(task) {
  if (!task || !Object.hasOwn(TEMPLATES, task.difficulty) || !TEMPLATES[task.difficulty].includes(task.template)) return [];
  const p = parameters(task);
  if (!p) return [];
  const solutions = [];
  for (let x = 0; x <= maxX(task.difficulty); x++) if (validAt(task, p, x)) solutions.push(x);
  return solutions;
}

function part(node) {
  if (node.kind === 'number') return `n${node.value};`;
  if (node.kind === 'variable') return 'x';
  if (node.kind === 'group') return part(node.expression);
  const sides = [part(node.left), part(node.right)];
  if (node.operation === 'addition' || node.operation === 'multiplication') sides.sort();
  return `${node.operation}(${sides.join(',')})`;
}
function key(task) { return [part(task.left), part(task.right)].sort().join('='); }

function checked(difficulty, template, a, b, c, x) {
  const task = equation(difficulty, template, a, b, c, 0);
  const result = evaluateEquationExpression(task.left, x, maxValue(difficulty));
  if (result === null) return null;
  if (resultTemplates.includes(template)) { if (result !== x) return null; }
  else task.right = number(result);
  if (elementary(difficulty)) {
    // A supported elementary template contains x exactly once. Its inverse is
    // unique after validAt's nonzero-factor/divisor checks, except 0 / x = 0.
    if (template === 'A_DIV_X' && a === 0) return null;
    // The tree was just constructed above; matching it against another template
    // tree is redundant. Public equationSolutions still validates external ASTs.
    const p = new Map([[-1, a], [-2, b], [-3, c]]);
    return validAt(task, p, x) ? { ...task, answer: x } : null;
  }
  const solutions = equationSolutions(task);
  return solutions.length === 1 && solutions[0] === x ? { ...task, answer: x } : null;
}

function elementaryCatalog(difficulty) {
  if (catalogs.has(difficulty)) return catalogs.get(difficulty);
  const entries = new Map(), max = maxX(difficulty);
  for (const template of TEMPLATES[difficulty]) {
    for (let x = 0; x <= max; x++) for (let a = 0; a <= max; a++) {
      let b = 0;
      if (template === 'ADD_RESULT') b = x - a;
      if (template === 'SUBTRACT_RESULT') b = a - x;
      if (template === 'MULTIPLY_RESULT') { if (a === 0 || x % a !== 0) continue; b = x / a; }
      if (template === 'DIVIDE_RESULT') { // enumerate the divisor instead of the dividend
        if (a === 0 || a > 10 || x > 10) continue;
        const task = checked(difficulty, template, x * a, a, 0, x);
        if (task) insert(task);
        continue;
      }
      if (!inRange(b, 0, max)) continue;
      // Skip impossible elementary operands before allocating an AST.
      if ((template === 'X_PLUS_A' || template === 'A_PLUS_X') && x + a > max) continue;
      if (template === 'X_MINUS_A' && a > x) continue;
      if (template === 'A_MINUS_X' && a < x) continue;
      if ((template === 'X_TIMES_A' || template === 'A_TIMES_X') && (!inRange(x, 1, 10) || !inRange(a, 1, 10))) continue;
      if (template === 'MULTIPLY_RESULT' && (!inRange(a, 1, 10) || !inRange(b, 1, 10))) continue;
      if (template === 'X_DIV_A' && (!inRange(a, 1, 10) || x % a !== 0 || x / a > 10)) continue;
      if (template === 'A_DIV_X' && (!inRange(x, 1, 10) || a === 0 || a % x !== 0 || a / x > 10)) continue;
      const task = checked(difficulty, template, a, b, 0, x);
      if (task) insert(task);
    }
  }
  function insert(task) {
    const k = key(task);
    if (!entries.has(k)) entries.set(k, []);
    entries.get(k).push(task);
  }
  const result = [...entries.values()];
  catalogs.set(difficulty, result);
  return result;
}

function selectedCatalog(difficulty, template) {
  const groups = elementaryCatalog(difficulty);
  if (template === 'mixed') return groups;
  const id = `${difficulty}:${template}`;
  if (!catalogs.has(id)) catalogs.set(id, groups.map(g => g.filter(t => t.template === template)).filter(g => g.length));
  return catalogs.get(id);
}

/** Exact capacity for elementary templates; null means bounded search, not zero or infinity. */
export function equationCapacity(difficulty, template = 'mixed') {
  templatesFor(difficulty, template);
  return elementary(difficulty) ? selectedCatalog(difficulty, template).length : null;
}

function generateElementary(difficulty, template, count, random) {
  const groups = selectedCatalog(difficulty, template);
  if (count > groups.length) throw new RangeError('Equation count exceeds the unique catalog');
  if (template === 'mixed') return generateMixedElementary(difficulty, groups, count, random);
  const arithmetic = groups.filter(g => EASY.indexOf(g[0].template) < 6);
  const tabular = groups.filter(g => EASY.indexOf(g[0].template) >= 6);
  const tasks = [];
  for (let i = 0; i < count; i++) {
    const pool = arithmetic.length && tabular.length ? (randomInt(1, 100, random) <= 70 ? arithmetic : tabular) : arithmetic.length ? arithmetic : tabular;
    const index = randomInt(0, pool.length - 1, random);
    const variants = pool[index];
    pool[index] = pool[pool.length - 1]; pool.pop();
    const last = tasks.at(-1)?.template;
    const alternatives = tasks.at(-2)?.template === last ? variants.filter(t => t.template !== last) : variants;
    const choices = alternatives.length ? alternatives : variants;
    tasks.push(structuredClone(choices[randomInt(0, choices.length - 1, random)]));
  }
  return tasks;
}

// Assign each unique fact once, balancing its interchangeable template representations.
// Feasibility uses the whole remaining catalog: every emitted prefix can still be
// completed without a triple, including requests for the exact catalog capacity.
function generateMixedElementary(difficulty, groups, count, random) {
  const id = `${difficulty}:mixed-pools`;
  if (!catalogs.has(id)) {
    const pools = TEMPLATES[difficulty].map(template => ({ template, groups: [] }));
    const byTemplate = new Map(pools.map(p => [p.template, p]));
    for (const group of groups) {
      let chosen = byTemplate.get(group[0].template);
      for (const task of group) {
        const candidate = byTemplate.get(task.template);
        if (candidate.groups.length < chosen.groups.length) chosen = candidate;
      }
      chosen.groups.push(group.every(t => t.template === chosen.template) ? group : group.filter(t => t.template === chosen.template));
    }
    catalogs.set(id, pools);
  }
  const pools = catalogs.get(id).map(p => ({ template: p.template, groups: p.groups.slice() }));
  const tasks = [];
  let total = groups.length, last = null, run = 0;
  for (let i = 0; i < count; i++) {
    const feasible = pools.filter(p => {
      const nextRun = p.template === last ? run + 1 : 1;
      if (!p.groups.length || nextRun > 2) return false;
      return pools.every(other => {
        const remaining = other.groups.length - (other === p ? 1 : 0);
        return remaining <= 2 * (total - remaining) - (other === p ? nextRun : 0);
      });
    });
    const arithmetic = feasible.filter(p => EASY.indexOf(p.template) < 6);
    const tabular = feasible.filter(p => EASY.indexOf(p.template) >= 6);
    const choices = arithmetic.length && tabular.length
      ? (randomInt(1, 100, random) <= 70 ? arithmetic : tabular)
      : arithmetic.length ? arithmetic : tabular;
    if (!choices.length) throw new Error('No feasible elementary template');
    let ticket = randomInt(1, choices.reduce((n, p) => n + p.groups.length, 0), random);
    const pool = choices.find(p => (ticket -= p.groups.length) <= 0);
    const index = randomInt(0, pool.groups.length - 1, random);
    const variants = pool.groups[index];
    pool.groups[index] = pool.groups.at(-1); pool.groups.pop();
    tasks.push(structuredClone(variants[randomInt(0, variants.length - 1, random)]));
    total--;
    run = pool.template === last ? run + 1 : 1;
    last = pool.template;
  }
  return tasks;
}

// Port the constructive parameter ranges of EquationGenerator.kt. Null is a rejected candidate.
function advancedCandidate(difficulty, t, random) {
  const x = randomInt(0, 100, random);
  const pick = (lo, hi) => lo <= hi ? randomInt(lo, Math.floor(hi), random) : null;
  const divisor = (lo, hi, n, excluded) => {
    const choices = [];
    for (let d = lo; d <= hi; d++) if (d !== excluded && n % d === 0) choices.push(d);
    return choices.length ? choices[randomInt(0, choices.length - 1, random)] : null;
  };
  let a = 0, b = 0, c = 0;
  switch (t) {
    case 'NORMAL_1': case 'NORMAL_2': a = pick(1, 100); b = pick(1, 100); break;
    case 'NORMAL_3': case 'NORMAL_4':
      a = divisor(2, 100, x); if (a === null) return null;
      b = pick(1, t === 'NORMAL_4' ? x / a : 100); break;
    case 'NORMAL_5': case 'NORMAL_6': {
      if (x < 1) return null;
      const q = pick(1, 100 / x); if (q === null) return null;
      a = x * q; b = pick(1, t === 'NORMAL_6' ? q : 100); break;
    }
    case 'NORMAL_7': b = pick(2, x === 0 ? 100 : Math.min(100, 100 / x)); if (b === null) return null; a = pick(x * b, 100); break;
    case 'NORMAL_8': b = divisor(2, 100, x); if (b === null) return null; a = pick(x / b, 100); break;
    case 'HARD_1': case 'HARD_2': case 'HARD_3':
      a = pick(2, 100); b = t === 'HARD_2' ? pick(1, x) : t === 'HARD_3' ? pick(Math.max(1, x), 100) : pick(1, 100); c = pick(1, 100); break;
    case 'HARD_4': a = pick(2, 100); b = pick(1, 100); c = divisor(2, 100, a * (x + b), a); break;
    case 'HARD_5': {
      b = pick(Math.max(1, 2 - x), 100 - x); if (b === null) return null;
      const q = pick(1, 100 / (x + b)); if (q === null) return null;
      a = (x + b) * q; c = pick(1, 100); break;
    }
    case 'HARD_6': {
      const d = pick(2, 100 - x); if (d === null) return null;
      b = x + d; a = d * pick(1, 100 / d); c = pick(1, 100); break;
    }
    case 'HARD_7': {
      if (x < 2) return null;
      const q = pick(1, 200 / x); if (q === null) return null;
      const sum = x * q; a = pick(Math.max(1, sum - 100), Math.min(100, sum - 1)); if (a === null) return null;
      b = sum - a; c = pick(1, Math.min(100, q)); break;
    }
    case 'HARD_8': {
      if (x < 2) return null;
      const q = pick(1, 99 / x); if (q === null) return null;
      const difference = x * q; b = pick(1, 100 - difference); if (b === null) return null;
      a = b + difference; c = pick(1, 100); break;
    }
  }
  return a === null || b === null || c === null ? null : checked(difficulty, t, a, b, c, x);
}

export function generateEquationBlock({ difficulty, template = 'mixed', count }, random = Math.random) {
  const templates = templatesFor(difficulty, template);
  if (!Number.isSafeInteger(count) || count < 1) throw new RangeError('Invalid equation count');
  if (elementary(difficulty)) return generateElementary(difficulty, template, count, random);
  if (count > MAX_ADVANCED_EQUATION_BLOCK_SIZE) throw new RangeError('Advanced equation block exceeds resource limit');
  const used = new Set(), tasks = [];
  let bag = [];
  for (let i = 0; i < count; i++) {
    if (!bag.length) bag = templates.slice();
    const last = tasks.at(-1)?.template;
    const preferred = bag.length > 1 ? bag.filter(t => t !== last) : bag;
    const t = preferred[randomInt(0, preferred.length - 1, random)];
    bag.splice(bag.indexOf(t), 1);
    let found = false;
    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
      const task = advancedCandidate(difficulty, t, random);
      if (!task) continue;
      const k = key(task);
      if (used.has(k)) continue;
      used.add(k); tasks.push(task); found = true; break;
    }
    if (!found) throw new Error(`Equation generation exhausted: ${t} (${MAX_ATTEMPTS} attempts)`);
  }
  return tasks;
}
