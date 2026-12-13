import { createProjection, projectionProfile } from './presentation.js';
import { freeze, fields, requireValue, equal } from './contracts.js';
import { requireDocument } from './validation.js';

function options(input) {
  fields(input, [], ['settings', 'metricsVersion', 'gapMm', 'columnGapMm', 'measureTask', 'measureHeading']);
  const metricsVersion = input.metricsVersion ?? 'default';
  requireValue(typeof metricsVersion === 'string' && metricsVersion.length > 0 && metricsVersion.length <= 100, 'INVALID_LAYOUT');
  const gapMm = input.gapMm ?? 4, columnGapMm = input.columnGapMm ?? 6;
  requireValue([gapMm, columnGapMm].every(n => Number.isFinite(n) && n >= 0), 'INVALID_LAYOUT');
  return { metricsVersion, gapMm, columnGapMm };
}
/** Pure layout with caller-supplied font measurements (millimeters). No browser/DOM
 * or renderer assumption. Tasks are indivisible; only block headers may repeat.
 */
export function paginateDocument(document, input = {}) {
  requireDocument(document); const config = options(input);
  requireValue(typeof input.measureTask === 'function', 'INVALID_LAYOUT', 'measureTask');
  requireValue(input.measureHeading === undefined || typeof input.measureHeading === 'function', 'INVALID_LAYOUT', 'measureHeading');
  const { measureTask, measureHeading } = input;
  const projection = createProjection(document, input.settings);
  const profile = freeze({ ...projection.profile, ...config });
  const { page, style } = profile;
  const widthMm = page.orientation === 'portrait' ? 210 : 297, heightMm = page.orientation === 'portrait' ? 297 : 210;
  const margin = page.marginMm, bottom = heightMm - margin;
  const columnWidth = (widthMm - 2 * margin - config.columnGapMm * (style.columns - 1)) / style.columns;
  requireValue(columnWidth > 0, 'LAYOUT_OVERFLOW');
  const pages = []; let current, column = 0, y = margin;
  const nextPage = () => { current = { index: pages.length, widthMm, heightMm, items: [] }; pages.push(current); column = 0; y = margin; };
  const nextColumn = () => { column++; y = margin; if (column === style.columns) nextPage(); };
  const x = () => margin + column * (columnWidth + config.columnGapMm);
  const height = value => { requireValue(Number.isFinite(value) && value > 0, 'INVALID_MEASUREMENT'); return value; };
  for (const block of projection.blocks) {
    const heading = measureHeading ? height(measureHeading(block, columnWidth, profile)) : 0;
    let continued = false, needsHeading = true, started = false;
    for (const task of block.tasks) {
      const measured = height(measureTask(task, columnWidth, profile));
      const headerSpace = heading ? heading + config.gapMm : 0;
      requireValue(measured + headerSpace <= heightMm - 2 * margin, 'TASK_TOO_TALL', task.id);
      if (!current) nextPage();
      const needed = measured + (needsHeading ? headerSpace : 0);
      if (y + needed > bottom) { nextColumn(); continued = started; needsHeading = true; }
      if (needsHeading && heading) {
        current.items.push({ kind: 'block-heading', blockId: block.id, continued,
          rect: { xMm: x(), yMm: y, widthMm: columnWidth, heightMm: heading } });
        y += headerSpace;
      }
      current.items.push({ kind: 'task', blockId: block.id, taskId: task.id,
        rect: { xMm: x(), yMm: y, widthMm: columnWidth, heightMm: measured } });
      y += measured + config.gapMm; needsHeading = false; started = true;
    }
  }
  return freeze({ source: projection.source, profile, pages });
}
/** Profile comparison includes mode, color, locale, renderer and caller metrics version. */
export function isPageSetCurrent(pageSet, document, input = {}) {
  requireDocument(document);
  const config = options(input), profile = { ...projectionProfile(document, input.settings), ...config };
  return !!pageSet && pageSet.source?.documentId === document.id && pageSet.source.documentRevision === document.revision && equal(pageSet.profile, profile);
}
