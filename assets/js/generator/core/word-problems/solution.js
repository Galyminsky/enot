import { exactDivide } from '../math-utils.js';

const MAX_INT = 2147483647;
const UNITS = ['KILOMETERS', 'KILOMETERS_PER_HOUR', 'HOURS', 'TENGE', 'PIECES', 'PIECES_PER_HOUR', 'KILOGRAMS', 'KILOGRAMS_PER_HOUR', 'METERS', 'CENTIMETERS', 'SQUARE_METERS', 'SQUARE_CENTIMETERS'];

/** The positive integer arithmetic contract of ZadachEnot's SolutionStep. */
export function solutionStep(operation, left, right, resultUnit, { allowZero = false } = {}) {
  if (![left, right].every(n => Number.isInteger(n) && n > 0 && n <= MAX_INT)) throw new RangeError('Invalid solution operands');
  if (!UNITS.includes(resultUnit)) throw new RangeError('Unknown answer unit');
  let result;
  switch (operation) {
    case 'addition': result = left + right; break;
    case 'subtraction': result = left - right; break;
    case 'multiplication': result = left * right; break;
    case 'division': result = exactDivide(left, right); break;
    default: throw new RangeError('Unknown solution operation');
  }
  if (!Number.isInteger(result) || result > MAX_INT || result < 0 || (result === 0 && !(operation === 'subtraction' && allowZero))) throw new RangeError('Invalid solution result');
  return { operation, left, right, result, resultUnit };
}

/** Same mathematical identity as Android TrainingSession.mathematicalKey. */
export function solutionKey(steps) {
  return steps.map(({ operation, left, right, resultUnit }) => {
    const operands = operation === 'addition' || operation === 'multiplication' ? [Math.min(left, right), Math.max(left, right)] : [left, right];
    return `${operation}:${resultUnit}:${operands.join(',')}`;
  }).join('|');
}
