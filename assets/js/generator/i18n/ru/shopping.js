import { t, template, formIndex, capitalize, finish } from './common.js';

const productKey = product => 'shopping_' + product.toLowerCase() + '_';
const noun = (product, form) => t(productKey(product) + ['one', 'few', 'many'][form]);
const plural = product => t(productKey(product) + 'plural');
const single = product => t(productKey(product) + 'single');

export function shoppingQuantity(product, count, accusative = false) {
  if (!Number.isSafeInteger(count) || count <= 0) throw new RangeError('Invalid shopping quantity');
  const form = formIndex(count);
  const word = accusative && form === 0 && ['RULER', 'PEN'].includes(product)
    ? t(productKey(product) + 'acc_one') : noun(product, form);
  return count + ' ' + word;
}
function description(line) {
  return t(line.quantity === 1 ? 'shopping_line_single' : 'shopping_line',
    shoppingQuantity(line.product, line.quantity, true), line.price);
}
function costExpression(line) { return line.quantity === 1 ? String(line.price) : line.price + ' × ' + line.quantity; }
function costAlgorithm(line) { return t('shopping_a_cost', noun(line.product, 2), line.price, line.quantity); }
function basketAlgorithm(first, second) {
  return [...[first, second].filter(l => l.quantity > 1).map(costAlgorithm),
    t('shopping_a_total', costExpression(first), costExpression(second))];
}

export function renderShopping(task) {
  const d = task.data;
  let name, args, direction, algorithm;
  const kinds = [];
  const cost = line => { if (line.quantity > 1) kinds.push(['cost', line.product]); };
  const basket = (first, second) => { cost(first); cost(second); kinds.push(['total']); };
  switch (task.scenario) {
    case 'COST':
      name = 'cost'; args = [shoppingQuantity(d.line.product, d.line.quantity, true), d.line.price];
      kinds.push(['cost', d.line.product]); direction = t('shopping_d_cost', noun(d.line.product, 2)); algorithm = costAlgorithm(d.line); break;
    case 'PRICE':
      name = 'price'; args = [shoppingQuantity(d.product, d.quantity, true), d.cost, single(d.product)];
      kinds.push(['price', d.product]); direction = t('shopping_d_price', plural(d.product));
      algorithm = t('shopping_a_price', noun(d.product, 1), d.cost, d.quantity); break;
    case 'QUANTITY':
      name = 'count'; args = [capitalize(single(d.product)), d.price, d.cost, noun(d.product, 2), plural(d.product)];
      kinds.push(['count', d.product]); direction = t('shopping_d_count', noun(d.product, 2));
      algorithm = t('shopping_a_count', noun(d.product, 2), d.cost, d.price); break;
    case 'TOTAL':
      name = 'total'; args = [description(d.first), description(d.second)]; basket(d.first, d.second);
      direction = t('shopping_d_total'); algorithm = basketAlgorithm(d.first, d.second).join('\n'); break;
    case 'CHANGE':
      name = 'change'; args = [description(d.line), d.paid]; cost(d.line); kinds.push(['change']);
      direction = t(d.line.quantity === 1 ? 'shopping_d_change_single' : 'shopping_d_change');
      algorithm = [...(d.line.quantity > 1 ? [costAlgorithm(d.line)] : []), t('shopping_a_change', d.paid, costExpression(d.line))].join('\n'); break;
    case 'REMAINDER': {
      name = 'remainder'; const { first, second } = d.basket;
      args = [d.budget, description(first), description(second)]; basket(first, second); kinds.push(['remainder']);
      direction = t('shopping_d_remainder');
      algorithm = [...basketAlgorithm(first, second), t('shopping_a_remainder', d.budget, costExpression(first), costExpression(second))].join('\n'); break;
    }
    default: throw new RangeError('Unknown shopping scenario');
  }
  const descriptors = kinds.map(([kind, product], index) => {
    const questionArgs = product ? [kind === 'cost' ? plural(product) : kind === 'price' ? single(product) : noun(product, 2)] : [];
    const labelArgs = product ? [noun(product, kind === 'price' ? 1 : 2)] : [];
    const hint = t('shopping_hint_' + kind, ...(product ? [plural(product)] : []));
    const reason = task.solutionSteps[index].result === 0 && ['change', 'remainder'].includes(kind) ? t('shopping_zero_' + kind, hint) : hint;
    return { question: t('shopping_question_' + kind, ...questionArgs), formula: t('shopping_formula_' + kind),
      label: t('shopping_label_' + kind, ...labelArgs), hint, reason };
  });
  return finish(task, template('shopping_' + name, task.templateVariant, ...args), direction, algorithm, descriptors);
}
