import assert from 'node:assert/strict';
import test from 'node:test';
import { normalizeParams, generateMath } from '../../assets/js/generator/document/generators.js';
import { validateMath } from '../../assets/js/generator/document/snapshot.js';
import { movementScenarios } from '../../assets/js/generator/core/word-problems/movement.js';
import { geometryScenarios } from '../../assets/js/generator/core/word-problems/geometry.js';
import { shoppingScenarios } from '../../assets/js/generator/core/word-problems/shopping.js';
import { workScenarios } from '../../assets/js/generator/core/word-problems/work.js';

const elementary = ['X_PLUS_A', 'A_PLUS_X', 'X_MINUS_A', 'A_MINUS_X'];
const fractions = ['identify-fraction', 'numerator', 'denominator', 'compare',
    'reduce', 'addition', 'subtraction', 'to-mixed-number', 'mixed'];
const equations = [...elementary, 'ADD_RESULT', 'SUBTRACT_RESULT', 'X_TIMES_A',
    'A_TIMES_X', 'MULTIPLY_RESULT', 'X_DIV_A', 'A_DIV_X', 'DIVIDE_RESULT', 'mixed',
    ...['NORMAL', 'HARD'].flatMap(level => Array.from({ length: 8 }, (_, i) => level + '_' + (i + 1)))];

function available(type, options, difficulty) {
    return options.flatMap(option => {
        const params = { difficulty, count: 1, ...option };
        try {
            return [normalizeParams(type, params)];
        } catch (error) {
            assert.equal(error.code, 'INVALID_PARAMS');
            return [];
        }
    });
}

test('Generated tasks satisfy the stored mathematics for every supported setting', t => {
    const matrix = {};
    for (const difficulty of ['TEST', 'EASY', 'NORMAL', 'HARD']) {
        const options = {
            arithmetic: ['addition', 'subtraction', 'multiplication', 'division'].flatMap(operation =>
                ['result', 'missing-operand', 'mixed'].map(format => ({ operation, format }))),
            comparison: [{}],
            fractions: fractions.map(type => ({ type })),
            equations: equations.map(template => ({ template })),
            movement: ['mixed', ...movementScenarios(difficulty)].map(scenario => ({ scenario })),
            geometry: ['mixed', ...geometryScenarios(difficulty)].map(scenario => ({ scenario })),
            shopping: ['mixed', ...shoppingScenarios(difficulty)].map(scenario => ({ scenario })),
            work: ['mixed', ...workScenarios(difficulty)].map(scenario => ({ scenario })),
        };
        for (const [type, choices] of Object.entries(options)) {
            const paramsList = available(type, choices, difficulty);
            assert.ok(paramsList.length, type + ' ' + difficulty);
            const result = matrix[type] ??= { configurations: 0, tasks: 0 };
            result.configurations += paramsList.length;
            for (const params of paramsList) {
                // Small catalogs can have fewer than five distinct tasks.
                const [batch] = [5, 4, 3, 2, 1].flatMap(count => available(type, [{ ...params, count }], difficulty));
                for (const seed of [1, 19, 91, 313]) {
                    const tasks = generateMath(type, batch, seed);
                    const keys = tasks.map(task => validateMath(type, task, batch));
                    assert.equal(new Set(keys).size, batch.count, JSON.stringify(batch));
                    result.tasks += tasks.length;
                }
            }
        }
    }
    t.diagnostic(JSON.stringify(matrix));
});
