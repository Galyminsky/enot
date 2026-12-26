import { arithmeticCapacity, generateArithmeticBlock } from '../core/arithmetic.js';
import { comparisonCapacity, generateComparisonBlock, MAX_COMPARISON_BLOCK_SIZE } from '../core/comparison.js';
import { fractionCapacity, generateFractionBlock } from '../core/fractions.js';
import { equationCapacity, generateEquationBlock, MAX_ADVANCED_EQUATION_BLOCK_SIZE } from '../core/equations.js';
import { movementCapacity, generateMovementBlock } from '../core/word-problems/movement.js';
import { geometryCapacity, generateGeometryBlock } from '../core/word-problems/geometry.js';
import { shoppingCapacity, generateShoppingBlock } from '../core/word-problems/shopping.js';
import { workCapacity, generateWorkBlock } from '../core/word-problems/work.js';
import { DocumentError, fields, text, integer, requireValue, random, LIMITS } from './contracts.js';

const adapters = {
  arithmetic: [generateArithmeticBlock, p => arithmeticCapacity(p.operation, p.difficulty), ['operation', 'format']],
  comparison: [(p, rng) => generateComparisonBlock(p, rng, { progressive: true }), p => Math.min(comparisonCapacity(p.difficulty), MAX_COMPARISON_BLOCK_SIZE), []],
  fractions: [generateFractionBlock, p => fractionCapacity(p.difficulty, p.type), ['type']],
  equations: [generateEquationBlock, p => equationCapacity(p.difficulty, p.template) ?? MAX_ADVANCED_EQUATION_BLOCK_SIZE, ['template']],
  movement: [generateMovementBlock, p => movementCapacity(p.difficulty, p.scenario), ['scenario']],
  geometry: [generateGeometryBlock, p => geometryCapacity(p.difficulty, p.scenario), ['scenario']],
  shopping: [generateShoppingBlock, p => shoppingCapacity(p.difficulty, p.scenario), ['scenario']],
  work: [generateWorkBlock, p => workCapacity(p.difficulty, p.scenario), ['scenario']],
};
export const BLOCK_TYPES = Object.freeze(Object.keys(adapters));
export function normalizeParams(type, value, current = true) {
  try { return parseParams(type, value, current); }
  catch (cause) {
    if (!current || cause.code === 'INVALID_PARAMS') throw cause;
    throw new DocumentError('INVALID_PARAMS', '/params', cause);
  }
}
function parseParams(type, value, current) {
  requireValue(typeof type === 'string' && Object.hasOwn(adapters, type), 'INVALID_PARAMS', '/type');
  const selectors = adapters[type][2];
  fields(value, ['difficulty', 'count'], selectors, '/params');
  const p = { difficulty: text(value.difficulty), count: integer(value.count, 1, LIMITS.tasks) };
  for (const key of selectors) p[key] = text(value[key] ?? (key === 'operation' || key === 'format' ? '' : 'mixed'));
  if (current) {
    try { requireValue(p.count <= adapters[type][1](p), 'INVALID_PARAMS', '/params/count'); }
    catch (cause) { throw new DocumentError('INVALID_PARAMS', '/params', cause); }
    // arithmeticCapacity does not validate the display format.
    if (type === 'arithmetic') requireValue(['result', 'missing-operand', 'mixed'].includes(p.format), 'INVALID_PARAMS', '/params/format');
  }
  return p;
}
export function generateMath(type, params, seed) {
  try {
    const tasks = adapters[type][0](params, random(seed));
    requireValue(tasks.length === params.count, 'GENERATION_FAILED');
    return structuredClone(tasks); // detach from core ownership before freezing
  } catch (cause) { throw new DocumentError('GENERATION_FAILED', '/blocks/' + type, cause); }
}
