import { createDocument, applyCommand } from '../../assets/js/generator/document/index.js';
export function environment() {
  let counter = 0, seed = 42;
  const calls = { ids: 0, seeds: 0, clocks: 0 };
  return { calls, env: {
    now: () => { calls.clocks++; return '2026-12-13T00:00:00.000Z'; },
    newId: kind => { calls.ids++; return `${kind}_00000000-0000-4000-8000-${(++counter).toString(16).padStart(12, '0')}`; },
    nextSeed: () => { calls.seeds++; return seed++; },
  } };
}
export const params = type => ({ difficulty: 'TEST', count: 5, ...(type === 'arithmetic' ? { operation: 'addition', format: 'mixed' } : {}) });
export const command = (doc, type, args, env) => applyCommand(doc, { type, documentId: doc.id, expectedRevision: doc.revision, ...args }, env);
export const add = (doc, type, env, extra = {}) => command(doc, 'addBlock', { blockType: type, params: { ...params(type), ...extra } }, env);
export function fixture(types = ['arithmetic']) {
  const { env, calls } = environment(); let doc = createDocument({}, env);
  for (const type of types) doc = add(doc, type, env);
  return { doc, env, calls };
}
