import { renderMovement } from './movement.js';
import { renderGeometry } from './geometry.js';
import { renderShopping } from './shopping.js';
import { renderWork } from './work.js';

const renderers = Object.freeze({ MOVEMENT: renderMovement, GEOMETRY: renderGeometry, SHOPPING: renderShopping, WORK: renderWork });

/** Russian presentation of an already-generated word problem. */
export function renderWordProblem(task) {
  if (!task || !Object.hasOwn(renderers, task.category)) throw new RangeError('Unknown word problem category');
  if (task.templateVariant !== 0 && task.templateVariant !== 1) throw new RangeError('Unknown template variant');
  return renderers[task.category](task);
}
