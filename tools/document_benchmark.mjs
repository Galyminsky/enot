// Dependency-free document-layer benchmark. Run: node --expose-gc tools/document_benchmark.mjs
import { performance } from 'node:perf_hooks';
import { cpus } from 'node:os';
import { createDocument, applyCommand, serializeDocument, deserializeDocument, createProjection, paginateDocument, isPageSetCurrent } from '../assets/js/generator/document/index.js';
let sequence = 0;
const env = { newId: kind => `${kind}_00000000-0000-4000-8000-${(++sequence).toString(16).padStart(12, '0')}`, nextSeed: () => 42, now: () => '2026-12-13T00:00:00.000Z' };
const command = (d, type, fields) => applyCommand(d, { type, documentId: d.id, expectedRevision: d.revision, ...fields }, env);
const elapsed = fn => { const start = performance.now(), value = fn(); return { value, ms: performance.now() - start }; };
console.log(JSON.stringify({ node: process.version, cpu: cpus()[0].model, units: 'milliseconds; MiB = 2^20 bytes' }));
for (const count of [30, 1000, 10000]) {
  global.gc?.(); const before = process.memoryUsage().heapUsed;
  const empty = createDocument({}, env);
  const generated = elapsed(() => command(empty, 'addBlock', { blockType: 'comparison', params: { difficulty: 'NORMAL', count }, seed: 42 }));
  let document = generated.value; global.gc?.(); const retainedMiB = (process.memoryUsage().heapUsed - before) / 2 ** 20;
  const edits = [];
  for (let i = 0; i < 1000; i++) {
    const result = elapsed(() => command(document, 'updateSettings', { settings: { ...document.settings, colorMode: i % 2 ? 'color' : 'monochrome' } }));
    if (result.value.blocks !== document.blocks) throw new Error('Structural sharing lost');
    document = result.value; edits.push(result.ms);
  }
  edits.sort((a, b) => a - b);
  const wire = elapsed(() => serializeDocument(document));
  const restored = elapsed(() => deserializeDocument(wire.value));
  const projected = elapsed(() => createProjection(document, { mode: 'solutions' }));
  const config = { measureTask: () => 6, measureHeading: () => 4, metricsVersion: 'benchmark-1' };
  const layout = elapsed(() => paginateDocument(document, config));
  const checks = elapsed(() => { for (let i = 0; i < 1000; i++) if (!isPageSetCurrent(layout.value, document, config)) throw Error('Stale layout'); });
  console.log(JSON.stringify({ count, generateMs: generated.ms, editMedianMs: edits[500], editP95Ms: edits[949],
    serializeMs: wire.ms, jsonBytes: new TextEncoder().encode(wire.value).length, restoreMs: restored.ms,
    solutionProjectionMs: projected.ms, paginateMs: layout.ms, pageCount: layout.value.pages.length,
    thousandProfileChecksMs: checks.ms, retainedMiB }));
}
