import test from 'node:test';
import assert from 'node:assert/strict';
import { createDocument, applyCommand, serializeDocument, deserializeDocument, BLOCK_TYPES, validateDocument, LIMITS } from '../../assets/js/generator/document/index.js';
import { generateArithmeticBlock } from '../../assets/js/generator/core/arithmetic.js';
import { environment, command, add, fixture } from './document-helpers.mjs';

test('all eight families produce immutable, serializable documents with stable IDs', () => {
  const { doc } = fixture(BLOCK_TYPES);
  assert.equal(doc.blocks.length, 8); assert.equal(doc.revision, 8);
  const ids = [doc.id, ...doc.blocks.flatMap(b => [b.id, ...b.tasks.map(t => t.id)])];
  assert.equal(new Set(ids).size, ids.length);
  assert.deepEqual(validateDocument(doc), []);
  for (const b of doc.blocks) {
    assert.equal(b.tasks.length, b.params.count);
    assert.ok(Object.isFrozen(b) && Object.isFrozen(b.params) && Object.isFrozen(b.tasks[0].math));
    assert.throws(() => { b.tasks[0].math.answer = 0; }, TypeError);
  }
  const json = serializeDocument(doc), restored = deserializeDocument(json);
  assert.deepEqual(restored, doc); assert.equal(serializeDocument(restored), json);
  assert.equal(json, JSON.stringify(doc, null, 2) + '\n');
});

test('presentation/title changes share every unchanged block/task/math and do not touch RNG/IDs', () => {
  const { doc, env, calls } = fixture(BLOCK_TYPES), before = { ...calls };
  const styled = command(doc, 'updateSettings', { settings: { ...doc.settings, mode: 'solutions', colorMode: 'monochrome' } }, env);
  assert.equal(styled.blocks, doc.blocks); assert.equal(styled.revision, doc.revision + 1);
  assert.equal(calls.ids, before.ids); assert.equal(calls.seeds, before.seeds);
  const titled = command(styled, 'updateMetadata', { title: 'Новый заголовок' }, env);
  assert.equal(titled.blocks, doc.blocks); assert.equal(titled.id, doc.id);
  assert.equal(doc.metadata.title, '');
  const current = { ...calls };
  assert.equal(command(titled, 'updateMetadata', { title: titled.metadata.title }, env), titled);
  assert.equal(command(titled, 'updateSettings', { settings: titled.settings }, env), titled);
  assert.deepEqual(calls, current);
  const stringify = JSON.stringify;
  try {
    JSON.stringify = (value, ...args) => { assert.ok(!value.blocks && !value.math, 'revisited math on a style edit'); return stringify(value, ...args); };
    const next = command(titled, 'updateSettings', { settings: doc.settings }, env);
    assert.equal(next.blocks, doc.blocks);
  } finally { JSON.stringify = stringify; }
});

test('regeneration atomically replaces one block and detaches only its new tasks', () => {
  const { doc, env } = fixture(['arithmetic', 'movement']), target = doc.blocks[0];
  const next = command(doc, 'regenerateBlock', { blockId: target.id, params: { ...target.params, count: 7 }, seed: 91 }, env);
  assert.equal(next.blocks[0].id, target.id); assert.equal(next.blocks[1], doc.blocks[1]);
  assert.equal(next.blocks[0].params.count, 7); assert.equal(next.blocks[0].tasks.length, 7);
  assert.equal(doc.blocks[0], target); assert.equal(target.tasks.length, 5);
  assert.ok(next.blocks[0].tasks.every(t => !target.tasks.some(old => old.id === t.id)));
  assert.deepEqual(validateDocument(JSON.parse(serializeDocument(next))), []);
});

test('duplicate copies settings but uses a new seed and freshly generated mathematical tasks', () => {
  const { doc, env } = fixture(), original = doc.blocks[0];
  const next = command(doc, 'duplicateBlock', { blockId: original.id }, env), copy = next.blocks[1];
  assert.equal(next.blocks[0], original); assert.notEqual(copy.id, original.id);
  assert.deepEqual(copy.params, original.params); assert.notEqual(copy.generation.seed, original.generation.seed);
  let seed = copy.generation.seed;
  const rng = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32);
  assert.deepEqual(copy.tasks.map(t => t.math), generateArithmeticBlock(copy.params, rng));
  assert.notDeepEqual(copy.tasks.map(t => t.math), original.tasks.map(t => t.math));
  assert.ok(copy.tasks.every(t => !original.tasks.some(old => old.id === t.id)));
  assert.throws(() => command(doc, 'duplicateBlock', { blockId: original.id, seed: original.generation.seed }, env), { code: 'INVALID_VARIANT_SEEDS' });
});

test('move/remove/insert use IDs, preserve tasks and handle empty documents/no-ops', () => {
  const { doc, env, calls } = fixture(['arithmetic', 'movement', 'work']), [a, b, c] = doc.blocks;
  const moved = command(doc, 'moveBlock', { blockId: a.id, beforeBlockId: null }, env);
  assert.deepEqual(moved.blocks, [b, c, a]); assert.equal(moved.blocks[2], a);
  assert.equal(command(moved, 'moveBlock', { blockId: a.id, beforeBlockId: null }, env), moved);
  const current = { ...calls };
  assert.equal(command(doc, 'moveBlock', { blockId: b.id, beforeBlockId: c.id }, env), doc);
  assert.deepEqual(calls, current);
  const inserted = command(doc, 'addBlock', { blockType: 'comparison', params: { difficulty: 'TEST', count: 2 }, beforeBlockId: b.id }, env);
  assert.equal(inserted.blocks[0], a); assert.equal(inserted.blocks[2], b);
  let cleared = moved;
  for (const block of moved.blocks) cleared = command(cleared, 'removeBlock', { blockId: block.id }, env);
  assert.equal(cleared.blocks.length, 0); assert.deepEqual(deserializeDocument(serializeDocument(cleared)), cleared);
  assert.throws(() => command(cleared, 'createVariant', {}, env), { code: 'EMPTY_DOCUMENT' });
});

test('a new variant regenerates all families, with new identities, preserving the source', () => {
  const { doc, env } = fixture(BLOCK_TYPES), json = serializeDocument(doc);
  const variant = command(doc, 'createVariant', {}, env);
  assert.notEqual(variant.id, doc.id); assert.equal(variant.revision, 0);
  assert.equal(variant.metadata.variantNumber, 2); assert.equal(variant.metadata.derivedFrom, doc.id);
  assert.equal(variant.settings, doc.settings); assert.equal(serializeDocument(doc), json);
  for (let i = 0; i < doc.blocks.length; i++) {
    assert.notEqual(variant.blocks[i].id, doc.blocks[i].id);
    assert.notEqual(variant.blocks[i].generation.seed, doc.blocks[i].generation.seed);
    assert.deepEqual(variant.blocks[i].params, doc.blocks[i].params);
  }
  assert.deepEqual(validateDocument(JSON.parse(serializeDocument(variant))), []);
});

test('failures, stale commands and ID collisions leave the original document untouched', () => {
  const { doc, env, calls } = fixture(['arithmetic', 'movement']), json = serializeDocument(doc), before = { ...calls };
  assert.throws(() => applyCommand(doc, { type: 'removeBlock', documentId: doc.id, expectedRevision: -1, blockId: doc.blocks[0].id }, env), { code: 'REVISION_CONFLICT' });
  assert.throws(() => command(doc, 'removeBlock', { blockId: 'missing' }, env), { code: 'BLOCK_NOT_FOUND' });
  assert.throws(() => command(doc, 'moveBlock', { blockId: doc.blocks[0].id, beforeBlockId: undefined }, env), { code: 'INVALID_POSITION' });
  assert.deepEqual(calls, before);
  assert.throws(() => command(doc, 'duplicateBlock', { blockId: doc.blocks[0].id }, { ...env, newId: () => doc.blocks[0].id }), { code: 'ID_COLLISION' });
  let made = 0;
  assert.throws(() => command(doc, 'createVariant', {}, { ...env, newId: kind => { if (++made > 6) throw new Error('ID provider failure'); return env.newId(kind); } }), /ID provider/);
  assert.throws(() => command(doc, 'regenerateBlock', { blockId: doc.blocks[0].id, params: { ...doc.blocks[0].params, count: 0 } }, env));
  assert.equal(serializeDocument(doc), json);
  assert.throws(() => applyCommand(structuredClone(doc), { type: 'removeBlock' }, env), { code: 'UNVALIDATED_DOCUMENT' });
});

test('defaults and injected factories detach caller settings; resource limits apply before generation', () => {
  const { env } = environment(), settings = { style: { columns: 2 } };
  let doc = createDocument({ settings }, env); settings.style.columns = 4;
  assert.equal(doc.settings.style.columns, 2);
  doc = add(doc, 'comparison', env, { difficulty: 'NORMAL', count: LIMITS.tasks });
  const info = serializeDocument(doc);
  assert.throws(() => command(doc, 'duplicateBlock', { blockId: doc.blocks[0].id }, env), { code: 'LIMIT_EXCEEDED' });
  assert.equal(serializeDocument(doc), info);
});

test('boxed command/block type strings cannot bypass the JSON data contract', () => {
  const { doc, env, calls } = fixture(), saved = serializeDocument(doc), before = { ...calls };
  assert.throws(() => command(doc, Object('removeBlock'), { blockId: doc.blocks[0].id }, env), { code: 'INVALID_COMMAND' });
  assert.throws(() => command(doc, 'addBlock', { blockType: Object('comparison'), params: { difficulty: 'TEST', count: 3 } }, env), { code: 'INVALID_PARAMS' });
  assert.equal(serializeDocument(doc), saved); assert.deepEqual(calls, before);
});
