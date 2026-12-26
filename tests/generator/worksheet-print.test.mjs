import test from 'node:test';
import assert from 'node:assert/strict';
import { createDocument, createProjection, BLOCK_TYPES } from '../../assets/js/generator/document/index.js';
import { PAPER, buildPrintPages } from '../../assets/js/generator/print-layout.js';
import { environment, add } from './document-helpers.mjs';

// Deterministic text metrics exercise layout and pagination without a browser.
// Browser smoke tests separately check the actual Nunito metrics and PDF pixels.
const measure = (value, size) => [...value].length * size * .58;
function pages(doc, mode, colorMode, locale) {
  const original = globalThis.document;
  globalThis.document = { createElement: () => ({ getContext: () => ({
    font: '', measureText(value) { return { width: measure(value, Number(this.font.match(/(\d+(?:\.\d+)?)px/)[1])) }; }
  }) }) };
  try {
    return buildPrintPages(doc, createProjection(doc, { mode, colorMode, locale }),
      { name: true, class: true, date: true }, b => b.type, () => '');
  } finally { globalThis.document = original; }
}

test('A4 print keeps order and bounds for mixed worksheets, answers and solutions in both languages', () => {
  const { env } = environment();
  let doc = createDocument({}, env);
  for (const type of BLOCK_TYPES) doc = add(doc, type, env, { count: 7, difficulty: 'HARD' });
  const original = JSON.stringify(doc);
  for (const locale of ['ru', 'en']) for (const mode of ['worksheet', 'answers', 'solutions'])
    for (const colorMode of ['color', 'monochrome']) {
      const result = pages(doc, mode, colorMode, locale);
      assert.deepEqual(result.flatMap(p => p.taskNumbers), Array.from({ length: 56 }, (_, i) => i+1));
      for (const page of result) {
        assert.ok(page.taskNumbers.length);
        for (const o of page.ops) {
          assert.ok(o.y >= PAPER.margin - 1 && o.y <= PAPER.height-PAPER.margin+1, JSON.stringify(o));
          const w = o.kind === 'text' ? measure(o.value, o.size) : o.w || 0;
          const x = o.x - (o.align === 'center' ? w/2 : o.align === 'right' ? w : 0);
          assert.ok(x >= PAPER.margin - 1 && x+w <= PAPER.width-PAPER.margin+1, JSON.stringify(o));
          if (o.kind === 'rect' || o.kind === 'logo') assert.ok(o.y+o.h <= PAPER.height-PAPER.margin+1);
          if (o.kind === 'line') assert.ok(o.x2 <= PAPER.width-PAPER.margin+1 && o.y2 <= PAPER.height-PAPER.margin+1);
          if (colorMode === 'monochrome') for (const color of [o.color, o.stroke].filter(Boolean))
            assert.match(color, /^#([0-9a-f]{2})\1\1$/i);
        }
      }
    }
  assert.equal(JSON.stringify(doc), original);
});

test('fraction identification retains the same diagram on worksheets and solutions', () => {
  const { env } = environment();
  const doc = add(createDocument({}, env), 'fractions', env, { count: 3 });
  for (const locale of ['ru', 'en']) for (const colorMode of ['color', 'monochrome']) {
    const diagrams = mode => pages(doc, mode, colorMode, locale).flatMap(p => p.ops.filter(o => o.kind === 'rect').map(o => o.color));
    assert.deepEqual(diagrams('solutions'), diagrams('worksheet'));
    assert.equal(diagrams('worksheet').length, doc.blocks[0].tasks.reduce((n,t) => n+t.math.totalParts, 0));
  }
});

test('word problem solutions contain every explanation once and answer lines clear their labels', () => {
  const { env } = environment();
  const doc = add(createDocument({}, env), 'movement', env, { count: 2, difficulty: 'HARD' });
  for (const locale of ['ru','en']) {
    const sol = pages(doc, 'solutions', 'color', locale);
    const view = createProjection(doc, { mode:'solutions', locale });
    const labels = sol.flatMap(p => p.ops.filter(o => o.kind === 'text').map(o => o.value)).join(' ');
    for (const task of view.blocks[0].tasks) for (const step of task.steps)
      assert.ok(labels.includes(step.explanation), step.explanation);
    let answers = 0;
    for (const page of pages(doc, 'worksheet', 'color', locale)) for (const o of page.ops) {
      if (o.kind !== 'text' || !['Ответ:', 'Answer:'].includes(o.value)) continue;
      answers++;
      assert.ok(page.ops.some(l => l.kind === 'line' && l.y === o.y+3 && l.x >= o.x+measure(o.value,o.size)+9));
    }
    assert.equal(answers, 2);
  }
});
