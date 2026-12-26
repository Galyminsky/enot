import test from 'node:test';
import assert from 'node:assert/strict';
import { createDocument, BLOCK_TYPES, serializeDocument, deserializeDocument } from '../../assets/js/generator/document/index.js';
import { generateMath } from '../../assets/js/generator/document/generators.js';
import { generateComparisonBlock } from '../../assets/js/generator/core/comparison.js';
import { random } from '../../assets/js/generator/document/contracts.js';
import { environment, command, add, fixture } from './document-helpers.mjs';

function edit(doc, changes, env) {
  const b = doc.blocks[0];
  return command(doc, 'editBlock', { blockId: b.id, params: { ...b.params, ...changes } }, env);
}

for (const type of BLOCK_TYPES) {
  test(type + ': count edits preserve the prefix, seed, IDs and serialized solutions', () => {
    for (const difficulty of ['TEST', 'EASY', 'NORMAL', 'HARD']) {
      const { env, calls } = environment();
      const doc = add(createDocument({}, env), type, env, { difficulty, count: 3 });
      const before = { ...calls };
      assert.equal(edit(doc, {}, env), doc);
      assert.deepEqual(calls, before);
      const grown = edit(doc, { count: 7 }, env);
      const b = grown.blocks[0];
      assert.equal(calls.seeds, before.seeds);
      assert.equal(calls.ids, before.ids + 4);
      doc.blocks[0].tasks.forEach((task, i) => assert.equal(b.tasks[i], task));
      assert.deepEqual(b.tasks.map(t => t.math), generateMath(type, b.params, b.generation.seed));
      const restored = deserializeDocument(serializeDocument(grown));
      const smaller = edit(restored, { count: 2 }, env);
      assert.deepEqual(smaller.blocks[0].tasks, b.tasks.slice(0, 2));
      assert.deepEqual(edit(smaller, { count: 7 }, env).blocks[0].tasks.map(t => t.math), b.tasks.map(t => t.math));
    }
  });
}

test('explicit refresh and changed settings still replace exercises; invalid edits are atomic', () => {
  const { doc, env, calls } = fixture(['arithmetic', 'comparison']);
  const before = { ...calls };
  assert.throws(() => edit(doc, { count: 999 }, env), { code: 'INVALID_PARAMS' });
  assert.deepEqual(calls, before);
  for (const next of [edit(doc, { operation: 'division', count: 4 }, env),
    command(doc, 'regenerateBlock', { blockId: doc.blocks[0].id }, env)]) {
    assert.equal(next.blocks[1], doc.blocks[1]);
    assert.notEqual(next.blocks[0].generation.seed, doc.blocks[0].generation.seed);
    assert.equal(next.blocks[0].id, doc.blocks[0].id);
    assert.ok(next.blocks[0].tasks.every(t => !doc.blocks[0].tasks.some(old => t.id === old.id)));
  }
});

test('historical comparison order survives extension to the entire TEST catalog', () => {
  const { doc, env } = fixture(['comparison']);
  const raw = JSON.parse(serializeDocument(doc)), b = raw.blocks[0];
  const original = generateComparisonBlock(b.params, random(b.generation.seed));
  b.tasks.forEach((t, i) => { t.math = original[i]; });
  const next = edit(deserializeDocument(JSON.stringify(raw)), { count: 66 }, env);
  assert.deepEqual(next.blocks[0].tasks.slice(0, 5), b.tasks);
  assert.doesNotThrow(() => deserializeDocument(serializeDocument(next)));
});

test('editable comparisons preserve sign quotas, short runs and deterministic prefixes', () => {
  for (const [difficulty, count, equal] of [['TEST', 24, 3], ['EASY', 45, 5], ['NORMAL', 36, 12], ['HARD', 30, 10]]) {
    for (let seed = 0; seed < 32; seed++) {
      const tasks = generateMath('comparison', { difficulty, count: difficulty === 'TEST' ? 66 : 100 }, seed);
      const prefix = tasks.slice(0, count);
      assert.deepEqual(generateMath('comparison', { difficulty, count }, seed), prefix);
      assert.equal(prefix.filter(t => t.answer === '=').length, equal);
      let diff = 0, run = 0, previous;
      for (const { answer } of tasks) {
        diff += answer === '=' ? 0 : answer === '<' ? 1 : -1;
        assert.ok(Math.abs(diff) <= 1);
        run = answer === previous ? run + 1 : 1;
        assert.ok(run <= 3);
        previous = answer;
      }
    }
  }
});
