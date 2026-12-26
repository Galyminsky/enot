import test from 'node:test';
import assert from 'node:assert/strict';
import { generateMath } from '../../assets/js/generator/document/generators.js';
import { validateMath } from '../../assets/js/generator/document/snapshot.js';
import { renderWordProblem } from '../../assets/js/generator/i18n/ru/index.js';
import { renderWordProblemEn } from '../../assets/js/generator/i18n/en/index.js';
import * as movement from '../../assets/js/generator/core/word-problems/movement.js';
import * as geometry from '../../assets/js/generator/core/word-problems/geometry.js';
import * as shopping from '../../assets/js/generator/core/word-problems/shopping.js';
import * as work from '../../assets/js/generator/core/word-problems/work.js';

for (const [type, core] of Object.entries({ movement, geometry, shopping, work })) {
  test(type + ': all scenarios agree with independent solution steps and both locales', () => {
    for (const difficulty of ['TEST', 'EASY', 'NORMAL', 'HARD']) {
      for (const scenario of core[type + 'Scenarios'](difficulty)) {
        const count = Math.min(100, core[type + 'Capacity'](difficulty, scenario));
        const params = { difficulty, scenario, count };
        const keys = new Set();
        for (const math of generateMath(type, params, 417)) {
          keys.add(validateMath(type, math, params));
          for (const render of [renderWordProblem, renderWordProblemEn]) {
            const view = render(math);
            assert.doesNotMatch(JSON.stringify(view), /undefined|NaN/);
            assert.deepEqual(view.steps.map(s => [s.result, s.resultUnit]),
              math.solutionSteps.map(s => [s.result, s.resultUnit]));
            assert.ok(view.steps.every(s => s.unitLabel && s.explanation));
          }
        }
        assert.equal(keys.size, count);
      }
    }
  });
}
