import test from 'node:test';
import assert from 'node:assert/strict';
import { movementScenarios, movementCapacity, generateMovementBlock } from '../../assets/js/generator/core/word-problems/movement.js';
import { solutionStep, solutionKey } from '../../assets/js/generator/core/word-problems/solution.js';

const levels = {
  TEST: { DISTANCE: 15, SPEED: 16, TIME: 16, mixed: 47 },
  EASY: { DISTANCE: 65, SPEED: 65, TIME: 65, mixed: 195 },
  NORMAL: { DISTANCE: 98, SPEED: 98, TIME: 98, MEETING: 1406, OPPOSITE_DIRECTIONS: 1406, mixed: 1700 },
  HARD: { MEETING: 3528, OPPOSITE_DIRECTIONS: 3528, CATCH_UP: 2220, mixed: 5748 },
};
const ranges = { PEDESTRIAN: [3, 6], CYCLIST: [8, 20], BUS: [40, 80], CAR: [40, 100], TRAIN: [60, 120] };
const times = { TEST: [1, 4], EASY: [2, 6], NORMAL: [3, 4], HARD: [4, 6] };
const basic = ['DISTANCE', 'SPEED', 'TIME'];
const seed = n => () => ((n = (Math.imul(n, 1664525) + 1013904223) >>> 0) / 2 ** 32);
const between = (n, a, b) => Number.isInteger(n) && n >= a && n <= b;
function actors(level, scenario) {
  return level === 'TEST' ? ['PEDESTRIAN'] : level === 'EASY' ? ['CYCLIST'] : level === 'NORMAL' && basic.includes(scenario) ? ['BUS', 'CAR', 'TRAIN'] : ['BUS', 'CAR'];
}
function allowedSpeed(level, actor, v) {
  return between(v, ...ranges[actor]) && (level === 'NORMAL' ? v % 2 === 0 || v % 5 === 0 : level === 'HARD' ? v % 5 !== 0 : true);
}
function stepKey(op, a, b, unit) {
  return `${op}:${unit}:${(['addition', 'multiplication'].includes(op) ? [a,b].sort((x,y)=>x-y) : [a,b]).join(',')}`;
}
const km = 'KILOMETERS', speed = 'KILOMETERS_PER_HOUR', hours = 'HOURS';
function expectedKey(s, v, w, t) {
  if (s === 'DISTANCE') return stepKey('multiplication', v, t, km);
  if (s === 'SPEED') return stepKey('division', v*t, t, speed);
  if (s === 'TIME') return stepKey('division', v*t, v, hours);
  if (s === 'CATCH_UP') return [stepKey('subtraction', w,v,speed),stepKey('division',(w-v)*t,w-v,hours)].join('|');
  return [stepKey('addition',v,w,speed),stepKey('multiplication',v+w,t,km)].join('|');
}
function independentCatalog(level, scenarios) {
  const set = new Set();
  for (const s of scenarios) for (const actor of actors(level,s)) {
    for (let v = 3; v <= 120; v++) if (allowedSpeed(level,actor,v)) {
      for (let t = 1; t <= 6; t++) {
        if (basic.includes(s)) {
          if (between(t,...times[level])) set.add(expectedKey(s,v,null,t));
        } else for (let w = 3; w <= 120; w++) if (allowedSpeed(level,actor,w)) {
          if (s === 'CATCH_UP' ? t <= 3 && w-v >= 11 && (w-v)*t <= 120 : between(t,...times[level])) set.add(expectedKey(s,v,w,t));
        }
      }
    }
  }
  return set;
}
function travel(v,t) { let position = 0; for (let i=0;i<t;i++) position += v; return position; }
function check(task, level) {
  const {scenario:s, data:d, firstObject:actor, secondObject, answer, answerUnit, solutionSteps:steps} = task;
  assert.equal(task.category,'MOVEMENT'); assert.equal(task.difficulty,level);
  assert.ok(actors(level,s).includes(actor));
  assert.equal(secondObject,basic.includes(s) ? null : actor);
  assert.ok(task.templateVariant === 0 || task.templateVariant === 1);
  let v,w=null,t,unit;
  if (s === 'DISTANCE') { v=d.speedKmPerHour;t=d.timeHours;unit=km;assert.equal(answer,travel(v,t)); }
  else if (s === 'SPEED') { v=answer;t=d.timeHours;unit=speed;assert.equal(d.distanceKm,travel(v,t)); }
  else if (s === 'TIME') { v=d.speedKmPerHour;t=answer;unit=hours;assert.equal(d.distanceKm,travel(v,t)); }
  else if (s === 'CATCH_UP') {
    v=d.leaderSpeedKmPerHour;w=d.pursuerSpeedKmPerHour;t=answer;unit=hours;
    assert.ok(w-v>=11 && between(t,1,3) && between(d.initialGapKm,1,120));
    assert.equal(d.initialGapKm+travel(v,t),travel(w,t));
    assert.ok(d.initialGapKm+travel(v,t-1)>travel(w,t-1));
  } else { v=d.firstSpeedKmPerHour;w=d.secondSpeedKmPerHour;t=d.timeHours;unit=km;assert.equal(answer,travel(v,t)+travel(w,t)); }
  assert.ok(allowedSpeed(level,actor,v));
  if (w!==null) assert.ok(allowedSpeed(level,actor,w));
  if (s!=='CATCH_UP') assert.ok(between(t,...times[level]));
  assert.equal(answerUnit,unit);
  assert.equal(steps.length,basic.includes(s)?1:2);
  for (const step of steps) {
    const {operation:op,left:a,right:b,result:r}=step;
    assert.ok(Number.isInteger(a)&&a>0&&Number.isInteger(b)&&b>0);
    if (op==='addition') assert.equal(r,a+b);
    else if (op==='subtraction') assert.equal(r+b,a);
    else if (op==='multiplication') assert.equal(r,a*b);
    else { assert.equal(op,'division');assert.equal(r*b,a); }
  }
  assert.equal(steps.at(-1).result,answer);assert.equal(steps.at(-1).resultUnit,unit);
  assert.equal(solutionKey(steps),expectedKey(s,v,w,t));
}
for (const [difficulty,caps] of Object.entries(levels)) {
  test(`${difficulty}: exact capacities and exhaustive unique movement blocks`,()=>{
    const scenarios=Object.keys(caps).filter(s=>s!=='mixed');
    assert.deepEqual(movementScenarios(difficulty),scenarios);
    for (const [scenario,count] of Object.entries(caps)) {
      const reference=independentCatalog(difficulty,scenario==='mixed'?scenarios:[scenario]);
      assert.equal(reference.size,count);assert.equal(movementCapacity(difficulty,scenario),count);
      for (const random of [seed(41),()=>0,()=>1-Number.EPSILON]) {
        const tasks=generateMovementBlock({difficulty,scenario,count},random);
        tasks.forEach(t=>check(t,difficulty));assert.equal(tasks.length,count);
        assert.deepEqual(new Set(tasks.map(t=>solutionKey(t.solutionSteps))),reference);
        if (scenario!=='mixed') assert.ok(tasks.every(t=>t.scenario===scenario));
      }
    }
  });
}
test('mixed short blocks cover each scenario and alternate wording for each type',()=>{
  for (const difficulty of Object.keys(levels)) for (let n=0;n<64;n++) {
    const scenarios=movementScenarios(difficulty), count=scenarios.length*3;
    const tasks=generateMovementBlock({difficulty,count},seed(n));
    tasks.forEach(t=>check(t,difficulty));
    assert.equal(new Set(tasks.map(t=>solutionKey(t.solutionSteps))).size,count);
    for (const scenario of scenarios) {
      const subset=tasks.filter(t=>t.scenario===scenario);
      assert.equal(subset.length,3);
      for(let i=1;i<subset.length;i++) assert.notEqual(subset[i].templateVariant,subset[i-1].templateVariant);
    }
    for(let i=1;i<tasks.length;i++) assert.notEqual(tasks[i].scenario,tasks[i-1].scenario);
  }
});
test('deterministic replay and no shared task objects',()=>{
  for (const difficulty of Object.keys(levels)) {
    const settings=Object.freeze({difficulty,count:12});
    const first=generateMovementBlock(settings,seed(73)), snapshot=structuredClone(first);
    first[0].data.corrupted=true; first[0].solutionSteps[0].result=-1;
    assert.deepEqual(generateMovementBlock(settings,seed(73)),snapshot);
  }
});
test('invalid movement settings and random inputs fail explicitly',()=>{
  for(const settings of [{difficulty:'toString',count:1},{difficulty:'TEST',scenario:'CATCH_UP',count:1},{difficulty:'TEST',count:48},{difficulty:'TEST',count:0},{difficulty:'TEST',count:1.5},{difficulty:'TEST',count:'2'}]) {
    assert.throws(()=>generateMovementBlock(settings,()=>assert.fail('unexpected sampling')),RangeError);
  }
  assert.throws(()=>generateMovementBlock({difficulty:'TEST',count:1},()=>1),RangeError);
});
test('shared solution contract: valid arithmetic, units and explicit zero remainder',()=>{
  assert.deepEqual(solutionStep('division',12,3,hours),{operation:'division',left:12,right:3,result:4,resultUnit:hours});
  assert.equal(solutionStep('subtraction',4,4,'TENGE',{allowZero:true}).result,0);
  for(const args of [['division',5,2,hours],['division',1,0,hours],['subtraction',2,3,km],['subtraction',3,3,km],['addition',2147483647,1,km],['multiplication',2147483647,2,km],['addition',0,1,km],['addition',1.5,2,km],['addition',1,2,'unknown'],['power',1,2,km]]) assert.throws(()=>solutionStep(...args),RangeError);
  assert.equal(solutionKey([solutionStep('addition',3,5,km)]),solutionKey([solutionStep('addition',5,3,km)]));
});
