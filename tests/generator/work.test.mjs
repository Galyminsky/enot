import test from 'node:test';
import assert from 'node:assert/strict';
import { workScenarios, workCapacity, generateWorkBlock } from '../../assets/js/generator/core/word-problems/work.js';
import { solutionKey } from '../../assets/js/generator/core/word-problems/solution.js';

const levels = {
  TEST: [2,8,1,4,{VOLUME:50,PRODUCTIVITY:56,TIME:28},134],
  EASY: [5,15,2,6,{VOLUME:108,PRODUCTIVITY:110,TIME:55},273],
  NORMAL: [8,20,2,4,{JOINT_PRODUCTIVITY:182,JOINT_WORK:546},728],
  HARD: [12,30,2,6,{JOINT_WORK:1900,JOINT_TIME:1900,REMAINING:191900},195700],
};
const contexts = ['DETAILS','HARVEST','TREES','CRAFTS','PACKAGES'];
const seeded = n => () => ((n = (Math.imul(n,1664525)+1013904223)>>>0)/2**32);
const basic = ['VOLUME','PRODUCTIVITY','TIME'];
function reference(s,a,b,t,r,harvest) {
  const v=harvest?'KILOGRAMS':'PIECES',p=harvest?'KILOGRAMS_PER_HOUR':'PIECES_PER_HOUR';
  const joint=['addition',a,b,p], work=['multiplication',a+b,t,v];
  switch(s) {
    case 'VOLUME': return [['multiplication',a,t,v]];
    case 'PRODUCTIVITY': return [['division',a*t,t,p]];
    case 'TIME': return [['division',a*t,a,'HOURS']];
    case 'JOINT_PRODUCTIVITY': return [joint];
    case 'JOINT_WORK': return [joint,work];
    case 'JOINT_TIME': return [joint,['division',(a+b)*t,a+b,'HOURS']];
    case 'REMAINING': return [joint,work,['subtraction',(a+b)*t+r,(a+b)*t,v]];
  }
}
function key(steps) {
  return steps.map(([op,a,b,u])=>op+':'+u+':'+(['addition','multiplication'].includes(op)?[Math.min(a,b),Math.max(a,b)]:[a,b]).join(',')).join('|');
}
function independentCatalog(level,s) {
  const [min,max,minT,maxT]=levels[level],out=new Set();
  for(let a=min;a<=max;a++)for(let b=min;b<=max;b++)for(let t=minT;t<=maxT;t++)for(const harvest of [false,true]) {
    if(basic.includes(s)&&b!==min)continue;
    if(s==='JOINT_PRODUCTIVITY'&&t!==minT)continue;
    for(let r=0;r<=(s==='REMAINING'?100:0);r++)out.add(key(reference(s,a,b,t,r,harvest)));
  }
  return out;
}
function hourly(a,b,t) {let total=0;for(let h=0;h<t;h++){total+=a;total+=b;}return total;}
function check(task,level) {
  const [min,max,minT,maxT,caps]=levels[level];
  const {scenario:s,data:d,context,answer,answerUnit,solutionSteps:steps}=task;
  assert.equal(task.category,'WORK');assert.equal(task.difficulty,level);assert.ok(Object.hasOwn(caps,s));
  assert.ok(contexts.includes(context));assert.ok([0,1].includes(task.templateVariant));
  const v=context==='HARVEST'?'KILOGRAMS':'PIECES',p=context==='HARVEST'?'KILOGRAMS_PER_HOUR':'PIECES_PER_HOUR';
  let a,b=0,t=minT,r=0,unit=v,expected;
  if(s==='VOLUME'){a=d.productivity;t=d.hours;expected=hourly(a,0,t);}
  else if(s==='PRODUCTIVITY'){a=answer;t=d.hours;unit=p;assert.equal(hourly(a,0,t),d.volume);expected=a;}
  else if(s==='TIME'){a=d.productivity;t=answer;unit='HOURS';assert.equal(hourly(a,0,t),d.volume);expected=t;}
  else {
    const joint=s==='JOINT_PRODUCTIVITY'?d:s==='REMAINING'?d.work.productivity:d.productivity;
    a=joint.first;b=joint.second;
    if(s==='JOINT_PRODUCTIVITY'){unit=p;expected=hourly(a,b,1);}
    else if(s==='JOINT_TIME'){t=answer;unit='HOURS';assert.equal(hourly(a,b,t),d.volume);expected=t;}
    else if(s==='JOINT_WORK'){t=d.hours;expected=hourly(a,b,t);}
    else {t=d.work.hours;r=d.totalVolume-hourly(a,b,t);assert.ok(Number.isInteger(r)&&r>=0&&r<=100);expected=r;}
    assert.ok(Number.isInteger(b)&&b>=min&&b<=max);
  }
  assert.ok(Number.isInteger(a)&&a>=min&&a<=max);assert.ok(Number.isInteger(t)&&t>=minT&&t<=maxT);
  assert.equal(answer,expected);assert.equal(answerUnit,unit);
  assert.deepEqual(steps.map(({operation,left,right,resultUnit})=>[operation,left,right,resultUnit]),reference(s,a,b,t,r,context==='HARVEST'));
  for(const {operation:op,left:x,right:y,result:z} of steps){
    assert.ok(Number.isInteger(z)&&z>=0);
    if(op==='addition')assert.equal(z,x+y);else if(op==='subtraction')assert.equal(z+y,x);else if(op==='multiplication')assert.equal(z,x*y);else {assert.equal(op,'division');assert.equal(z*y,x);}
  }
  assert.equal(steps.at(-1).result,answer);assert.equal(steps.at(-1).resultUnit,unit);
  function verify(obj){for(const [k,value] of Object.entries(obj)){if(k==='context')assert.equal(value,context);else if(value&&typeof value==='object')verify(value);}}
  verify(d);
}
for(const [difficulty,[,,,,caps,mixed]] of Object.entries(levels)) {
  test(difficulty+' full mixed catalog equals independent enumeration and hourly work model',()=>{
    const scenarios=Object.keys(caps),union=new Set();
    assert.deepEqual(workScenarios(difficulty),scenarios);
    for(const [scenario,count] of Object.entries(caps)){
      const expected=independentCatalog(difficulty,scenario);
      assert.equal(expected.size,count);assert.equal(workCapacity(difficulty,scenario),count);
      for(const k of expected)union.add(k);
      const sample=generateWorkBlock({difficulty,scenario,count:Math.min(count,100)},seeded(13));
      assert.ok(sample.every(t=>t.scenario===scenario));sample.forEach(t=>check(t,difficulty));
      assert.equal(new Set(sample.map(t=>solutionKey(t.solutionSteps))).size,sample.length);
    }
    assert.equal(union.size,mixed);assert.equal(workCapacity(difficulty),mixed);
    const tasks=generateWorkBlock({difficulty,count:mixed},()=>0);
    assert.equal(tasks.length,mixed);
    for(const t of tasks){check(t,difficulty);assert.ok(union.delete(solutionKey(t.solutionSteps)));}
    assert.equal(union.size,0);
    if(difficulty==='HARD'){assert.ok(tasks.some(t=>t.scenario==='REMAINING'&&t.answer===0));assert.ok(tasks.some(t=>t.scenario==='REMAINING'&&t.answer===100));}
  });
}
test('short mixed blocks cover every type and alternate wording',()=>{
  for(const difficulty of Object.keys(levels))for(let seed=0;seed<64;seed++){
    const scenarios=workScenarios(difficulty),count=scenarios.length*3;
    const tasks=generateWorkBlock({difficulty,count},seeded(seed));tasks.forEach(t=>check(t,difficulty));
    assert.equal(new Set(tasks.map(t=>solutionKey(t.solutionSteps))).size,count);
    for(const s of scenarios){const ts=tasks.filter(t=>t.scenario===s);assert.equal(ts.length,3);assert.notEqual(ts[0].templateVariant,ts[1].templateVariant);assert.notEqual(ts[1].templateVariant,ts[2].templateVariant);}
  }
});
test('constant randomness, deterministic replay and caller mutation isolation',()=>{
  for(const difficulty of Object.keys(levels)){
    const settings=Object.freeze({difficulty,count:20});
    const first=generateWorkBlock(settings,seeded(19)),copy=structuredClone(first);
    first[0].data.corrupted=true;first[0].solutionSteps[0].result=-1;
    assert.deepEqual(generateWorkBlock(settings,seeded(19)),copy);
    const tasks=generateWorkBlock(settings,()=>1-Number.EPSILON);tasks.forEach(t=>check(t,difficulty));
    assert.equal(new Set(tasks.map(t=>solutionKey(t.solutionSteps))).size,20);
  }
});
test('invalid settings and random inputs fail explicitly',()=>{
  for(const settings of [{difficulty:'toString',count:1},{difficulty:'TEST',scenario:'REMAINING',count:1},{difficulty:'TEST',count:135},{difficulty:'TEST',count:0},{difficulty:'TEST',count:1.5},{difficulty:'TEST',count:'2'}])assert.throws(()=>generateWorkBlock(settings,()=>assert.fail('unexpected sampling')),RangeError);
  assert.throws(()=>generateWorkBlock({difficulty:'TEST',count:1},()=>1),RangeError);
});
