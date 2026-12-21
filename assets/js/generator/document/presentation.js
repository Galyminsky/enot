import { renderWordProblemEn } from '../i18n/en/index.js';
import { renderWordProblem } from '../i18n/ru/index.js';
import { freeze, normalizeSettings, fields } from './contracts.js';
import { requireDocument } from './validation.js';
import { calculate, evaluate } from './snapshot.js';

export const PRESENTATION_VERSION = 'document-ru-v1';
const signs = { addition: '+', subtraction: '−', multiplication: '×', division: '÷' };
const fraction = f => `${f.numerator}/${f.denominator}`;
const fractionAnswer = a => typeof a !== 'object' ? String(a) : 'wholePart' in a ? `${a.wholePart} ${fraction(a.fractionalPart)}` : fraction(a);
export function formatExpression(n) {
  if (n.kind === 'number') return String(n.value);
  if (n.kind === 'variable') return 'x';
  if (n.kind === 'group') return `(${formatExpression(n.expression)})`;
  // Explicit parentheses preserve semantics even for noncanonical historical ASTs.
  const term = child => child.kind === 'binary' ? `(${formatExpression(child)})` : formatExpression(child);
  return `${term(n.left)} ${signs[n.operation]} ${term(n.right)}`;
}
function hasVariable(n) { return n.kind === 'variable' || (n.kind === 'group' ? hasVariable(n.expression) : n.kind === 'binary' && (hasVariable(n.left) || hasVariable(n.right))); }
function equationSteps(m) {
  const variableOnLeft = hasVariable(m.left), knownSide = variableOnLeft ? m.right : m.left;
  let node = variableOnLeft ? m.left : m.right;
  let target = evaluate(knownSide, m.answer);
  const steps = [];
  while (node.kind === 'group') node = node.expression;
  if (node.kind === 'variable') return [{ expression: `x = ${formatExpression(knownSide)} = ${target}` }];
  while (node.kind !== 'variable') {
    if (node.kind === 'group') { node = node.expression; continue; }
    const left = hasVariable(node.left), known = evaluate(left ? node.right : node.left, m.answer);
    let operation, a, b;
    if (node.operation === 'addition') { operation = 'subtraction'; a = target; b = known; }
    else if (node.operation === 'subtraction') { operation = left ? 'addition' : 'subtraction'; a = left ? target : known; b = left ? known : target; }
    else if (node.operation === 'multiplication') { operation = 'division'; a = target; b = known; }
    else { operation = left ? 'multiplication' : 'division'; a = left ? target : known; b = left ? known : target; }
    node = left ? node.left : node.right;
    target = calculate(operation, a, b);
    steps.push({ expression: `${formatExpression(node)} = ${a} ${signs[operation]} ${b} = ${target}` });
  }
  return steps;
}
function numeric(m) {
  const symbol = signs[m.operation], missing = m.unknownPosition === 'second-operand';
  const statement = `${m.firstOperand} ${symbol} ${missing ? '□' : m.secondOperand} = ${missing ? m.result : '□'}`;
  const inverse = { addition: [m.result, '−', m.firstOperand], subtraction: [m.firstOperand, '−', m.result], multiplication: [m.result, '÷', m.firstOperand], division: [m.firstOperand, '÷', m.result] };
  const [a, op, b] = missing ? inverse[m.operation] : [m.firstOperand, symbol, m.secondOperand];
  return { statement, answer: String(m.answer), steps: [{ expression: `${a} ${op} ${b} = ${m.answer}` }] };
}
function fractions(m, locale) {
  const en = locale === "en";
  const answer = fractionAnswer(m.answer);
  switch (m.type) {
    case 'identify-fraction': return { statement: (en ? `Write the fraction: ${m.shadedParts} of ${m.totalParts} equal parts are shaded.` : `Запиши дробь: закрашено ${m.shadedParts} из ${m.totalParts} равных частей.`), diagram: { totalParts: m.totalParts, shadedParts: m.shadedParts }, answer, steps: [{ expression: `${m.shadedParts}/${m.totalParts}`, explanation: (en ? 'The numerator counts shaded parts; the denominator counts all equal parts.' : 'В числителе — закрашенные части, в знаменателе — все равные части.') }] };
    case 'numerator': case 'denominator': return { statement: (en ? `Write the ${m.type} of the fraction ${fraction(m.source)}.` : `Назови ${m.type === 'numerator' ? 'числитель' : 'знаменатель'} дроби ${fraction(m.source)}.`), answer, steps: [{ expression: answer, explanation: m.type === 'numerator' ? (en ? 'The numerator is above the fraction bar.' : 'Числитель записан над чертой дроби.') : (en ? 'The denominator is below the fraction bar.' : 'Знаменатель записан под чертой дроби.') }] };
    case 'reduce': return { statement: (en ? `Simplify the fraction ${fraction(m.source)}.` : `Сократи дробь ${fraction(m.source)}.`), answer, steps: [{ expression: `${fraction(m.source)} = ${answer}`, explanation: (en ? `Divide the numerator and denominator by ${m.source.numerator / m.answer.numerator}.` : `Раздели числитель и знаменатель на ${m.source.numerator / m.answer.numerator}.`) }] };
    case 'to-mixed-number': {
      const remainder = m.source.numerator % m.source.denominator;
      return { statement: (en ? `Convert ${fraction(m.source)} to a mixed number.` : `Выдели целую часть из ${fraction(m.source)}.`), answer, steps: [{ expression: `${m.source.numerator} = ${m.source.denominator} × ${m.answer.wholePart} + ${remainder}` }, { expression: `${m.answer.wholePart} ${remainder}/${m.source.denominator} = ${answer}` }] };
    }
    case 'compare': {
      const a = BigInt(m.left.numerator) * BigInt(m.right.denominator), b = BigInt(m.right.numerator) * BigInt(m.left.denominator);
      return { statement: `${fraction(m.left)} ? ${fraction(m.right)}`, answer, steps: [{ expression: `${m.left.numerator} × ${m.right.denominator} = ${a}; ${m.right.numerator} × ${m.left.denominator} = ${b}; ${a} ${answer} ${b}` }] };
    }
    default: {
      const a = BigInt(m.left.numerator) * BigInt(m.right.denominator), b = BigInt(m.right.numerator) * BigInt(m.left.denominator);
      const denominator = BigInt(m.left.denominator) * BigInt(m.right.denominator), op = m.type === 'addition' ? '+' : '−';
      const numerator = m.type === 'addition' ? a + b : a - b;
      return { statement: `${fraction(m.left)} ${op} ${fraction(m.right)} = □`, answer, steps: [{ expression: `(${a} ${op} ${b})/${denominator} = ${numerator}/${denominator} = ${answer}` }] };
    }
  }
}
function content(type, m, locale) {
  if (type === 'arithmetic') return numeric(m);
  if (type === 'fractions') return fractions(m, locale);
  if (type === 'equations') return { statement: `${formatExpression(m.left)} = ${formatExpression(m.right)}`, answer: `x = ${m.answer}`, steps: equationSteps(m) };
  if (type === 'comparison') {
    const side = s => s.kind === 'number' ? String(s.value) : `${s.firstOperand} ${signs[s.operation]} ${s.secondOperand}`;
    return { statement: `${side(m.left)} ? ${side(m.right)}`, answer: m.answer, steps: [{ expression: `${side(m.left)} = ${m.left.value}; ${side(m.right)} = ${m.right.value}; ${m.left.value} ${m.answer} ${m.right.value}` }] };
  }
  const word = locale === "en" ? renderWordProblemEn(m) : renderWordProblem(m);
  return { statement: word.statement, direction: word.direction, hint: word.hint, answer: word.answer, steps: word.steps };
}
/** Pure plain-text projection. Worksheet mode deliberately omits answers/solution hints.
 * Mode/color overrides never mutate the document or regenerate its tasks.
 */
export function projectionProfile(document, overrides = {}) {
  requireDocument(document); fields(overrides, [], ['locale', 'mode', 'colorMode', 'page', 'style']);
  return { ...normalizeSettings(overrides, document.settings), presentationVersion: (overrides.locale ?? document.settings.locale) === "en" ? "document-en-v1" : PRESENTATION_VERSION };
}
export function createProjection(document, overrides = {}) {
  const profile = projectionProfile(document, overrides), settings = profile;
  let number = 0;
  return freeze({ source: { documentId: document.id, documentRevision: document.revision },
    profile,
    blocks: document.blocks.map(b => ({ id: b.id, type: b.type, tasks: b.tasks.map(t => {
      const view = content(b.type, t.math, settings.locale);
      const out = { id: t.id, number: ++number, statement: view.statement };
      if (view.diagram) out.diagram = view.diagram;
      if (settings.mode !== 'worksheet') out.answer = view.answer;
      if (settings.mode === 'solutions') {
        out.steps = view.steps;
        if (view.direction) out.direction = view.direction;
        if (view.hint) out.hint = view.hint;
      }
      return out;
    }) })) });
}
