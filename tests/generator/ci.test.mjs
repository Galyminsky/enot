import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('generator CI is independent and runs on branch pushes and main pull requests', () => {
  const workflow = readFileSync(new URL('../../.github/workflows/site-quality.yml', import.meta.url), 'utf8').replaceAll('\r\n', '\n');
  assert.match(workflow, /pull_request:\s*\n\s+branches: \[main\]/);
  assert.match(workflow, /push:\s*\n\s+branches: \[main, generator-math-core\]/);
  const job = workflow.match(/^  generator:\n([\s\S]*?)(?=^  \w+:|$(?![\s\S]))/m)?.[1];
  assert.ok(job, 'Missing independent generator job');
  assert.doesNotMatch(job, /^\s+needs:/m);
  assert.match(job, /node-version: '22'/);
  assert.match(job, /run: node --test tests\/generator\/\*\.test\.mjs/);
  assert.doesNotMatch(job, /continue-on-error:/);
});
