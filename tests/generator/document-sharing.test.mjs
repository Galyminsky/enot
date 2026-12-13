import test from 'node:test';
import assert from 'node:assert/strict';
import { createDocument, serializeDocument, validateDocument } from '../../assets/js/generator/document/index.js';
import { fixture, command, add, environment } from './document-helpers.mjs';

test('1000 presentation commands on 10000 tasks retain mathematical object identities', () => {
  const { env, calls } = environment(); let doc = createDocument({}, env);
  doc = add(doc, 'comparison', env, { difficulty: 'NORMAL', count: 10000 });
  const blocks = doc.blocks, first = blocks[0].tasks[0], last = blocks[0].tasks.at(-1), before = { ...calls };
  const stringify = JSON.stringify;
  try {
    JSON.stringify = (value, ...args) => { assert.ok(!value.tasks && !value.blocks && !value.math, 'unchanged math was serialized again'); return stringify(value, ...args); };
    for (let i = 0; i < 1000; i++) {
      doc = command(doc, 'updateSettings', { settings: { ...doc.settings, mode: i % 2 ? 'answers' : 'solutions' } }, env);
      assert.equal(doc.blocks, blocks); assert.equal(doc.blocks[0].tasks[0], first); assert.equal(doc.blocks[0].tasks.at(-1), last);
      assert.deepEqual(validateDocument(doc), []);
    }
  } finally { JSON.stringify = stringify; }
  assert.equal(calls.ids, before.ids); assert.equal(calls.seeds, before.seeds);
});

test('a block-count overflow and failed new-variant seed map do not publish partial state', () => {
  const { env } = environment(); let doc = createDocument({}, env);
  for (let i = 0; i < 100; i++) doc = add(doc, 'arithmetic', env, { count: 1 });
  const snapshot = serializeDocument(doc);
  assert.throws(() => add(doc, 'arithmetic', env, { count: 1 }), { code: 'LIMIT_EXCEEDED' });
  assert.throws(() => command(doc, 'createVariant', { seedsByBlockId: {} }, env));
  assert.equal(serializeDocument(doc), snapshot);
});

test('editing a sibling never copies or revalidates the unchanged mathematical branch', () => {
  const { doc, env } = fixture(['arithmetic', 'work']), original = doc.blocks[1];
  const stringify = JSON.stringify;
  try {
    JSON.stringify = (value, ...args) => { assert.notEqual(value, original); return stringify(value, ...args); };
    const next = command(doc, 'regenerateBlock', { blockId: doc.blocks[0].id, seed: 123 }, env);
    assert.equal(next.blocks[1], original); assert.equal(next.blocks[1].tasks, original.tasks);
  } finally { JSON.stringify = stringify; }
});
