import { SCHEMA_VERSION, CORE_REVISION, RNG_ALGORITHM, LIMITS, fields, record, integer, id, date, text, normalizeSettings, equal, requireValue } from './contracts.js';
import { normalizeParams, generateMath } from './generators.js';
import { validateMath } from './snapshot.js';
import { requireDocument, prepareBlock, publishDocument } from './validation.js';

function environment(env = {}) {
  fields(env, [], ['now', 'newId', 'nextSeed']);
  const crypto = globalThis.crypto;
  const resolved = {
    now: env.now ?? (() => new Date().toISOString()),
    newId: env.newId ?? (kind => { requireValue(typeof crypto?.randomUUID === 'function', 'ENTROPY_UNAVAILABLE'); return `${kind}_${crypto.randomUUID()}`; }),
    nextSeed: env.nextSeed ?? (() => { requireValue(typeof crypto?.getRandomValues === 'function', 'ENTROPY_UNAVAILABLE'); return crypto.getRandomValues(new Uint32Array(1))[0]; }),
  };
  requireValue(Object.values(resolved).every(f => typeof f === 'function'), 'INVALID_ENV');
  return resolved;
}
function idsFactory(env, existing = new Set()) {
  const added = new Set();
  return kind => {
    const value = id(env.newId(kind), kind);
    requireValue(!existing.has(value) && !added.has(value), 'ID_COLLISION'); added.add(value); return value;
  };
}
function seedFor(env, explicit, previous, different = false) {
  let seed = integer(explicit === undefined ? env.nextSeed() : explicit, 0, 0xffffffff);
  if (different && seed === previous) {
    requireValue(explicit === undefined, 'INVALID_VARIANT_SEEDS'); seed = (seed + 1) >>> 0;
  }
  return seed;
}
function block(type, params, seed, newId, blockId) {
  const math = generateMath(type, params, seed);
  return prepareBlock({ id: blockId ?? newId('blk'), type, params,
    generation: { coreRevision: CORE_REVISION, rngAlgorithm: RNG_ALGORITHM, seed },
    tasks: math.map(value => ({ id: newId('tsk'), math: value })) });
}
function resizeBlock(source, params, newId) {
  const tasks = source.tasks.slice(0, params.count);
  if (tasks.length < params.count) {
    const math = generateMath(source.type, params, source.generation.seed);
    if (tasks.every((task, i) => equal(task.math, math[i]))) {
      for (const value of math.slice(tasks.length)) tasks.push({ id: newId('tsk'), math: value });
    } else {
      // Historical snapshots can have a different draw order. Keep their
      // exercises and exclude equivalent facts even if the operands swap.
      const key = value => validateMath(source.type, value, params);
      const used = new Set(tasks.map(task => key(task.math)));
      for (const value of math) {
        if (used.has(key(value))) continue;
        tasks.push({ id: newId('tsk'), math: value });
        if (tasks.length === params.count) break;
      }
    }
  }
  return prepareBlock({ ...source, params, tasks });
}
function budget(document, count, removed = 0, addedBlocks = 0) {
  requireValue(document.blocks.length + addedBlocks <= LIMITS.blocks
    && requireDocument(document).count - removed + count <= LIMITS.tasks, 'LIMIT_EXCEEDED');
}
/** Create a new empty document. Env is runtime-only and injectable in tests. */
export function createDocument(options = {}, inputEnv) {
  fields(options, [], ['title', 'settings']); const env = environment(inputEnv), newId = idsFactory(env);
  const now = date(env.now());
  return publishDocument({ schemaVersion: SCHEMA_VERSION, id: newId('doc'), revision: 0,
    metadata: { title: text(options.title ?? '', 200, '', true), createdAt: now, updatedAt: now, variantNumber: 1, derivedFrom: null },
    settings: normalizeSettings(options.settings), blocks: [] });
}

/** Atomic immutable command. A failed call never publishes a partial document.
 * Commands target block IDs. Duplicate generates fresh math; unchanged branches share identity.
 */
export function applyCommand(document, command, inputEnv) {
  const info = requireDocument(document);
  record(command);
  const common = ['type', 'documentId', 'expectedRevision'];
  const allowed = {
    addBlock: [['blockType', 'params'], ['seed', 'beforeBlockId']],
    editBlock: [['blockId', 'params'], []],
    regenerateBlock: [['blockId'], ['params', 'seed']], duplicateBlock: [['blockId'], ['seed', 'beforeBlockId']],
    removeBlock: [['blockId'], []], moveBlock: [['blockId', 'beforeBlockId'], []],
    updateSettings: [['settings'], []], updateMetadata: [['title'], []], createVariant: [[], ['seedsByBlockId']],
  };
  requireValue(typeof command.type === 'string' && Object.hasOwn(allowed, command.type), 'INVALID_COMMAND');
  fields(command, [...common, ...allowed[command.type][0]], allowed[command.type][1]);
  requireValue(command.documentId === document.id, 'DOCUMENT_MISMATCH');
  requireValue(command.expectedRevision === document.revision, 'REVISION_CONFLICT');
  const locate = value => {
    const index = document.blocks.findIndex(b => b.id === value);
    requireValue(index >= 0, 'BLOCK_NOT_FOUND', String(value)); return index;
  };
  const before = value => value == null ? document.blocks.length : locate(value);
  let nextBlocks = document.blocks, settings = document.settings, metadata = document.metadata;
  // Resolve preconditions and no-ops before calling clocks, ID or random factories.
  let index, position, params;
  if (Object.hasOwn(command, 'blockId')) index = locate(command.blockId);
  if (Object.hasOwn(command, 'beforeBlockId') && command.beforeBlockId !== null) position = before(command.beforeBlockId);
  if (command.type === 'updateSettings') { settings = normalizeSettings(command.settings); if (equal(settings, document.settings)) return document; }
  if (command.type === 'updateMetadata') { const title = text(command.title, 200, '', true); if (title === metadata.title) return document; metadata = { ...metadata, title }; }
  if (command.type === 'moveBlock') {
    requireValue(command.beforeBlockId === null || typeof command.beforeBlockId === 'string', 'INVALID_POSITION');
    position = before(command.beforeBlockId);
    if (position === index || position === index + 1) return document;
  }
  if (command.type === 'addBlock') {
    params = normalizeParams(command.blockType, command.params); budget(document, params.count, 0, 1);
  }
  if (['editBlock', 'regenerateBlock', 'duplicateBlock'].includes(command.type)) {
    const source = document.blocks[index];
    // A historical snapshot remains editable even if its old params are no longer
    // generated today. Only explicit regeneration of that block requires current params.
    params = normalizeParams(source.type, command.type === 'editBlock' ? command.params : command.params ?? source.params);
    if (command.type === 'editBlock' && equal(source.params, params)) return document;
    const duplicate = command.type === 'duplicateBlock';
    budget(document, params.count, duplicate ? 0 : source.tasks.length, duplicate ? 1 : 0);
  }
  if (command.type === 'createVariant') {
    requireValue(document.blocks.length > 0, 'EMPTY_DOCUMENT');
    if (command.seedsByBlockId !== undefined) fields(command.seedsByBlockId, document.blocks.map(b => b.id));
    params = document.blocks.map(b => normalizeParams(b.type, b.params));
    if (command.seedsByBlockId) for (const b of document.blocks) {
      const seed = integer(command.seedsByBlockId[b.id], 0, 0xffffffff);
      requireValue(seed !== b.generation.seed, 'INVALID_VARIANT_SEEDS');
    }
  }
  const env = environment(inputEnv), newId = idsFactory(env, info.ids);
  switch (command.type) {
    case 'addBlock': {
      const made = block(command.blockType, params, seedFor(env, command.seed), newId);
      nextBlocks = document.blocks.slice(); nextBlocks.splice(before(command.beforeBlockId), 0, made); break;
    }
    case 'editBlock': case 'regenerateBlock': case 'duplicateBlock': {
      const source = document.blocks[index], duplicate = command.type === 'duplicateBlock';
      const resize = command.type === 'editBlock' && equal(params, { ...source.params, count: params.count });
      const made = resize ? resizeBlock(source, params, newId)
        : block(source.type, params, seedFor(env, command.seed, source.generation.seed, duplicate || command.seed === undefined),
          newId, duplicate ? undefined : source.id);
      nextBlocks = document.blocks.slice();
      if (duplicate) nextBlocks.splice(command.beforeBlockId === undefined ? index + 1 : before(command.beforeBlockId), 0, made);
      else nextBlocks[index] = made;
      break;
    }
    case 'removeBlock': nextBlocks = document.blocks.filter((_, i) => i !== index); break;
    case 'moveBlock': {
      nextBlocks = document.blocks.slice(); const [moving] = nextBlocks.splice(index, 1);
      nextBlocks.splice(position > index ? position - 1 : position, 0, moving); break;
    }
    case 'createVariant': {
      const made = document.blocks.map((b, i) => block(b.type, params[i], seedFor(env, command.seedsByBlockId?.[b.id], b.generation.seed, true), newId));
      const now = date(env.now());
      return publishDocument({ schemaVersion: SCHEMA_VERSION, id: newId('doc'), revision: 0,
        metadata: { ...metadata, variantNumber: integer(metadata.variantNumber + 1, 1), derivedFrom: document.id, createdAt: now, updatedAt: now },
        settings, blocks: made });
    }
  }
  return publishDocument({ ...document, revision: integer(document.revision + 1),
    metadata: { ...metadata, updatedAt: date(env.now()) }, settings, blocks: nextBlocks }, document);
}
