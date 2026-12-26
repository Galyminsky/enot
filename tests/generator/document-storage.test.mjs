import test from 'node:test';
import assert from 'node:assert/strict';
import { createDraftStore, serializeDocument } from '../../assets/js/generator/document/index.js';
import { fixture, command } from './document-helpers.mjs';
function memory() {
  const data = new Map();
  return { data, get length() { return data.size; }, key: i => [...data.keys()][i] ?? null,
    getItem: k => data.get(k) ?? null, setItem: (k, v) => data.set(k, String(v)), removeItem: k => data.delete(k) };
}
test('drafts save/load/list/remove isolated keys, with exact restore and no math regeneration', () => {
  const { doc, env } = fixture(['arithmetic', 'work']), s = memory(), store = createDraftStore({ storage: s });
  s.data.set('unrelated', 'leave this alone');
  assert.deepEqual(store.list(), { ok: true, ids: [] });
  assert.equal(store.load(doc.id).document, null);
  assert.equal(store.save(doc).ok, true); assert.deepEqual(store.list().ids, [doc.id]);
  const restored = store.load(doc.id); assert.equal(restored.ok, true); assert.deepEqual(restored.document, doc);
  const changed = command(doc, 'updateMetadata', { title: 'Черновик' }, env);
  assert.equal(store.save(changed, { expectedRevision: doc.revision }).ok, true);
  assert.deepEqual(store.load(doc.id).document, changed);
  assert.equal(store.save(doc).error.code, 'DRAFT_CONFLICT');
  assert.equal(store.remove(doc.id).ok, true); assert.deepEqual(store.list().ids, []);
  assert.equal(s.data.get('unrelated'), 'leave this alone');
});

test('same-content/noncanonical JSON and legacy view defaults do not cause false save conflicts', () => {
  const { doc } = fixture(), s = memory(), store = createDraftStore({ storage: s });
  const raw = JSON.parse(serializeDocument(doc)); delete raw.settings.mode; delete raw.settings.colorMode;
  s.data.set('enot.generator.draft.' + doc.id, JSON.stringify(raw));
  const restored = store.load(doc.id).document;
  assert.equal(store.save(restored).ok, true); assert.equal(store.save(restored).ok, true);
});

test('core upgrades never discard saved snapshots, and unsupported/corrupt drafts remain recoverable', () => {
  const { doc } = fixture(), s = memory(), store = createDraftStore({ storage: s }), key = 'enot.generator.draft.' + doc.id;
  const value = JSON.parse(serializeDocument(doc)); value.blocks[0].generation.coreRevision = 'b'.repeat(40); value.blocks[0].generation.rngAlgorithm = 'old';
  s.data.set(key, JSON.stringify(value)); const old = store.load(doc.id);
  assert.equal(old.ok, true); assert.equal(old.document.blocks[0].generation.coreRevision, 'b'.repeat(40));
  for (const raw of ['{ damaged', JSON.stringify({ ...value, schemaVersion: 900 })]) {
    s.data.set(key, raw); const failed = store.load(doc.id);
    assert.equal(failed.ok, false); assert.equal(failed.raw, raw); assert.equal(s.data.get(key), raw);
    assert.equal(store.save(doc).ok, false); assert.equal(s.data.get(key), raw);
    assert.ok(store.list().ids.includes(doc.id));
  }
});

test('quota/security/get/set/remove/list failures are explicit and preserve the previous draft', () => {
  const { doc, env } = fixture(), s = memory(), store = createDraftStore({ storage: s });
  assert.equal(store.save(doc).ok, true); const before = s.getItem('enot.generator.draft.' + doc.id);
  const changed = command(doc, 'updateMetadata', { title: 'Несохранённое' }, env);
  s.setItem = () => { throw new DOMException('Storage full', 'QuotaExceededError'); };
  assert.equal(store.save(changed).error.code, 'STORAGE_QUOTA');
  assert.equal(s.getItem('enot.generator.draft.' + doc.id), before);
  for (const method of ['getItem', 'removeItem', 'key']) {
    const saved = s[method]; s[method] = () => { throw new DOMException('Denied', 'SecurityError'); };
    const result = method === 'getItem' ? store.load(doc.id) : method === 'removeItem' ? store.remove(doc.id) : store.list();
    assert.equal(result.ok, false); assert.equal(result.error.code, 'STORAGE_UNAVAILABLE'); s[method] = saved;
  }
  assert.equal(createDraftStore({ storage: null }).load(doc.id).error.code, 'STORAGE_UNAVAILABLE');
  assert.equal(serializeDocument(doc), before);
});

test('LocalStorage property access is lazy and protected; different branches cannot overwrite equal revisions', () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  try {
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { throw new DOMException('Blocked', 'SecurityError'); } });
    const store = createDraftStore(), { doc } = fixture();
    assert.equal(store.load(doc.id).error.code, 'STORAGE_UNAVAILABLE');
  } finally {
    if (original) Object.defineProperty(globalThis, 'localStorage', original); else delete globalThis.localStorage;
  }
  const { doc, env } = fixture(), s = memory(), store = createDraftStore({ storage: s });
  const a = command(doc, 'updateMetadata', { title: 'A' }, env), b = command(doc, 'updateMetadata', { title: 'B' }, env);
  assert.equal(store.save(a).ok, true); const raw = s.getItem('enot.generator.draft.' + doc.id);
  assert.equal(store.save(b).error.code, 'DRAFT_CONFLICT'); assert.equal(s.getItem('enot.generator.draft.' + doc.id), raw);
  assert.equal(store.save(a, { expectedRevision: null }).error.code, 'DRAFT_CONFLICT');
  assert.equal(store.save(a, { expectedRevision: 'bad' }).error.code, 'INVALID_SETTINGS');
});

test('unchanged stored snapshots are not parsed/validated again and corrupt external edits cannot be overwritten', () => {
  const { doc, env } = fixture(), s = memory(), store = createDraftStore({ storage: s });
  assert.equal(store.save(doc).ok, true);
  const parse = JSON.parse;
  try {
    JSON.parse = () => assert.fail('reparsed unchanged draft');
    assert.equal(store.load(doc.id).document, doc);
    const changed = command(doc, 'updateMetadata', { title: 'Следующая правка' }, env);
    assert.equal(store.save(changed).ok, true); assert.equal(store.load(doc.id).document, changed);
  } finally { JSON.parse = parse; }
  const raw = JSON.parse(serializeDocument(doc)); raw.blocks[0].tasks[0].math.answer = 123456;
  const corrupted = JSON.stringify(raw), key = 'enot.generator.draft.' + doc.id;
  s.data.set(key, corrupted);
  const changed = command(doc, 'updateMetadata', { title: 'Новая версия' }, env);
  assert.equal(store.save(changed).error.code, 'DRAFT_UNREADABLE');
  assert.equal(s.data.get(key), corrupted); assert.equal(store.load(doc.id).raw, corrupted);
});

test('stale tab cannot overwrite a newer draft even with a higher local revision', () => {
  const { doc, env } = fixture(), s = memory();
  const first = createDraftStore({ storage: s }), second = createDraftStore({ storage: s });
  assert.equal(first.save(doc, { expectedRevision: null }).ok, true);
  const a = command(doc, 'updateMetadata', { title: 'First tab' }, env);
  const b = command(command(doc, 'updateMetadata', { title: 'Second tab' }, env), 'updateMetadata', { title: 'Stale edit' }, env);
  assert.equal(first.save(a, { expectedRevision: doc.revision }).ok, true);
  assert.equal(second.save(b, { expectedRevision: doc.revision }).error.code, 'DRAFT_CONFLICT');
  assert.deepEqual(first.load(doc.id).document, a);
});
