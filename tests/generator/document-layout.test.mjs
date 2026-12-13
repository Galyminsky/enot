import test from 'node:test';
import assert from 'node:assert/strict';
import { paginateDocument, isPageSetCurrent, serializeDocument, createDocument } from '../../assets/js/generator/document/index.js';
import { fixture, command, environment, add } from './document-helpers.mjs';

test('derived pages preserve every task exactly once, source order, bounds and column flow', () => {
  const { env } = environment(); let doc = createDocument({}, env);
  doc = add(doc, 'comparison', env, { difficulty: 'NORMAL', count: 150 });
  doc = add(doc, 'movement', env, { difficulty: 'NORMAL', scenario: 'DISTANCE', count: 5 });
  doc = command(doc, 'updateSettings', { settings: { ...doc.settings, style: { columns: 2, fontSizePt: 12 } } }, env);
  const before = serializeDocument(doc); let measured = 0;
  const input = { measureTask: (task, width, profile) => { measured++; assert.ok(Object.isFrozen(task) && Object.isFrozen(profile)); assert.ok(width > 0); return 30; }, measureHeading: () => 7, metricsVersion: 'font-1' };
  const result = paginateDocument(doc, input), tasks = result.pages.flatMap(p => p.items.filter(i => i.kind === 'task'));
  assert.equal(tasks.length, 155); assert.equal(measured, 155);
  assert.deepEqual(tasks.map(t => t.taskId), doc.blocks.flatMap(b => b.tasks.map(t => t.id)));
  for (const page of result.pages) for (const item of page.items) {
    const r = item.rect;
    assert.ok(r.xMm >= 12 && r.yMm >= 12 && r.xMm + r.widthMm <= page.widthMm - 12 + 1e-9 && r.yMm + r.heightMm <= page.heightMm - 12);
  }
  assert.ok(result.pages.flatMap(p => p.items).some(i => i.continued));
  assert.equal(serializeDocument(doc), before); assert.ok(Object.isFrozen(result.pages[0]));
  assert.equal(isPageSetCurrent(result, doc, input), true);
  assert.equal(isPageSetCurrent(result, doc, { ...input, metricsVersion: 'font-2' }), false);
  assert.equal(isPageSetCurrent(result, doc, { ...input, settings: { mode: 'solutions' } }), false);
  assert.equal(isPageSetCurrent(result, doc, { ...input, settings: { colorMode: 'monochrome' } }), false);
  const changed = command(doc, 'updateMetadata', { title: 'Другая ревизия' }, env);
  assert.equal(isPageSetCurrent(result, changed, input), false);
});

test('a block starting on a new page is not mislabeled as continued', () => {
  const { doc } = fixture(['arithmetic', 'work']);
  const result = paginateDocument(doc, { measureTask: () => 42, measureHeading: () => 10 });
  for (const b of doc.blocks) {
    const heading = result.pages.flatMap(p => p.items).find(i => i.kind === 'block-heading' && i.blockId === b.id);
    assert.equal(heading.continued, false);
  }
});

test('overflow and measurement failures never alter source data or return partial pages', () => {
  const { doc } = fixture(['geometry']), saved = serializeDocument(doc);
  for (const input of [{ measureTask: () => 1000 }, { measureTask: () => NaN }, { measureTask: () => -1 }, { measureTask: () => { throw Error('measurement failed'); } }]) assert.throws(() => paginateDocument(doc, input));
  assert.throws(() => paginateDocument(doc, { measureTask: () => 10, settings: { page: { marginMm: 104 }, style: { columns: 4 } } }), { code: 'LAYOUT_OVERFLOW' });
  assert.equal(serializeDocument(doc), saved);
  const { env } = environment(); assert.deepEqual(paginateDocument(createDocument({}, env), { measureTask: () => 10 }).pages, []);
});
