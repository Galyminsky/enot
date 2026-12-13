import test from 'node:test';
import assert from 'node:assert/strict';
import { deserializeDocument, serializeDocument, validateDocument, createProjection, createDocument, BLOCK_TYPES, LIMITS } from '../../assets/js/generator/document/index.js';
import * as movement from '../../assets/js/generator/core/word-problems/movement.js';
import * as geometry from '../../assets/js/generator/core/word-problems/geometry.js';
import * as shopping from '../../assets/js/generator/core/word-problems/shopping.js';
import * as work from '../../assets/js/generator/core/word-problems/work.js';
import { environment, add, command, fixture } from './document-helpers.mjs';

test('snapshots round-trip all eight families at all levels without current-engine replay', () => {
  const { env } = environment(); let doc = createDocument({}, env);
  for (const type of BLOCK_TYPES) for (const difficulty of ['TEST', 'EASY', 'NORMAL', 'HARD']) doc = add(doc, type, env, { difficulty, count: 3 });
  const json = serializeDocument(doc);
  assert.deepEqual(deserializeDocument(json), doc);
  assert.deepEqual(validateDocument(JSON.parse(json)), []);
});

test('all 33 word scenarios validate their data, units and every solution step', () => {
  const { env } = environment(); let doc = createDocument({}, env);
  const seen = new Set();
  for (const [type, m] of Object.entries({ movement, geometry, shopping, work })) for (const difficulty of ['TEST', 'EASY', 'NORMAL', 'HARD']) {
    for (const scenario of m[type + 'Scenarios'](difficulty)) { doc = add(doc, type, env, { difficulty, scenario, count: 3 }); seen.add(type + ':' + scenario); }
  }
  assert.equal(seen.size, 33); assert.deepEqual(deserializeDocument(serializeDocument(doc)), doc);
  const restored = deserializeDocument(serializeDocument(doc));
  for (const mode of ['worksheet', 'answers', 'solutions']) assert.equal(createProjection(restored, { mode }).blocks.length, doc.blocks.length);
});

test('all elementary and advanced equation forms retain their AST and unique solutions', () => {
  const { env } = environment(); let doc = createDocument({}, env);
  const basic = ['X_PLUS_A', 'A_PLUS_X', 'X_MINUS_A', 'A_MINUS_X'];
  const all = { TEST: basic, EASY: [...basic, 'ADD_RESULT', 'SUBTRACT_RESULT', 'X_TIMES_A', 'A_TIMES_X', 'MULTIPLY_RESULT', 'X_DIV_A', 'A_DIV_X', 'DIVIDE_RESULT'],
    NORMAL: Array.from({ length: 8 }, (_, i) => 'NORMAL_' + (i + 1)), HARD: Array.from({ length: 8 }, (_, i) => 'HARD_' + (i + 1)) };
  for (const [difficulty, templates] of Object.entries(all)) for (const template of templates) doc = add(doc, 'equations', env, { difficulty, template, count: 3 });
  const restored = deserializeDocument(serializeDocument(doc));
  const view = createProjection(restored, { mode: 'solutions' });
  for (const b of view.blocks) for (const task of b.tasks) assert.ok(task.steps.length > 0 && task.steps.at(-1).expression.includes('x ='));
  assert.deepEqual(restored, doc);
});

test('historical core/RNG/teaching limits survive restore, presentation and subsequent edits', () => {
  const { doc, env } = fixture(), old = JSON.parse(serializeDocument(doc)), b = old.blocks[0];
  b.generation.coreRevision = 'a'.repeat(40); b.generation.rngAlgorithm = 'historic-rng';
  b.params = { operation: 'addition', difficulty: 'ARCHIVE_LEVEL', format: 'result', count: 1 };
  b.tasks = [{ id: b.tasks[0].id, math: { operation: 'addition', difficulty: 'ARCHIVE_LEVEL', firstOperand: 501, secondOperand: 799, result: 1300, unknownPosition: 'result', answer: 1300 } }];
  const stored = JSON.stringify(old), random = Math.random;
  let restored;
  try { Math.random = () => assert.fail('restore used RNG'); restored = deserializeDocument(stored); }
  finally { Math.random = random; }
  assert.deepEqual(restored.blocks, old.blocks);
  assert.equal(createProjection(restored, { mode: 'answers' }).blocks[0].tasks[0].answer, '1300');
  const styled = command(restored, 'updateSettings', { settings: { ...restored.settings, colorMode: 'monochrome' } }, env);
  assert.equal(styled.blocks, restored.blocks);
  assert.throws(() => command(styled, 'regenerateBlock', { blockId: b.id }, env), { code: 'INVALID_PARAMS' });
  assert.deepEqual(deserializeDocument(serializeDocument(styled)).blocks, old.blocks);
  const changed = command(styled, 'regenerateBlock', { blockId: b.id, params: { operation: 'addition', difficulty: 'TEST', format: 'result', count: 1 } }, env);
  assert.equal(changed.blocks[0].id, b.id); assert.notEqual(changed.blocks[0].generation.coreRevision, b.generation.coreRevision);
  assert.equal(restored.blocks[0].tasks[0].math.answer, 1300);
});

test('legacy v1 presentation defaults are normalized, without changing math or IDs', () => {
  const { doc } = fixture(['movement']), raw = JSON.parse(serializeDocument(doc));
  delete raw.settings.mode; delete raw.settings.colorMode;
  const restored = deserializeDocument(JSON.stringify(raw));
  assert.deepEqual(restored.blocks, doc.blocks); assert.equal(restored.revision, doc.revision);
  assert.equal(restored.settings.mode, 'worksheet'); assert.equal(restored.settings.colorMode, 'color');
});

test('historical grouping-only equation ASTs still produce a complete solution projection', () => {
  const { doc } = fixture(['equations']), raw = JSON.parse(serializeDocument(doc)), block = raw.blocks[0];
  block.params = { difficulty: 'ARCHIVE', template: 'old-group', count: 1 };
  block.generation.coreRevision = 'c'.repeat(40);
  block.tasks = [{ id: block.tasks[0].id, math: { difficulty: 'ARCHIVE', template: 'old-group', left: { kind: 'group', expression: { kind: 'variable' } }, right: { kind: 'number', value: 4 }, answer: 4 } }];
  const restored = deserializeDocument(JSON.stringify(raw)), view = createProjection(restored, { mode: 'solutions' });
  assert.deepEqual(restored.blocks[0].tasks[0].math, block.tasks[0].math);
  assert.equal(view.blocks[0].tasks[0].steps[0].expression, 'x = 4 = 4');
});

test('a compound movement actor must have compatible v1 pair wording', () => {
  const { env } = environment(); let doc = createDocument({}, env);
  doc = add(doc, 'movement', env, { difficulty: 'NORMAL', scenario: 'MEETING', count: 2 });
  const raw = JSON.parse(serializeDocument(doc));
  raw.blocks[0].tasks[0].math.firstObject = raw.blocks[0].tasks[0].math.secondObject = 'PEDESTRIAN';
  assert.throws(() => deserializeDocument(JSON.stringify(raw)), { code: 'INVALID_MATH' });
});

test('damaged mathematics in each family is rejected atomically and never repaired', () => {
  const { doc } = fixture(BLOCK_TYPES);
  for (let i = 0; i < doc.blocks.length; i++) {
    const raw = JSON.parse(serializeDocument(doc)); raw.blocks[i].tasks[0].math.answer = 'BROKEN';
    const json = JSON.stringify(raw);
    assert.throws(() => deserializeDocument(json), { code: 'INVALID_MATH' });
    assert.equal(raw.blocks[i].tasks[0].math.answer, 'BROKEN');
    assert.ok(validateDocument(raw).length > 0);
  }
  const raw = JSON.parse(serializeDocument(doc)); raw.blocks[4].tasks[0].math.solutionSteps[0].resultUnit = 'TENGE';
  assert.throws(() => deserializeDocument(JSON.stringify(raw)), { code: 'INVALID_MATH' });
});

test('ambiguous equations, incorrect fractions, duplicate math/IDs and mismatched counts fail', () => {
  const { doc } = fixture(['equations', 'fractions']);
  const raw = JSON.parse(serializeDocument(doc));
  raw.blocks[0].tasks[0].math = { difficulty: 'TEST', template: 'degenerate', left: { kind: 'binary', operation: 'multiplication', left: { kind: 'variable' }, right: { kind: 'number', value: 0 } }, right: { kind: 'number', value: 0 }, answer: 4 };
  assert.throws(() => deserializeDocument(JSON.stringify(raw)), { code: 'INVALID_MATH' });
  for (const mutate of [
    d => { d.blocks[0].tasks[1].id = d.blocks[0].tasks[0].id; },
    d => { d.blocks[0].tasks[1].math = d.blocks[0].tasks[0].math; },
    d => { d.blocks[0].params.count++; },
    d => { d.blocks[1].tasks[0].math.answer.denominator = 0; },
  ]) {
    const value = JSON.parse(serializeDocument(doc)); mutate(value);
    assert.throws(() => deserializeDocument(JSON.stringify(value)));
  }
});

test('untrusted input guards reject unknown schema/fields, invalid JSON, cycles, accessors and resource abuse', () => {
  const { doc } = fixture();
  assert.throws(() => deserializeDocument('{'), { code: 'INVALID_JSON' });
  assert.throws(() => deserializeDocument(' '.repeat(LIMITS.bytes + 1)), { code: 'LIMIT_EXCEEDED' });
  for (const mutate of [d => { d.schemaVersion = 2; }, d => { d.extra = true; }, d => { d.metadata.title = 'x'.repeat(201); }, d => { d.settings.style.columns = 1000; }]) {
    const raw = JSON.parse(serializeDocument(doc)); mutate(raw); assert.throws(() => deserializeDocument(JSON.stringify(raw)));
  }
  assert.throws(() => deserializeDocument(serializeDocument(doc).replace('"revision":', '"__proto__": {}, "revision":')));
  const cyclic = {}; cyclic.self = cyclic; assert.ok(validateDocument(cyclic).length);
  let called = false;
  const accessor = Object.defineProperty({}, 'settings', { enumerable: true, get() { called = true; throw Error('must not read'); } });
  assert.ok(validateDocument(accessor).length); assert.equal(called, false);
  const deep = {}; let pointer = deep; for (let i = 0; i < 30; i++) pointer = pointer.child = {};
  assert.equal(validateDocument(deep)[0].code, 'LIMIT_EXCEEDED');
});
