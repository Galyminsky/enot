import test from 'node:test';
import assert from 'node:assert/strict';
import { renderWordProblem } from '../../assets/js/generator/i18n/ru/index.js';
import { t, formIndex, hours, expression, unitLabel } from '../../assets/js/generator/i18n/ru/common.js';
import { strings } from '../../assets/js/generator/i18n/ru/strings.js';
import { shoppingQuantity } from '../../assets/js/generator/i18n/ru/shopping.js';
import { workQuantity } from '../../assets/js/generator/i18n/ru/work.js';
import { movementScenarios, movementCapacity, generateMovementBlock } from '../../assets/js/generator/core/word-problems/movement.js';
import { geometryScenarios, geometryCapacity, generateGeometryBlock } from '../../assets/js/generator/core/word-problems/geometry.js';
import { shoppingScenarios, shoppingCapacity, generateShoppingBlock } from '../../assets/js/generator/core/word-problems/shopping.js';
import { workScenarios, workCapacity, generateWorkBlock } from '../../assets/js/generator/core/word-problems/work.js';

const levels = ['TEST', 'EASY', 'NORMAL', 'HARD'];
const modules = [
  ['MOVEMENT', movementScenarios, movementCapacity, generateMovementBlock, 6],
  ['GEOMETRY', geometryScenarios, geometryCapacity, generateGeometryBlock, 14],
  ['SHOPPING', shoppingScenarios, shoppingCapacity, generateShoppingBlock, 6],
  ['WORK', workScenarios, workCapacity, generateWorkBlock, 7],
];
const seed = n => () => ((n = (Math.imul(n, 1664525) + 1013904223) >>> 0) / 2 ** 32);
function clean(text) {
  assert.ok(typeof text === 'string' && text.trim().length > 0);
  assert.ok(!/%\d+\$[ds]|undefined|\bNaN\b|\bnull\b/.test(text), text);
}
function conditionNumbers(task) {
  const d = task.data;
  switch (task.category) {
    case 'MOVEMENT': return Object.values(d);
    case 'GEOMETRY': {
      const numbers = [];
      function collect(obj) { for (const v of Object.values(obj)) if (typeof v === 'number') numbers.push(v); else if (v && typeof v === 'object') collect(v); }
      collect(d); return numbers;
    }
    case 'SHOPPING':
      if (task.scenario === 'PRICE') return [d.quantity,d.cost];
      if (task.scenario === 'QUANTITY') return [d.price,d.cost];
      if (d.line) return [d.line.quantity,d.line.price,...(d.paid === undefined ? [] : [d.paid])];
      { const b=d.basket ?? d; return [b.first.quantity,b.first.price,b.second.quantity,b.second.price,...(d.budget === undefined ? [] : [d.budget])]; }
    case 'WORK': {
      const numbers=[];
      function collect(obj) { for (const v of Object.values(obj)) if(typeof v==='number')numbers.push(v);else if(v&&typeof v==='object')collect(v); }
      collect(d); return numbers;
    }
  }
}
function verify(task, text) {
  assert.equal(text.templateVariant, task.templateVariant);
  for (const value of [text.statement,text.direction,text.hint,text.answer,text.explanation]) clean(value);
  const numbers = (text.statement.match(/\d+/g) ?? []).map(Number);
  for (const n of conditionNumbers(task)) assert.ok(numbers.includes(n), 'Missing condition number '+n+': '+text.statement);
  assert.equal(text.steps.length, task.solutionSteps.length);
  for (const [i, step] of text.steps.entries()) {
    const math = task.solutionSteps[i];
    for(const k of ['question','formula','label','reason','hint','expression','unitLabel','explanation'])clean(step[k]);
    assert.equal(step.expression,expression(math));assert.equal(step.result,math.result);
    assert.equal(step.resultUnit,math.resultUnit);assert.equal(step.unitLabel,unitLabel(math.resultUnit));
    assert.ok(step.explanation.includes(step.expression+' = '+math.result+' '));
    assert.ok(text.explanation.includes((i+1)+'. '+step.explanation));
  }
  assert.ok(text.answer.startsWith(String(task.answer)+' '));
}
for (const [category, scenarios, capacity, generate, total] of modules) {
  test(category+' every scenario, both templates, conditions and solutions', () => {
    const seen = new Set();
    for(const difficulty of levels)for(const scenario of scenarios(difficulty)){
      const tasks=generate({difficulty,scenario,count:Math.min(512,capacity(difficulty,scenario))},seed(37));
      const contexts=new Set();
      for(const task of tasks){
        const snapshot=JSON.stringify(task);
        const variants=[0,1].map(templateVariant=>{
          const input={...task,templateVariant};
          const result=renderWordProblem(input);verify(input,result);
          assert.deepEqual(renderWordProblem(input),result);
          seen.add(scenario+':'+templateVariant);
          return result;
        });
        assert.notEqual(variants[0].statement,variants[1].statement);
        assert.deepEqual(variants[0].steps,variants[1].steps);
        assert.equal(JSON.stringify(task),snapshot);
        contexts.add(task.context ?? task.firstObject);
      }
      if(category==='GEOMETRY'||category==='WORK')assert.equal(contexts.size,5);
    }
    assert.equal(seen.size,total*2);
  });
}
test('all 66 source templates are present and positional formatting is strict',()=>{
  assert.equal(Object.keys(strings).filter(k=>/_[01]$/.test(k)).length,66);
  assert.equal(t('movement_hours',3,'часа'),'3 часа');
  assert.throws(()=>t('movement_hours',3),TypeError);
  assert.throws(()=>t('movement_hours','3','часа'),TypeError);
  assert.throws(()=>t('missing'),RangeError);
});
test('Russian number forms, singular accusative and harvest units',()=>{
  for(const [n,index] of [[0,2],[1,0],[2,1],[4,1],[5,2],[11,2],[12,2],[14,2],[21,0],[22,1],[25,2],[111,2],[121,0]])assert.equal(formIndex(n),index);
  assert.equal(hours(21),'21 час');assert.equal(hours(14),'14 часов');
  assert.equal(shoppingQuantity('RULER',1,true),'1 линейку');
  assert.equal(shoppingQuantity('PEN',21,true),'21 ручку');
  assert.equal(shoppingQuantity('NOTEBOOK',4),'4 тетради');
  assert.equal(workQuantity('CRAFTS',21,true),'21 поделку');
  assert.equal(workQuantity('PACKAGES',1,true),'1 упаковку');
  assert.equal(workQuantity('HARVEST',0),'0 кг яблок');
  assert.equal(workQuantity('TREES',12),'12 деревьев');
  assert.throws(()=>formIndex(-1),RangeError);
});
test('zero remainder and zero change receive explicit explanations',()=>{
  for(const [scenario,difficulty] of [['CHANGE','EASY'],['REMAINDER','HARD']]){
    const task=generateShoppingBlock({difficulty,scenario,count:Math.min(512,shoppingCapacity(difficulty,scenario))},seed(3)).find(t=>t.answer===0);
    assert.ok(task);const text=renderWordProblem(task);
    assert.ok(text.steps.at(-1).reason.includes(scenario==='CHANGE'?'Сдача равна нулю':'Денег не осталось'));
  }
  const task=generateWorkBlock({difficulty:'HARD',scenario:'REMAINING',count:512},seed(3)).find(t=>t.answer===0);
  assert.ok(task);assert.ok(renderWordProblem(task).steps.at(-1).reason.includes('Остаток равен нулю'));
});
test('source sample and invalid variant/category',()=>{
  const task={category:'MOVEMENT',difficulty:'TEST',scenario:'DISTANCE',firstObject:'PEDESTRIAN',secondObject:null,templateVariant:0,data:{speedKmPerHour:4,timeHours:3},answer:12,answerUnit:'KILOMETERS',solutionSteps:[{operation:'multiplication',left:4,right:3,result:12,resultUnit:'KILOMETERS'}]};
  const text=renderWordProblem(task);
  assert.equal(text.statement,'Пешеход шёл 3 часа со скоростью 4 км/ч. Скорость не менялась. Сколько километров он преодолел?');
  assert.equal(text.answer,'12 км');
  assert.throws(()=>renderWordProblem({...task,templateVariant:2}),RangeError);
  assert.throws(()=>renderWordProblem({...task,category:'toString'}),RangeError);
});
