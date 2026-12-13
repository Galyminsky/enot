/** Validate persisted mathematics, not current generator probabilities/ranges.
 * No regeneration or core-version gate: an engine update cannot rewrite a draft.
 */
import { fields, integer, text, requireValue, equal } from './contracts.js';
const ops = ['addition', 'subtraction', 'multiplication', 'division'];
const products = ['PENCIL', 'ERASER', 'NOTEBOOK', 'RULER', 'PEN', 'ALBUM'];
const workContexts = ['DETAILS', 'HARVEST', 'TREES', 'CRAFTS', 'PACKAGES'];
const geometryContexts = ['ROOM', 'PLOT', 'FLOWERBED', 'PAPER', 'FENCE'];
const actors = ['PEDESTRIAN', 'CYCLIST', 'BUS', 'CAR', 'TRAIN'];
const ok = v => requireValue(v, 'INVALID_MATH', '/math');
const natural = n => integer(n, 1);
const choose = (v, choices) => { ok(choices.includes(v)); return v; };
export function calculate(operation, left, right) {
  integer(left); integer(right); choose(operation, ops);
  const a = BigInt(left), b = BigInt(right);
  if (operation === 'division') ok(b !== 0n && a % b === 0n);
  const value = operation === 'addition' ? a + b : operation === 'subtraction' ? a - b : operation === 'multiplication' ? a * b : a / b;
  ok(value >= 0n && value <= BigInt(Number.MAX_SAFE_INTEGER));
  return Number(value);
}
function gcd(a, b) { while (b) [a, b] = [b, a % b]; return a; }
function fraction(f) {
  fields(f, ['numerator', 'denominator']); natural(f.numerator); natural(f.denominator); return f;
}
function reducedKey(f) {
  const g = gcd(BigInt(f.numerator), BigInt(f.denominator));
  return `${BigInt(f.numerator) / g}/${BigInt(f.denominator) / g}`;
}
const equivalent = (a, b) => BigInt(a.numerator) * BigInt(b.denominator) === BigInt(b.numerator) * BigInt(a.denominator);
function nodeKey(node) {
  if (node.kind === 'number') return 'n' + node.value;
  if (node.kind === 'variable') return 'x';
  if (node.kind === 'group') return nodeKey(node.expression);
  const parts = [nodeKey(node.left), nodeKey(node.right)];
  if (['addition', 'multiplication'].includes(node.operation)) parts.sort();
  return node.operation + '(' + parts.join(',') + ')';
}
export function evaluate(node, x) {
  if (node.kind === 'number') return node.value;
  if (node.kind === 'variable') return x;
  if (node.kind === 'group') return evaluate(node.expression, x);
  return calculate(node.operation, evaluate(node.left, x), evaluate(node.right, x));
}
// With a single variable occurrence, the numerator/denominator are linear.
function polynomial(node) {
  if (node.kind === 'number') return [[BigInt(node.value), 0n], [1n, 0n]];
  if (node.kind === 'variable') return [[0n, 1n], [1n, 0n]];
  if (node.kind === 'group') return polynomial(node.expression);
  const [a, b] = polynomial(node.left), [c, d] = polynomial(node.right);
  const mul = (p, q) => { ok(p[1] * q[1] === 0n); return [p[0] * q[0], p[0] * q[1] + p[1] * q[0]]; };
  const add = (p, q, sign) => [p[0] + sign * q[0], p[1] + sign * q[1]];
  if (node.operation === 'addition' || node.operation === 'subtraction') return [add(mul(a, d), mul(c, b), node.operation === 'addition' ? 1n : -1n), mul(b, d)];
  return node.operation === 'multiplication' ? [mul(a, c), mul(b, d)] : [mul(a, d), mul(b, c)];
}
function ast(node, depth = 0) {
  ok(depth <= 10);
  switch (node?.kind) {
    case 'number': fields(node, ['kind', 'value']); integer(node.value); return 0;
    case 'variable': fields(node, ['kind']); return 1;
    case 'group': fields(node, ['kind', 'expression']); return ast(node.expression, depth + 1);
    case 'binary': fields(node, ['kind', 'operation', 'left', 'right']); choose(node.operation, ops); return ast(node.left, depth + 1) + ast(node.right, depth + 1);
    default: ok(false);
  }
}
function side(s) {
  if (s.kind === 'number') { fields(s, ['kind', 'value']); integer(s.value); return 'N:' + s.value; }
  fields(s, ['kind', 'operation', 'firstOperand', 'secondOperand', 'value', 'complex']);
  ok(s.kind === 'expression' && typeof s.complex === 'boolean');
  ok(calculate(s.operation, s.firstOperand, s.secondOperand) === s.value);
  const p = [s.firstOperand, s.secondOperand]; if (['addition', 'multiplication'].includes(s.operation)) p.sort((a, b) => a - b);
  return s.operation + ':' + p.join(',');
}

function wordSteps(m) {
  const d = m.data, steps = [];
  const s = (operation, left, right, resultUnit) => {
    natural(left); natural(right);
    const result = calculate(operation, left, right);
    steps.push({ operation, left, right, result, resultUnit }); return result;
  };
  const data = (obj, keys, context = false) => {
    fields(obj, context ? [...keys, 'context'] : keys);
    if (context) ok(obj.context === m.context);
    for (const k of keys) if (typeof obj[k] === 'number') natural(obj[k]);
    return obj;
  };
  if (m.category === 'MOVEMENT') {
    choose(m.firstObject, actors);
    const basic = ['DISTANCE', 'SPEED', 'TIME'].includes(m.scenario);
    ok(basic ? m.secondObject === null : m.secondObject === m.firstObject);
    if (!basic) choose(m.firstObject, ['BUS', 'CAR']); // v1 pair wording supports these actors
    const km = 'KILOMETERS', v = 'KILOMETERS_PER_HOUR', h = 'HOURS';
    switch (m.scenario) {
      case 'DISTANCE': data(d, ['speedKmPerHour', 'timeHours']); s('multiplication', d.speedKmPerHour, d.timeHours, km); break;
      case 'SPEED': data(d, ['distanceKm', 'timeHours']); s('division', d.distanceKm, d.timeHours, v); break;
      case 'TIME': data(d, ['distanceKm', 'speedKmPerHour']); s('division', d.distanceKm, d.speedKmPerHour, h); break;
      case 'MEETING': case 'OPPOSITE_DIRECTIONS':
        data(d, ['firstSpeedKmPerHour', 'secondSpeedKmPerHour', 'timeHours']);
        s('multiplication', s('addition', d.firstSpeedKmPerHour, d.secondSpeedKmPerHour, v), d.timeHours, km); break;
      case 'CATCH_UP': {
        data(d, ['initialGapKm', 'leaderSpeedKmPerHour', 'pursuerSpeedKmPerHour']);
        const delta = s('subtraction', d.pursuerSpeedKmPerHour, d.leaderSpeedKmPerHour, v); natural(delta);
        s('division', d.initialGapKm, delta, h); break;
      }
      default: ok(false);
    }
  } else if (m.category === 'GEOMETRY') {
    choose(m.context, geometryContexts);
    const length = m.context === 'PAPER' ? 'CENTIMETERS' : 'METERS', area = m.context === 'PAPER' ? 'SQUARE_CENTIMETERS' : 'SQUARE_METERS';
    const mul = (a, b, u = length) => s('multiplication', a, b, u), add = (a, b) => s('addition', a, b, length);
    const sub = (a, b, u = length) => s('subtraction', a, b, u), div = (a, b) => s('division', a, b, length);
    switch (m.scenario) {
      case 'SQUARE_PERIMETER': data(d, ['side'], true); mul(d.side, 4); break;
      case 'SQUARE_AREA': data(d, ['side'], true); mul(d.side, d.side, area); break;
      case 'RECTANGLE_AREA': data(d, ['first', 'second'], true); mul(d.first, d.second, area); break;
      case 'RECTANGLE_PERIMETER': data(d, ['first', 'second'], true); mul(add(d.first, d.second), 2); break;
      case 'RECTANGLE_SIDE_BY_AREA': data(d, ['area', 'knownSide'], true); div(d.area, d.knownSide); break;
      case 'SQUARE_SIDE_BY_PERIMETER': data(d, ['perimeter'], true); div(d.perimeter, 4); break;
      case 'RECTANGLE_SIDE_BY_PERIMETER': data(d, ['perimeter', 'knownSide'], true); sub(div(d.perimeter, 2), d.knownSide); break;
      case 'SQUARE_AREA_FROM_PERIMETER': { data(d, ['square']); data(d.square, ['perimeter'], true); const a = div(d.square.perimeter, 4); mul(a, a, area); break; }
      case 'RECTANGLE_AREA_FROM_PERIMETER': { data(d, ['rectangle']); const r = data(d.rectangle, ['perimeter', 'knownSide'], true); mul(r.knownSide, sub(div(r.perimeter, 2), r.knownSide), area); break; }
      case 'RECTANGLE_PERIMETER_FROM_AREA': { data(d, ['rectangle']); const r = data(d.rectangle, ['area', 'knownSide'], true); mul(add(r.knownSide, div(r.area, r.knownSide)), 2); break; }
      case 'ENLARGED_SQUARE_AREA': { data(d, ['side', 'increase'], true); const a = add(d.side, d.increase); mul(a, a, area); break; }
      case 'REDUCED_RECTANGLE_PERIMETER': data(d, ['first', 'second', 'decrease'], true); ok(d.first > d.decrease); mul(add(sub(d.first, d.decrease), d.second), 2); break;
      case 'COMPARE_RECTANGLE_AREAS': data(d, ['first', 'second']); data(d.first, ['first', 'second'], true); data(d.second, ['first', 'second'], true); natural(sub(mul(d.first.first, d.first.second, area), mul(d.second.first, d.second.second, area), area)); break;
      case 'RECTANGLE_AREA_INCREASE': { data(d, ['rectangle', 'increase']); const r = data(d.rectangle, ['first', 'second'], true); const original = mul(r.first, r.second, area); sub(mul(add(r.first, d.increase), r.second, area), original, area); break; }
      default: ok(false);
    }
  } else if (m.category === 'SHOPPING') {
    const line = l => { data(l, ['product', 'price', 'quantity']); choose(l.product, products); return l; };
    const cost = l => { line(l); return l.quantity === 1 ? l.price : s('multiplication', l.price, l.quantity, 'TENGE'); };
    const basket = b => { data(b, ['first', 'second']); ok(b.first.product !== b.second.product); ok(b.second.quantity === 1); return s('addition', cost(b.first), cost(b.second), 'TENGE'); };
    switch (m.scenario) {
      case 'COST': data(d, ['line']); line(d.line); s('multiplication', d.line.price, d.line.quantity, 'TENGE'); break;
      case 'PRICE': data(d, ['product', 'cost', 'quantity']); choose(d.product, products); s('division', d.cost, d.quantity, 'TENGE'); break;
      case 'QUANTITY': data(d, ['product', 'cost', 'price']); choose(d.product, products); s('division', d.cost, d.price, 'PIECES'); break;
      case 'TOTAL': basket(d); break;
      case 'CHANGE': data(d, ['line', 'paid']); s('subtraction', d.paid, cost(d.line), 'TENGE'); break;
      case 'REMAINDER': data(d, ['basket', 'budget']); s('subtraction', d.budget, basket(d.basket), 'TENGE'); break;
      default: ok(false);
    }
  } else if (m.category === 'WORK') {
    choose(m.context, workContexts);
    const volume = m.context === 'HARVEST' ? 'KILOGRAMS' : 'PIECES', rate = m.context === 'HARVEST' ? 'KILOGRAMS_PER_HOUR' : 'PIECES_PER_HOUR';
    const joint = p => { data(p, ['first', 'second'], true); return s('addition', p.first, p.second, rate); };
    const work = w => { data(w, ['productivity', 'hours']); return s('multiplication', joint(w.productivity), w.hours, volume); };
    switch (m.scenario) {
      case 'VOLUME': data(d, ['productivity', 'hours'], true); s('multiplication', d.productivity, d.hours, volume); break;
      case 'PRODUCTIVITY': data(d, ['volume', 'hours'], true); s('division', d.volume, d.hours, rate); break;
      case 'TIME': data(d, ['volume', 'productivity'], true); s('division', d.volume, d.productivity, 'HOURS'); break;
      case 'JOINT_PRODUCTIVITY': joint(d); break;
      case 'JOINT_WORK': work(d); break;
      case 'JOINT_TIME': { data(d, ['productivity', 'volume']); const r = joint(d.productivity); s('division', d.volume, r, 'HOURS'); break; }
      case 'REMAINING': data(d, ['work', 'totalVolume']); s('subtraction', d.totalVolume, work(d.work), volume); break;
      default: ok(false);
    }
  } else ok(false);
  if (m.category === 'GEOMETRY') ok(steps.every(s => s.result > 0));
  return steps;
}

export function validateMath(type, m, params) {
  ok(m.difficulty === params.difficulty);
  if (type === 'arithmetic') {
    fields(m, ['operation', 'difficulty', 'firstOperand', 'secondOperand', 'result', 'unknownPosition', 'answer']);
    ok(m.operation === params.operation); choose(m.unknownPosition, ['result', 'second-operand']);
    choose(params.format, ['mixed', 'result', 'missing-operand']);
    ok(params.format === 'mixed' || m.unknownPosition === (params.format === 'result' ? 'result' : 'second-operand'));
    ok(calculate(m.operation, m.firstOperand, m.secondOperand) === m.result);
    ok(m.answer === (m.unknownPosition === 'result' ? m.result : m.secondOperand));
    if (m.unknownPosition === 'second-operand' && ['multiplication', 'division'].includes(m.operation)) natural(m.firstOperand);
    return m.operation + ':' + (['addition', 'multiplication'].includes(m.operation) ? [m.firstOperand, m.secondOperand].sort((a, b) => a - b) : [m.firstOperand, m.secondOperand]).join(',');
  }
  if (type === 'comparison') {
    fields(m, ['difficulty', 'left', 'right', 'answer']); const a = side(m.left), b = side(m.right);
    ok(m.answer === (m.left.value < m.right.value ? '<' : m.left.value > m.right.value ? '>' : '='));
    return [a, b].sort().join('|');
  }
  if (type === 'equations') {
    fields(m, ['difficulty', 'template', 'left', 'right', 'answer']); text(m.template); integer(m.answer);
    ok(params.template === 'mixed' || m.template === params.template);
    ok(ast(m.left) + ast(m.right) === 1 && evaluate(m.left, m.answer) === evaluate(m.right, m.answer));
    const [a, b] = polynomial(m.left), [c, d] = polynomial(m.right);
    const constant = a[0] * d[0] - c[0] * b[0], coefficient = a[0] * d[1] + a[1] * d[0] - c[0] * b[1] - c[1] * b[0];
    ok(coefficient !== 0n && constant + coefficient * BigInt(m.answer) === 0n);
    return [nodeKey(m.left), nodeKey(m.right)].sort().join('=');
  }
  if (type === 'fractions') {
    text(m.type); ok(params.type === 'mixed' || params.type === m.type);
    const base = ['difficulty', 'type', 'answer'];
    if (m.type === 'identify-fraction') {
      fields(m, [...base, 'totalParts', 'shadedParts']); natural(m.totalParts); natural(m.shadedParts); ok(m.shadedParts < m.totalParts);
      fraction(m.answer); ok(m.answer.numerator === m.shadedParts && m.answer.denominator === m.totalParts); return m.type + ':' + reducedKey(m.answer);
    }
    if (['numerator', 'denominator', 'reduce', 'to-mixed-number'].includes(m.type)) {
      fields(m, [...base, 'source']); fraction(m.source);
      if (['numerator', 'denominator'].includes(m.type)) { ok(m.answer === m.source[m.type]); return 'component:' + m.source.numerator + '/' + m.source.denominator; }
      if (m.type === 'reduce') { fraction(m.answer); ok(equivalent(m.source, m.answer) && gcd(BigInt(m.answer.numerator), BigInt(m.answer.denominator)) === 1n); }
      else {
        fields(m.answer, ['wholePart', 'fractionalPart']); natural(m.answer.wholePart); fraction(m.answer.fractionalPart);
        const f = m.answer.fractionalPart; ok(f.numerator < f.denominator && gcd(BigInt(f.numerator), BigInt(f.denominator)) === 1n);
        ok(BigInt(m.source.numerator) * BigInt(f.denominator) === BigInt(m.source.denominator) * (BigInt(m.answer.wholePart) * BigInt(f.denominator) + BigInt(f.numerator)));
      }
      return m.type + ':' + reducedKey(m.source);
    }
    choose(m.type, ['addition', 'subtraction', 'compare']); fields(m, [...base, 'left', 'right']); fraction(m.left); fraction(m.right);
    const a = BigInt(m.left.numerator) * BigInt(m.right.denominator), b = BigInt(m.right.numerator) * BigInt(m.left.denominator);
    if (m.type === 'compare') ok(m.answer === (a < b ? '<' : a > b ? '>' : '='));
    else {
      fraction(m.answer); const n = m.type === 'addition' ? a + b : a - b;
      ok(n > 0n && n * BigInt(m.answer.denominator) === BigInt(m.answer.numerator) * BigInt(m.left.denominator) * BigInt(m.right.denominator));
      ok(gcd(BigInt(m.answer.numerator), BigInt(m.answer.denominator)) === 1n);
    }
    const keys = [reducedKey(m.left), reducedKey(m.right)]; if (m.type !== 'subtraction') keys.sort();
    return m.type + ':' + keys.join('|');
  }
  const base = ['category', 'difficulty', 'scenario', 'data', 'solutionSteps', 'answer', 'answerUnit', 'templateVariant'];
  fields(m, type === 'movement' ? [...base, 'firstObject', 'secondObject'] : type === 'shopping' ? base : [...base, 'context']);
  ok(m.category === type.toUpperCase() && [0, 1].includes(m.templateVariant));
  ok(params.scenario === 'mixed' || m.scenario === params.scenario);
  const expected = wordSteps(m); ok(expected.length > 0 && equal(expected, m.solutionSteps));
  ok(m.answer === expected.at(-1).result && m.answerUnit === expected.at(-1).resultUnit);
  return expected.map(s => s.operation + ':' + s.resultUnit + ':' + (['addition', 'multiplication'].includes(s.operation) ? [s.left, s.right].sort((a, b) => a - b) : [s.left, s.right]).join(',')).join('|');
}
