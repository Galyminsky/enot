import test from 'node:test';
import assert from 'node:assert/strict';
import { renderWordProblemEn } from '../../assets/js/generator/i18n/en/index.js';
import { movementScenarios, movementCapacity, generateMovementBlock } from '../../assets/js/generator/core/word-problems/movement.js';
import { geometryScenarios, geometryCapacity, generateGeometryBlock } from '../../assets/js/generator/core/word-problems/geometry.js';
import { shoppingScenarios, shoppingCapacity, generateShoppingBlock } from '../../assets/js/generator/core/word-problems/shopping.js';
import { workScenarios, workCapacity, generateWorkBlock } from '../../assets/js/generator/core/word-problems/work.js';
import { createDocument, applyCommand, createProjection } from '../../assets/js/generator/document/index.js';
const rng = seed => () => ((seed = (Math.imul(seed,1664525)+1013904223)>>>0)/2**32);
test('English covers all word scenarios and variants without changing answers or solution steps',()=>{
 for(const [scenarios,capacity,generate] of [[movementScenarios,movementCapacity,generateMovementBlock],[geometryScenarios,geometryCapacity,generateGeometryBlock],[shoppingScenarios,shoppingCapacity,generateShoppingBlock],[workScenarios,workCapacity,generateWorkBlock]])
  for(const difficulty of ['TEST','EASY','NORMAL','HARD'])
   for(const scenario of scenarios(difficulty)){
    const tasks=generate({difficulty,scenario,count:Math.min(40,capacity(difficulty,scenario))},rng(123));
    for(const task of tasks)for(const templateVariant of [0,1]){
      const v=renderWordProblemEn({...task,templateVariant});
      assert.doesNotMatch(JSON.stringify(v),/[\u0400-\u04ff]|undefined|null/);
      assert.equal(v.steps.length,task.solutionSteps.length);
      assert.equal(Number(v.answer.split(' ')[0]),task.answer);
      assert.deepEqual(v.steps.map(s=>s.result),task.solutionSteps.map(s=>s.result));
    }
   }
});
test('English document projection preserves mathematical identity and translates fractions',()=>{
 let doc=createDocument({title:'Math exercises',settings:{locale:'en'}});
 doc=applyCommand(doc,{ type:'addBlock', documentId:doc.id,expectedRevision:doc.revision,blockType:'fractions',params:{difficulty:'EASY',type:'mixed',count:8},seed:123 });
 const projection=createProjection(doc,{mode:'solutions'});
 assert.equal(projection.profile.locale,'en');
 assert.doesNotMatch(JSON.stringify(projection),/[\u0400-\u04ff]/);
 assert.equal(createProjection(doc,{locale:'ru',mode:'solutions'}).blocks[0].tasks[0].answer,projection.blocks[0].tasks[0].answer);
});
