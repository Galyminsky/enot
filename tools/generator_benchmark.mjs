// Test-only local benchmark. No runtime dependencies; each cold sample uses a fresh process.
// Usage: node tools/generator_benchmark.mjs [root] [repetitions=5]
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { cpus } from 'node:os';
const cases = [
  ['equations', 'generateEquationBlock', 'TEST', 'mixed'],
  ['equations', 'generateEquationBlock', 'EASY', 'mixed'],
  ['comparison', 'generateComparisonBlock', 'NORMAL'],
  ['comparison', 'generateComparisonBlock', 'HARD'],
  ['word-problems/geometry', 'generateGeometryBlock', 'HARD', 'mixed'],
  ['word-problems/geometry', 'generateGeometryBlock', 'HARD', 'COMPARE_RECTANGLE_AREAS'],
];
if (process.argv[2] === '--sample') {
  const [root, index] = process.argv.slice(3);
  const [file, name, difficulty, selection] = cases[Number(index)];
  const m = await import(pathToFileURL(resolve(root, 'assets/js/generator/core', file + '.js')));
  const settings = { difficulty, count: 30, ...(name === 'generateEquationBlock' ? { template: selection } : selection ? { scenario: selection } : {}) };
  const seeded = n => () => ((n = (Math.imul(n, 1664525) + 1013904223) >>> 0) / 2 ** 32);
  global.gc(); const before = process.memoryUsage().heapUsed;
  const t = performance.now(); let result = m[name](settings, seeded(7));
  const cold = performance.now() - t, allocated = process.memoryUsage().heapUsed - before;
  result = null; global.gc(); const retained = process.memoryUsage().heapUsed - before;
  const warmBefore = process.memoryUsage().heapUsed;
  result = m[name](settings, seeded(7));
  const warmAllocated = process.memoryUsage().heapUsed - warmBefore;
  result = null; global.gc();
  const warm = [];
  for (let i = 0; i < 100; i++) {
    const t = performance.now(); result = m[name](settings, seeded(i));
    warm.push(performance.now() - t); result = null;
  }
  global.gc(); warm.sort((a, b) => a - b);
  console.log(JSON.stringify({ cold, median: warm[50], p95: warm[94], allocatedMiB: allocated / 2 ** 20,
    retainedMiB: retained / 2 ** 20, warmAllocatedMiB: warmAllocated / 2 ** 20,
    after100MiB: (process.memoryUsage().heapUsed - before) / 2 ** 20 }));
} else {
  const root = resolve(process.argv[2] ?? '.'), repetitions = Number(process.argv[3] ?? 5);
  if (!Number.isSafeInteger(repetitions) || repetitions < 1) throw new RangeError('Invalid repetitions');
  console.log(JSON.stringify({ root, node: process.version, cpu: cpus()[0].model, repetitions, count: 30, warmSamples: 100 }));
  for (const [index, entry] of cases.entries()) {
    const samples = [];
    for (let i = 0; i < repetitions; i++) {
      const child = spawnSync(process.execPath, ['--expose-gc', fileURLToPath(import.meta.url), '--sample', root, String(index)], { encoding: 'utf8' });
      if (child.status !== 0) throw new Error(child.stderr || child.stdout);
      samples.push(JSON.parse(child.stdout));
    }
    const median = key => samples.map(s => s[key]).sort((a, b) => a - b)[Math.floor(samples.length / 2)];
    console.log(JSON.stringify({ case: entry.join(':'), cold: median('cold'), warm: median('median'), p95: median('p95'),
      allocatedMiB: median('allocatedMiB'), retainedMiB: median('retainedMiB'), warmAllocatedMiB: median('warmAllocatedMiB'),
      after100MiB: median('after100MiB'), samples }));
  }
}
