import { strings } from './strings.js';

const units = Object.freeze({
  KILOMETERS: 'км', KILOMETERS_PER_HOUR: 'км/ч', HOURS: 'ч',
  TENGE: '₸', PIECES: 'шт.', PIECES_PER_HOUR: 'шт./ч',
  KILOGRAMS: 'кг', KILOGRAMS_PER_HOUR: 'кг/ч',
  METERS: 'м', CENTIMETERS: 'см', SQUARE_METERS: 'м²', SQUARE_CENTIMETERS: 'см²',
});
const operators = Object.freeze({ addition: '+', subtraction: '−', multiplication: '×', division: '÷' });

/** Android's positional string resources, with strict argument checks. */
export function t(key, ...args) {
  if (!Object.hasOwn(strings, key)) throw new RangeError('Unknown Russian string: ' + key);
  return strings[key].replace(/%(\d+)\$([ds])/g, (_, position, type) => {
    const value = args[Number(position) - 1];
    if (type === 'd' ? !Number.isSafeInteger(value) : typeof value !== 'string') {
      throw new TypeError('Missing or invalid argument ' + position + ' for ' + key);
    }
    return String(value);
  });
}
export function formIndex(count) {
  if (!Number.isSafeInteger(count) || count < 0) throw new RangeError('Invalid quantity');
  return count % 100 >= 11 && count % 100 <= 14 ? 2 : count % 10 === 1 ? 0 : count % 10 >= 2 && count % 10 <= 4 ? 1 : 2;
}
export function hours(count) { return count + ' ' + ['час', 'часа', 'часов'][formIndex(count)]; }
export function capitalize(value) { return value[0].toUpperCase() + value.slice(1); }
export function unitLabel(unit) {
  if (!Object.hasOwn(units, unit)) throw new RangeError('Unknown answer unit: ' + unit);
  return units[unit];
}
export function measure(value, unit) { return value + ' ' + unitLabel(unit); }
export function expression(step) {
  if (!Object.hasOwn(operators, step.operation)) throw new RangeError('Unknown operation');
  return step.left + ' ' + operators[step.operation] + ' ' + step.right;
}
export function template(prefix, variant, ...args) {
  if (variant !== 0 && variant !== 1) throw new RangeError('Unknown template variant');
  return t(prefix + '_' + variant, ...args);
}
/** The renderer never generates or recalculates the mathematical task. */
export function finish(task, statement, direction, algorithm, descriptors, resultText = step => measure(step.result, step.resultUnit)) {
  if (descriptors.length !== task.solutionSteps.length || !descriptors.length) throw new RangeError('Solution descriptor count mismatch');
  const steps = task.solutionSteps.map((step, index) => {
    const { question, formula, label, reason, hint = reason } = descriptors[index];
    const calculation = expression(step) + ' = ' + resultText(step);
    return { question, formula, label, reason, hint, expression: expression(step),
      resultUnit: step.resultUnit, unitLabel: unitLabel(step.resultUnit), result: step.result,
      explanation: label + '. ' + reason + ' ' + calculation + '.' };
  });
  return { statement, direction, hint: algorithm, templateVariant: task.templateVariant,
    steps, explanation: steps.map((s, i) => (i + 1) + '. ' + s.explanation).join('\n'),
    answer: resultText(task.solutionSteps.at(-1)) };
}
