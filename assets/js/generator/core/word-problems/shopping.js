import { randomInt } from '../math-utils.js';
import { solutionStep } from './solution.js';

const BASIC = ['COST', 'PRICE', 'QUANTITY'];
const SCENARIOS = { TEST: BASIC, EASY: [...BASIC, 'CHANGE'], NORMAL: ['TOTAL', 'CHANGE'], HARD: ['REMAINDER'] };
const LIMITS = { TEST: [200, 4], EASY: [400, 6], NORMAL: [600, 5], HARD: [600, 8] };
const PRODUCTS = { PENCIL: [50, 150, 10], ERASER: [50, 150, 10], NOTEBOOK: [100, 400, 50], RULER: [100, 300, 50], PEN: [80, 200, 10], ALBUM: [250, 600, 50] };
const PAYMENT_CHOICES = 21;
const MONEY = 'TENGE';
const cache = new Map();

export function shoppingScenarios(difficulty) {
  if (!Object.hasOwn(SCENARIOS, difficulty)) throw new RangeError('Unknown shopping difficulty');
  return SCENARIOS[difficulty].slice();
}
function selected(difficulty, scenario) {
  const allowed = shoppingScenarios(difficulty);
  if (scenario === 'mixed') return allowed;
  if (!allowed.includes(scenario)) throw new RangeError('Shopping scenario is unavailable at this difficulty');
  return [scenario];
}
function priceCatalog(difficulty) {
  const [maxPrice] = LIMITS[difficulty];
  const prices = new Map();
  for (const [product, [min, max, step]] of Object.entries(PRODUCTS)) {
    for (let price = min; price <= Math.min(max, maxPrice); price += step) {
      if (!prices.has(price)) prices.set(price, []);
      prices.get(price).push(product);
    }
  }
  return prices;
}

// One base row per mathematical identity. Payment variants are virtual ranks;
// product names do not contribute to mathematical uniqueness.
function catalog(difficulty, scenario) {
  const id = difficulty + ':' + scenario;
  if (cache.has(id)) return cache.get(id);
  const prices = priceCatalog(difficulty);
  const [, maxQuantity] = LIMITS[difficulty];
  const basket = scenario === 'TOTAL' || scenario === 'REMAINDER';
  const payment = scenario === 'CHANGE' || scenario === 'REMAINDER';
  const rows = [];
  for (const [price, products] of prices) {
    const minQ = BASIC.includes(scenario) ? 2 : 1;
    const maxQ = scenario === 'CHANGE' && difficulty === 'EASY' ? 1 : maxQuantity;
    for (let quantity = minQ; quantity <= maxQ; quantity++) {
      if (!basket) { rows.push({ price, quantity, products }); continue; }
      for (const [secondPrice, otherProducts] of prices) {
        // Addition of two single items is commutative, including equal prices.
        if (quantity === 1 && secondPrice < price) continue;
        const pairs = [];
        for (const a of products) for (const b of otherProducts) if (a !== b) pairs.push([a, b]);
        if (pairs.length) rows.push({ price, quantity, secondPrice, pairs });
      }
    }
  }
  const variants = payment ? PAYMENT_CHOICES : 1;
  const result = { rows, variants, capacity: rows.length * variants };
  cache.set(id, result);
  return result;
}

export function shoppingCapacity(difficulty, scenario = 'mixed') {
  return selected(difficulty, scenario).reduce((sum, s) => sum + catalog(difficulty, s).capacity, 0);
}

function taskFrom(difficulty, scenario, row, offset, previous, random) {
  let { price, quantity, secondPrice } = row;
  let product, otherProduct;
  if (row.pairs) {
    const alternatives = row.pairs.filter(p => p.join('|') !== previous);
    const choices = alternatives.length ? alternatives : row.pairs;
    [product, otherProduct] = choices[randomInt(0, choices.length - 1, random)];
    if (quantity === 1 && randomInt(0, 1, random)) {
      [price, secondPrice] = [secondPrice, price];
      [product, otherProduct] = [otherProduct, product];
    }
  } else {
    const alternatives = row.products.filter(p => p !== previous);
    const choices = alternatives.length ? alternatives : row.products;
    product = choices[randomInt(0, choices.length - 1, random)];
  }
  const cost = price * quantity;
  const line = { product, price, quantity };
  const steps = [];
  const step = (op, a, b, unit = MONEY, allowZero = false) => {
    const s = solutionStep(op, a, b, unit, { allowZero });
    steps.push(s);
    return s.result;
  };
  let data;
  if (scenario === 'COST') {
    data = { line }; step('multiplication', price, quantity);
  } else if (scenario === 'PRICE') {
    data = { product, cost, quantity }; step('division', cost, quantity);
  } else if (scenario === 'QUANTITY') {
    data = { product, cost, price }; step('division', cost, price, 'PIECES');
  } else if (scenario === 'CHANGE') {
    data = { line, paid: cost + offset * 50 };
    if (quantity > 1) step('multiplication', price, quantity);
    step('subtraction', data.paid, cost, MONEY, true);
  } else {
    const basket = { first: line, second: { product: otherProduct, price: secondPrice, quantity: 1 } };
    if (quantity > 1) step('multiplication', price, quantity);
    const total = step('addition', cost, secondPrice);
    if (scenario === 'TOTAL') data = basket;
    else {
      data = { basket, budget: total + offset * 50 };
      step('subtraction', data.budget, total, MONEY, true);
    }
  }
  const last = steps.at(-1);
  return { category: 'SHOPPING', difficulty, scenario, data, solutionSteps: steps, answer: last.result, answerUnit: last.resultUnit };
}

function draw(state, random) {
  const index = randomInt(0, state.remaining - 1, random);
  const rank = state.swaps.get(index) ?? index;
  const last = --state.remaining;
  if (index !== last) state.swaps.set(index, state.swaps.get(last) ?? last);
  state.swaps.delete(last);
  return [state.rows[Math.floor(rank / state.variants)], rank % state.variants];
}

export function generateShoppingBlock({ difficulty, scenario = 'mixed', count }, random = Math.random) {
  const scenarios = selected(difficulty, scenario);
  const capacity = shoppingCapacity(difficulty, scenario);
  if (!Number.isSafeInteger(count) || count < 1 || count > capacity) throw new RangeError('Shopping count must be between 1 and ' + capacity);
  const states = scenarios.map(s => ({ scenario: s, ...catalog(difficulty, s), remaining: catalog(difficulty, s).capacity, swaps: new Map(), used: 0, variant: null, context: null }));
  const tasks = [];
  let previous = null;
  for (let i = 0; i < count; i++) {
    const available = states.filter(s => s.remaining > 0);
    const min = Math.min(...available.map(s => s.used));
    let choices = available.filter(s => s.used === min);
    if (choices.some(s => s !== previous)) choices = choices.filter(s => s !== previous);
    const state = choices[randomInt(0, choices.length - 1, random)];
    const [row, offset] = draw(state, random);
    const task = taskFrom(difficulty, state.scenario, row, offset, state.context, random);
    const basket = task.data.basket ?? (state.scenario === 'TOTAL' ? task.data : null);
    state.context = basket ? [basket.first.product, basket.second.product].join('|') : task.data.line?.product ?? task.data.product;
    state.variant = state.variant === null ? randomInt(0, 1, random) : 1 - state.variant;
    state.used++;
    previous = state;
    tasks.push({ ...task, templateVariant: state.variant });
  }
  return tasks;
}
