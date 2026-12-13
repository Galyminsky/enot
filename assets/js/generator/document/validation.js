import { SCHEMA_VERSION, LIMITS, DocumentError, fields, record, integer, text, id, date, freeze, jsonTree, normalizeSettings, requireValue } from './contracts.js';
import { normalizeParams } from './generators.js';
import { validateMath } from './snapshot.js';

const documents = new WeakMap(), blocks = new WeakMap();
const encode = new TextEncoder();
export function requireDocument(document) {
  requireValue(documents.has(document), 'UNVALIDATED_DOCUMENT'); return documents.get(document);
}
function inspectBlock(block, trustedMath) {
  fields(block, ['id', 'type', 'params', 'generation', 'tasks']); id(block.id, 'blk');
  const params = normalizeParams(block.type, block.params, false);
  fields(block.generation, ['coreRevision', 'rngAlgorithm', 'seed']);
  requireValue(/^[0-9a-f]{40}$/.test(block.generation.coreRevision), 'INVALID_DOCUMENT', '/generation/coreRevision');
  text(block.generation.rngAlgorithm); integer(block.generation.seed, 0, 0xffffffff);
  requireValue(Array.isArray(block.tasks) && block.tasks.length === params.count, 'INVALID_DOCUMENT', '/tasks');
  const ids = [block.id], mathKeys = new Set();
  for (const [i, task] of block.tasks.entries()) {
    fields(task, ['id', 'math']); id(task.id, 'tsk'); ids.push(task.id);
    if (!trustedMath) {
      try {
        const key = validateMath(block.type, task.math, params);
        requireValue(!mathKeys.has(key), 'DUPLICATE_MATH'); mathKeys.add(key);
      } catch (cause) { throw new DocumentError('INVALID_MATH', `/blocks/${block.id}/tasks/${i}`, cause); }
    }
  }
  // This cached wire fragment also makes byte-budget checks independent of math size
  // on metadata/settings edits. Only newly built blocks are stringified/frozen.
  const json = '    ' + JSON.stringify(block, null, 2).replaceAll('\n', '\n    ');
  return { ids, count: block.tasks.length, json, bytes: encode.encode(json).length };
}
export function prepareBlock(block) {
  const info = inspectBlock(block, true); freeze(block); blocks.set(block, info); return block;
}
function envelope(doc) {
  record(doc);
  requireValue(doc.schemaVersion === SCHEMA_VERSION, 'UNSUPPORTED_SCHEMA', '/schemaVersion');
  fields(doc, ['schemaVersion', 'id', 'revision', 'metadata', 'settings', 'blocks']);
  id(doc.id, 'doc'); integer(doc.revision);
  const m = doc.metadata;
  fields(m, ['title', 'createdAt', 'updatedAt', 'variantNumber', 'derivedFrom']);
  text(m.title, 200, '/metadata/title', true); date(m.createdAt); date(m.updatedAt); integer(m.variantNumber, 1);
  if (m.derivedFrom !== null) { id(m.derivedFrom, 'doc'); requireValue(m.derivedFrom !== doc.id); }
  normalizeSettings(doc.settings);
  requireValue(Array.isArray(doc.blocks) && doc.blocks.length <= LIMITS.blocks, 'LIMIT_EXCEEDED', '/blocks');
  let count = 0;
  for (const b of doc.blocks) { requireValue(Array.isArray(b?.tasks), 'INVALID_DOCUMENT', '/tasks'); count += b.tasks.length; }
  requireValue(count <= LIMITS.tasks, 'LIMIT_EXCEEDED', '/tasks');
  return count;
}
function wire(doc, infos) {
  const head = JSON.stringify({ schemaVersion: doc.schemaVersion, id: doc.id, revision: doc.revision, metadata: doc.metadata, settings: doc.settings }, null, 2);
  const prefix = head.slice(0, -2) + ',\n  "blocks": [' + (infos.length ? '\n' : '');
  const suffix = infos.length ? '\n  ]\n}\n' : ']\n}\n';
  const size = encode.encode(prefix + suffix).length + infos.reduce((n, b) => n + b.bytes, 0) + Math.max(0, infos.length - 1) * 2;
  requireValue(size <= LIMITS.bytes, 'LIMIT_EXCEEDED', 'bytes');
  return { prefix, suffix, size };
}
function inspect(doc, trusted, previous) {
  const count = envelope(doc), infos = doc.blocks.map(b => trusted ? blocks.get(b) : inspectBlock(b, false));
  requireValue(infos.every(Boolean), 'UNVALIDATED_DOCUMENT');
  let ids;
  if (previous && doc.id === previous.id && doc.blocks === previous.blocks) ids = requireDocument(previous).ids;
  else {
    ids = new Set([doc.id]);
    for (const info of infos) for (const value of info.ids) { requireValue(!ids.has(value), 'ID_COLLISION'); ids.add(value); }
  }
  return { ids, count, infos, ...wire(doc, infos) };
}
export function publishDocument(doc, previous) {
  const info = inspect(doc, true, previous); freeze(doc); documents.set(doc, info); return doc;
}
export function readDocument(value) {
  jsonTree(value);
  record(value); requireValue(value.schemaVersion === SCHEMA_VERSION, 'UNSUPPORTED_SCHEMA', '/schemaVersion');
  // Old v1 drafts predate the mode/color fields; only presentation defaults are added.
  value.settings = normalizeSettings(value.settings);
  const info = inspect(value, false);
  freeze(value); value.blocks.forEach((b, i) => blocks.set(b, info.infos[i])); documents.set(value, info);
  return value;
}
/** Read-only validation; historical revisions are validated as snapshots, never replayed. */
export function validateDocument(value) {
  if (documents.has(value)) return [];
  try { jsonTree(value); inspect(value, false); return []; }
  catch (error) { return [{ code: error.code ?? 'INVALID_DOCUMENT', path: error.path ?? '', message: error.message }]; }
}
export function wireDocument(doc) {
  const info = requireDocument(doc);
  return info.prefix + info.infos.map(b => b.json).join(',\n') + info.suffix;
}
