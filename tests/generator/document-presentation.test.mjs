import test from 'node:test';
import assert from 'node:assert/strict';
import { createProjection, BLOCK_TYPES, serializeDocument, deserializeDocument, createDocument } from '../../assets/js/generator/document/index.js';
import { fixture, command, environment, add } from './document-helpers.mjs';

test('worksheet/answers/solutions and both color profiles preserve stored mathematics', () => {
  const { doc, calls } = fixture(BLOCK_TYPES), saved = serializeDocument(doc), before = { ...calls };
  const views = [];
  for (const mode of ['worksheet', 'answers', 'solutions']) for (const colorMode of ['color', 'monochrome']) {
    const view = createProjection(doc, { mode, colorMode }); views.push(view);
    assert.equal(view.profile.mode, mode); assert.equal(view.profile.colorMode, colorMode);
    assert.equal(view.source.documentId, doc.id); assert.equal(view.source.documentRevision, doc.revision);
    const tasks = view.blocks.flatMap(b => b.tasks);
    assert.deepEqual(tasks.map(t => t.number), Array.from({ length: 40 }, (_, i) => i + 1));
    assert.deepEqual(tasks.map(t => t.id), doc.blocks.flatMap(b => b.tasks.map(t => t.id)));
    for (const t of tasks) {
      assert.ok(t.statement.length > 0); assert.ok(!('math' in t));
      assert.equal('answer' in t, mode !== 'worksheet'); assert.equal('steps' in t, mode === 'solutions');
      if (mode !== 'solutions') assert.ok(!('hint' in t));
      if (mode === 'solutions') assert.ok(t.steps.length > 0);
      if (mode === 'worksheet') assert.ok(!('direction' in t));
    }
    assert.equal(serializeDocument(doc), saved); assert.deepEqual(calls, before);
  }
  assert.deepEqual(views[0].blocks, views[1].blocks); // color is a profile, not altered mathematical text
  assert.equal(doc.settings.mode, 'worksheet');
});

test('solution projections explain unknown operands, signs, fractions and inverse equation operations', () => {
  const { env } = environment(); let doc = createDocument({}, env);
  for (const operation of ['addition', 'subtraction', 'multiplication', 'division']) doc = add(doc, 'arithmetic', env, { operation, format: 'missing-operand', count: 3 });
  for (const [difficulty, type] of [['TEST', 'identify-fraction'], ['EASY', 'numerator'], ['EASY', 'denominator'], ['NORMAL', 'compare'], ['NORMAL', 'reduce'], ['NORMAL', 'addition'], ['NORMAL', 'subtraction'], ['HARD', 'to-mixed-number']]) doc = add(doc, 'fractions', env, { difficulty, type, count: 3 });
  doc = add(doc, 'equations', env, { difficulty: 'HARD', template: 'HARD_6', count: 3 });
  doc = deserializeDocument(serializeDocument(doc));
  const view = createProjection(doc, { mode: 'solutions' });
  for (let i = 0; i < view.blocks.length; i++) for (let j = 0; j < view.blocks[i].tasks.length; j++) {
    const t = view.blocks[i].tasks[j], math = doc.blocks[i].tasks[j].math;
    assert.ok(t.answer.length && t.steps.every(s => s.expression.length));
    if (doc.blocks[i].type === 'arithmetic') assert.ok(t.steps[0].expression.endsWith('= ' + math.answer));
    if (doc.blocks[i].type === 'equations') assert.ok(t.steps.at(-1).expression.endsWith('= ' + math.answer));
  }
});

test('unsupported locale/settings and invalid mode fail without mutating a document', () => {
  const { doc, env } = fixture(), snapshot = serializeDocument(doc);
  assert.throws(() => createProjection(doc, { locale: 'kk' }), { code: 'UNSUPPORTED_LOCALE' });
  assert.throws(() => command(doc, 'updateSettings', { settings: { mode: 'bad' } }, env), { code: 'INVALID_SETTINGS' });
  assert.throws(() => createProjection(doc, { colorMode: 'bad' }), { code: 'INVALID_SETTINGS' });
  assert.equal(serializeDocument(doc), snapshot);
});

test('partial view overrides inherit page/style settings, while explicit null settings are rejected', () => {
  const { doc, env } = fixture();
  const styled = command(doc, 'updateSettings', { settings: { ...doc.settings, page: { paper: 'A4', orientation: 'portrait', marginMm: 20 }, style: { columns: 2, fontSizePt: 15 } } }, env);
  const view = createProjection(styled, { page: { orientation: 'landscape' }, style: { fontSizePt: 16 } });
  assert.equal(view.profile.page.marginMm, 20); assert.equal(view.profile.page.orientation, 'landscape');
  assert.equal(view.profile.style.columns, 2); assert.equal(view.profile.style.fontSizePt, 16);
  assert.equal(styled.settings.page.orientation, 'portrait'); assert.equal(styled.settings.style.fontSizePt, 15);
  for (const overrides of [{ page: null }, { style: null }, { mode: null }, { page: { marginMm: null } }]) assert.throws(() => createProjection(styled, overrides));
});
