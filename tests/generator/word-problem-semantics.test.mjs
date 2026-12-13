import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { renderWordProblem } from '../../assets/js/generator/i18n/ru/index.js';
import { strings } from '../../assets/js/generator/i18n/ru/strings.js';
import { shoppingQuantity } from '../../assets/js/generator/i18n/ru/shopping.js';
import { workQuantity } from '../../assets/js/generator/i18n/ru/work.js';
import * as movement from '../../assets/js/generator/core/word-problems/movement.js';
import * as geometry from '../../assets/js/generator/core/word-problems/geometry.js';
import * as shopping from '../../assets/js/generator/core/word-problems/shopping.js';
import * as work from '../../assets/js/generator/core/word-problems/work.js';

const fixture = JSON.parse(readFileSync(new URL('./fixtures/word-problem-language.json', import.meta.url), 'utf8'));
const modules = { movement, geometry, shopping, work };
const seeded = n => () => ((n = (Math.imul(n, 1664525) + 1013904223) >>> 0) / 2 ** 32);
// Test-owned vocabulary and arithmetic: no production t, hours, expression,
// unitLabel, solutionStep or renderer-derived expectations are used here.
const units = { KILOMETERS: 'км', KILOMETERS_PER_HOUR: 'км/ч', HOURS: 'ч', TENGE: '₸',
  PIECES: 'шт.', PIECES_PER_HOUR: 'шт./ч', KILOGRAMS: 'кг', KILOGRAMS_PER_HOUR: 'кг/ч',
  METERS: 'м', CENTIMETERS: 'см', SQUARE_METERS: 'м²', SQUARE_CENTIMETERS: 'см²' };
const operators = { addition: '+', subtraction: '−', multiplication: '×', division: '÷' };
const nouns = {
  PENCIL: ['карандаш', 'карандаша', 'карандашей'], ERASER: ['ластик', 'ластика', 'ластиков'],
  NOTEBOOK: ['тетрадь', 'тетради', 'тетрадей'], RULER: ['линейка', 'линейки', 'линеек'],
  PEN: ['ручка', 'ручки', 'ручек'], ALBUM: ['альбом', 'альбома', 'альбомов'],
  DETAILS: ['деталь', 'детали', 'деталей'], TREES: ['дерево', 'дерева', 'деревьев'],
  CRAFTS: ['поделка', 'поделки', 'поделок'], PACKAGES: ['упаковка', 'упаковки', 'упаковок'],
};
function form(n) {
  const text = String(n);
  return /1[1-4]$/.test(text) ? 2 : /1$/.test(text) ? 0 : /[234]$/.test(text) ? 1 : 2;
}
function noun(key, n, accusative = false) {
  if (key === 'HARVEST') return 'кг яблок';
  const one = { RULER: 'линейку', PEN: 'ручку', CRAFTS: 'поделку', PACKAGES: 'упаковку' };
  return accusative && form(n) === 0 && one[key] ? one[key] : nouns[key][form(n)];
}
const hourWord = n => ['час', 'часа', 'часов'][form(n)];

// Independently derive the required computations from the semantic condition data.
function model(task) {
  const d = task.data, steps = [];
  function s(operation, left, right, resultUnit) {
    const a = BigInt(left), b = BigInt(right);
    if (operation === 'division') { assert.notEqual(b, 0n); assert.equal(a % b, 0n); }
    const result = Number(operation === 'addition' ? a + b : operation === 'subtraction' ? a - b : operation === 'multiplication' ? a * b : a / b);
    assert.ok(result >= 0);
    steps.push({ operation, left, right, result, resultUnit });
    return result;
  }
  const km = 'KILOMETERS', speed = 'KILOMETERS_PER_HOUR', h = 'HOURS', money = 'TENGE';
  if (task.category === 'MOVEMENT') {
    switch (task.scenario) {
      case 'DISTANCE': s('multiplication', d.speedKmPerHour, d.timeHours, km); break;
      case 'SPEED': s('division', d.distanceKm, d.timeHours, speed); break;
      case 'TIME': s('division', d.distanceKm, d.speedKmPerHour, h); break;
      case 'MEETING': case 'OPPOSITE_DIRECTIONS':
        s('multiplication', s('addition', d.firstSpeedKmPerHour, d.secondSpeedKmPerHour, speed), d.timeHours, km); break;
      case 'CATCH_UP': {
        const delta = s('subtraction', d.pursuerSpeedKmPerHour, d.leaderSpeedKmPerHour, speed);
        s('division', d.initialGapKm, delta, h); break;
      }
      default: assert.fail(task.scenario);
    }
  } else if (task.category === 'GEOMETRY') {
    const length = task.context === 'PAPER' ? 'CENTIMETERS' : 'METERS';
    const area = task.context === 'PAPER' ? 'SQUARE_CENTIMETERS' : 'SQUARE_METERS';
    const mul = (a, b, unit = length) => s('multiplication', a, b, unit);
    const add = (a, b) => s('addition', a, b, length), sub = (a, b, unit = length) => s('subtraction', a, b, unit);
    const div = (a, b) => s('division', a, b, length);
    switch (task.scenario) {
      case 'SQUARE_PERIMETER': mul(d.side, 4); break;
      case 'SQUARE_AREA': mul(d.side, d.side, area); break;
      case 'RECTANGLE_AREA': mul(d.first, d.second, area); break;
      case 'RECTANGLE_PERIMETER': mul(add(d.first, d.second), 2); break;
      case 'RECTANGLE_SIDE_BY_AREA': div(d.area, d.knownSide); break;
      case 'SQUARE_SIDE_BY_PERIMETER': div(d.perimeter, 4); break;
      case 'RECTANGLE_SIDE_BY_PERIMETER': sub(div(d.perimeter, 2), d.knownSide); break;
      case 'SQUARE_AREA_FROM_PERIMETER': { const a = div(d.square.perimeter, 4); mul(a, a, area); break; }
      case 'RECTANGLE_AREA_FROM_PERIMETER': { const r = d.rectangle; mul(r.knownSide, sub(div(r.perimeter, 2), r.knownSide), area); break; }
      case 'RECTANGLE_PERIMETER_FROM_AREA': { const r = d.rectangle; mul(add(r.knownSide, div(r.area, r.knownSide)), 2); break; }
      case 'ENLARGED_SQUARE_AREA': { const a = add(d.side, d.increase); mul(a, a, area); break; }
      case 'REDUCED_RECTANGLE_PERIMETER': mul(add(sub(d.first, d.decrease), d.second), 2); break;
      case 'COMPARE_RECTANGLE_AREAS': sub(mul(d.first.first, d.first.second, area), mul(d.second.first, d.second.second, area), area); break;
      case 'RECTANGLE_AREA_INCREASE': {
        const original = mul(d.rectangle.first, d.rectangle.second, area);
        sub(mul(add(d.rectangle.first, d.increase), d.rectangle.second, area), original, area); break;
      }
      default: assert.fail(task.scenario);
    }
  } else if (task.category === 'SHOPPING') {
    const cost = line => line.quantity === 1 ? line.price : s('multiplication', line.price, line.quantity, money);
    switch (task.scenario) {
      case 'COST': s('multiplication', d.line.price, d.line.quantity, money); break;
      case 'PRICE': s('division', d.cost, d.quantity, money); break;
      case 'QUANTITY': s('division', d.cost, d.price, 'PIECES'); break;
      case 'CHANGE': s('subtraction', d.paid, cost(d.line), money); break;
      case 'TOTAL': s('addition', cost(d.first), cost(d.second), money); break;
      case 'REMAINDER': s('subtraction', d.budget, s('addition', cost(d.basket.first), cost(d.basket.second), money), money); break;
      default: assert.fail(task.scenario);
    }
  } else if (task.category === 'WORK') {
    const volume = task.context === 'HARVEST' ? 'KILOGRAMS' : 'PIECES';
    const rate = task.context === 'HARVEST' ? 'KILOGRAMS_PER_HOUR' : 'PIECES_PER_HOUR';
    switch (task.scenario) {
      case 'VOLUME': s('multiplication', d.productivity, d.hours, volume); break;
      case 'PRODUCTIVITY': s('division', d.volume, d.hours, rate); break;
      case 'TIME': s('division', d.volume, d.productivity, h); break;
      case 'JOINT_PRODUCTIVITY': s('addition', d.first, d.second, rate); break;
      case 'JOINT_WORK': s('multiplication', s('addition', d.productivity.first, d.productivity.second, rate), d.hours, volume); break;
      case 'JOINT_TIME': { const r = s('addition', d.productivity.first, d.productivity.second, rate); s('division', d.volume, r, h); break; }
      case 'REMAINING': {
        const r = s('addition', d.work.productivity.first, d.work.productivity.second, rate);
        s('subtraction', d.totalVolume, s('multiplication', r, d.work.hours, volume), volume); break;
      }
      default: assert.fail(task.scenario);
    }
  } else assert.fail(task.category);
  return steps;
}

// Ordered numeric roles, including their adjacent units/nouns and repeated values.
// This catches swaps/lost duplicates which a numbers.includes assertion accepts.
function roles(task, variant) {
  const d = task.data, r = (n, unit) => [n, unit], hours = n => r(n, hourWord(n));
  if (task.category === 'MOVEMENT') {
    const v = n => r(n, 'км/ч'), km = n => r(n, 'км');
    switch (task.scenario) {
      case 'DISTANCE': return variant ? [v(d.speedKmPerHour), hours(d.timeHours)] : [hours(d.timeHours), v(d.speedKmPerHour)];
      case 'SPEED': return [km(d.distanceKm), hours(d.timeHours)];
      case 'TIME': return variant ? [v(d.speedKmPerHour), km(d.distanceKm)] : [km(d.distanceKm), v(d.speedKmPerHour)];
      case 'MEETING': case 'OPPOSITE_DIRECTIONS': return [v(d.firstSpeedKmPerHour), v(d.secondSpeedKmPerHour), hours(d.timeHours)];
      case 'CATCH_UP': return [km(d.initialGapKm), v(d.leaderSpeedKmPerHour), v(d.pursuerSpeedKmPerHour)];
    }
  } else if (task.category === 'GEOMETRY') {
    const length = n => r(n, task.context === 'PAPER' ? 'см' : 'м');
    const area = n => r(n, task.context === 'PAPER' ? 'см²' : 'м²');
    const inverse = (a, b) => variant ? [length(b), a] : [a, length(b)];
    switch (task.scenario) {
      case 'SQUARE_PERIMETER': case 'SQUARE_AREA': return [length(d.side)];
      case 'RECTANGLE_AREA': case 'RECTANGLE_PERIMETER': return [length(d.first), length(d.second)];
      case 'RECTANGLE_SIDE_BY_AREA': return inverse(area(d.area), d.knownSide);
      case 'SQUARE_SIDE_BY_PERIMETER': return [length(d.perimeter)];
      case 'RECTANGLE_SIDE_BY_PERIMETER': return inverse(length(d.perimeter), d.knownSide);
      case 'SQUARE_AREA_FROM_PERIMETER': return [length(d.square.perimeter)];
      case 'RECTANGLE_AREA_FROM_PERIMETER': return inverse(length(d.rectangle.perimeter), d.rectangle.knownSide);
      case 'RECTANGLE_PERIMETER_FROM_AREA': return inverse(area(d.rectangle.area), d.rectangle.knownSide);
      case 'ENLARGED_SQUARE_AREA': return [length(d.side), length(d.increase)];
      case 'REDUCED_RECTANGLE_PERIMETER': return [length(d.first), length(d.second), length(d.first), length(d.decrease)];
      case 'COMPARE_RECTANGLE_AREAS': return [d.first.first, d.first.second, d.second.first, d.second.second].map(length);
      case 'RECTANGLE_AREA_INCREASE': return [d.rectangle.first, d.rectangle.second, d.rectangle.first, d.increase].map(length);
    }
  } else if (task.category === 'SHOPPING') {
    const quantity = (p, n) => r(n, noun(p, n, true)), money = n => r(n, '₸');
    const line = l => [quantity(l.product, l.quantity), money(l.price)];
    switch (task.scenario) {
      case 'COST': return line(d.line);
      case 'PRICE': return [quantity(d.product, d.quantity), money(d.cost)];
      case 'QUANTITY': return (variant ? [d.cost, d.price] : [d.price, d.cost]).map(money);
      case 'TOTAL': return [...line(d.first), ...line(d.second)];
      case 'CHANGE': return [...line(d.line), money(d.paid)];
      case 'REMAINDER': return [money(d.budget), ...line(d.basket.first), ...line(d.basket.second)];
    }
  } else if (task.category === 'WORK') {
    const quantity = (n, rate = false) => r(n, noun(task.context, n, true)
      + (task.context === 'PACKAGES' ? ' с товарами' : '') + (rate ? ' в час' : ''));
    switch (task.scenario) {
      case 'VOLUME': return variant ? [hours(d.hours), quantity(d.productivity, true)] : [quantity(d.productivity, true), hours(d.hours)];
      case 'PRODUCTIVITY': return variant ? [hours(d.hours), quantity(d.volume)] : [quantity(d.volume), hours(d.hours)];
      case 'TIME': return variant ? [quantity(d.productivity, true), quantity(d.volume)] : [quantity(d.volume), quantity(d.productivity, true)];
      case 'JOINT_PRODUCTIVITY': return [quantity(d.first, true), quantity(d.second, true)];
      case 'JOINT_WORK': return [quantity(d.productivity.first, true), quantity(d.productivity.second, true), hours(d.hours)];
      case 'JOINT_TIME': return [quantity(d.productivity.first, true), quantity(d.productivity.second, true), quantity(d.volume)];
      case 'REMAINING': {
        const performed = [quantity(d.work.productivity.first, true), quantity(d.work.productivity.second, true), hours(d.work.hours)];
        return variant ? [...performed, quantity(d.totalVolume)] : [quantity(d.totalVolume), ...performed];
      }
    }
  }
  assert.fail(task.scenario);
}

function resultText(task, step) {
  if (task.category !== 'WORK') return step.result + ' ' + units[step.resultUnit];
  if (step.resultUnit === 'HOURS') return step.result + ' ' + hourWord(step.result);
  return step.result + ' ' + noun(task.context, step.result) + (step.resultUnit.endsWith('_PER_HOUR') ? ' в час' : '');
}
function verify(task, text) {
  const expected = model(task);
  assert.deepEqual(task.solutionSteps, expected);
  assert.equal(task.answer, expected.at(-1).result);
  assert.equal(task.answerUnit, expected.at(-1).resultUnit);
  const numbers = [...text.statement.matchAll(/\d+/g)], order = roles(task, task.templateVariant);
  assert.equal(numbers.length, order.length, text.statement);
  for (const [i, [n, unit]] of order.entries()) {
    assert.equal(Number(numbers[i][0]), n, `${task.scenario}: numeric role ${i}`);
    const tail = text.statement.slice(numbers[i].index + numbers[i][0].length);
    const escaped = unit.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    assert.match(tail, new RegExp('^\\s+' + escaped + '(?=[\\s.,:;!?—]|$)'), task.scenario);
  }
  assert.equal(text.steps.length, expected.length);
  for (const [i, step] of expected.entries()) {
    const out = text.steps[i], expression = `${step.left} ${operators[step.operation]} ${step.right}`;
    assert.equal(out.expression, expression);
    assert.equal(out.result, step.result);
    assert.equal(out.resultUnit, step.resultUnit);
    assert.equal(out.unitLabel, units[step.resultUnit]);
    assert.ok(out.explanation.includes(expression + ' = ' + resultText(task, step) + '.'));
    assert.ok(text.explanation.includes(`${i + 1}. ${out.explanation}`));
  }
  assert.equal(text.answer, resultText(task, expected.at(-1)));
}

test('all 66 statements and solution descriptors match fixed audited language fixtures', () => {
  assert.equal(fixture.cases.length, 33);
  const seen = new Set();
  for (const item of fixture.cases) for (const templateVariant of [0, 1]) {
    const solutionSteps = model(item.input), last = solutionSteps.at(-1);
    const task = { ...item.input, solutionSteps, answer: last.result, answerUnit: last.resultUnit, templateVariant };
    const text = renderWordProblem(task);
    verify(task, text);
    assert.equal(text.statement, item.statements[templateVariant]);
    assert.equal(text.direction, item.guidance.direction);
    assert.equal(text.hint, item.guidance.hint);
    assert.deepEqual(text.steps.map(({ question, formula, label, reason, hint }) => ({ question, formula, label, reason, hint })), item.guidance.steps);
    seen.add(task.category + ':' + task.scenario + ':' + templateVariant);
  }
  assert.equal(seen.size, 66);
});

test('generated conditions retain exact numeric roles, units, calculations and answer grammar', () => {
  const seen = new Set(), contexts = new Set();
  for (const [name, m] of Object.entries(modules)) for (const difficulty of ['TEST', 'EASY', 'NORMAL', 'HARD']) {
    const generate = m['generate' + name[0].toUpperCase() + name.slice(1) + 'Block'];
    for (const scenario of m[name + 'Scenarios'](difficulty)) {
      const tasks = generate({ difficulty, scenario, count: Math.min(64, m[name + 'Capacity'](difficulty, scenario)) }, seeded(91));
      for (const task of tasks) for (const templateVariant of [0, 1]) {
        const input = { ...task, templateVariant };
        verify(input, renderWordProblem(input));
        seen.add(task.category + ':' + task.scenario + ':' + templateVariant);
        if (task.context) contexts.add(task.category + ':' + task.context);
      }
    }
  }
  assert.equal(seen.size, 66);
  assert.equal(contexts.size, 10); // five geometry contexts and five work contexts
});

test('all 483 language resources stay unchanged from the audited Android port', () => {
  assert.equal(Object.keys(strings).length, 483);
  const canonical = Object.fromEntries(Object.keys(strings).sort().map(k => [k, strings[k]]));
  assert.equal(createHash('sha256').update(JSON.stringify(canonical)).digest('hex'), fixture.resourcesSha256);
});

test('noun endings and singular accusatives cover every product and work context', () => {
  for (const [n, index] of [[0, 2], [1, 0], [2, 1], [4, 1], [5, 2], [11, 2], [14, 2], [21, 0], [22, 1], [25, 2], [111, 2], [121, 0]]) {
    for (const [key, words] of Object.entries(nouns)) {
      const isShopping = ['PENCIL', 'ERASER', 'NOTEBOOK', 'RULER', 'PEN', 'ALBUM'].includes(key);
      if (isShopping && n === 0) continue;
      const quantity = isShopping ? shoppingQuantity : workQuantity;
      assert.equal(quantity(key, n), n + ' ' + words[index]);
      const acc = { RULER: 'линейку', PEN: 'ручку', CRAFTS: 'поделку', PACKAGES: 'упаковку' };
      assert.equal(quantity(key, n, true), n + ' ' + (index === 0 && acc[key] ? acc[key] : words[index]));
    }
    assert.equal(workQuantity('HARVEST', n), n + ' кг яблок');
  }
});

test('independent semantic checks reject numeric swaps, unit and operation corruption', () => {
  const item = fixture.cases.find(c => c.input.scenario === 'DISTANCE');
  const solutionSteps = model(item.input), last = solutionSteps.at(-1);
  const task = { ...item.input, solutionSteps, answer: last.result, answerUnit: last.resultUnit, templateVariant: 0 };
  const text = renderWordProblem(task), numbers = text.statement.match(/\d+/g);
  assert.notEqual(numbers[0], numbers[1]);
  let index = 0;
  const swapped = text.statement.replace(/\d+/g, n => index < 2 ? numbers[1 - index++] : n);
  assert.throws(() => verify(task, { ...text, statement: swapped }), assert.AssertionError);
  assert.throws(() => verify(task, { ...text, statement: text.statement.replace('км/ч', 'км') }), assert.AssertionError);
  const corrupted = structuredClone(text); corrupted.steps[0].expression = corrupted.steps[0].expression.replace('×', '÷');
  assert.throws(() => verify(task, corrupted), assert.AssertionError);
  const explanation = structuredClone(text); explanation.steps[0].explanation = explanation.steps[0].explanation.replace(' = ', ' ≠ ');
  assert.throws(() => verify(task, explanation), assert.AssertionError);
});

test('exact payments and completed work explain zero with correct money and harvest units', () => {
  const cases = [
    [{ category: 'SHOPPING', difficulty: 'EASY', scenario: 'CHANGE', data: { line: { product: 'RULER', price: 150, quantity: 1 }, paid: 150 } }, /Сдача равна нулю/, '0 ₸'],
    [{ category: 'SHOPPING', difficulty: 'HARD', scenario: 'REMAINDER', data: { basket: { first: { product: 'PEN', price: 90, quantity: 3 }, second: { product: 'ERASER', price: 50, quantity: 1 } }, budget: 320 } }, /Денег не осталось/, '0 ₸'],
    [{ category: 'WORK', difficulty: 'HARD', scenario: 'REMAINING', context: 'HARVEST', data: { work: { productivity: { first: 13, second: 17, context: 'HARVEST' }, hours: 3 }, totalVolume: 90 } }, /Остаток равен нулю/, '0 кг яблок'],
  ];
  for (const [input, explanation, answer] of cases) for (const templateVariant of [0, 1]) {
    const solutionSteps = model(input), last = solutionSteps.at(-1);
    const task = { ...input, solutionSteps, answer: last.result, answerUnit: last.resultUnit, templateVariant };
    const text = renderWordProblem(task);
    verify(task, text);
    assert.equal(text.answer, answer);
    assert.match(text.steps.at(-1).reason, explanation);
  }
});
