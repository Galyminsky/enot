import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { geometryScenarios, geometryCapacity, generateGeometryBlock } from '../../assets/js/generator/core/word-problems/geometry.js';
import { solutionKey } from '../../assets/js/generator/core/word-problems/solution.js';

const levels = {
  TEST: [2, 8, { SQUARE_PERIMETER: 14, SQUARE_AREA: 14, RECTANGLE_AREA: 42, RECTANGLE_SIDE_BY_AREA: 42, SQUARE_SIDE_BY_PERIMETER: 14 }, 118],
  EASY: [3, 12, { SQUARE_PERIMETER: 20, SQUARE_AREA: 20, RECTANGLE_AREA: 90, RECTANGLE_SIDE_BY_AREA: 90, SQUARE_SIDE_BY_PERIMETER: 20, RECTANGLE_PERIMETER: 90, RECTANGLE_SIDE_BY_PERIMETER: 90 }, 404],
  NORMAL: [4, 20, { SQUARE_AREA_FROM_PERIMETER: 34, RECTANGLE_AREA_FROM_PERIMETER: 272, RECTANGLE_PERIMETER_FROM_AREA: 272 }, 578],
  HARD: [5, 25, { ENLARGED_SQUARE_AREA: 210, REDUCED_RECTANGLE_PERIMETER: 4160, COMPARE_RECTANGLE_AREAS: 26600, RECTANGLE_AREA_INCREASE: 4200 }, 35170],
};
const seeded = n => () => ((n = (Math.imul(n, 1664525) + 1013904223) >>> 0) / 2 ** 32);
const contexts = ['ROOM','PLOT','FLOWERBED','PAPER','FENCE'];

test('sparse geometry sampling preserves baseline ranks, contexts and wording variants', () => {
  const baseline = JSON.parse(readFileSync(new URL('./fixtures/geometry-replay.json', import.meta.url), 'utf8'));
  for (const { difficulty, count, sha256 } of baseline) {
    const tasks = generateGeometryBlock({ difficulty, count }, seeded(13));
    assert.equal(createHash('sha256').update(JSON.stringify(tasks)).digest('hex'), sha256);
    assert.equal(geometryCapacity(difficulty), levels[difficulty][3]);
  }
});
function reference(s, a, b, c, d, paper) {
  const l = paper ? 'CENTIMETERS' : 'METERS', u = paper ? 'SQUARE_CENTIMETERS' : 'SQUARE_METERS';
  const add = (x,y) => ['addition',x,y,l], sub = (x,y,unit=l) => ['subtraction',x,y,unit];
  const mul = (x,y,unit=l) => ['multiplication',x,y,unit], div = (x,y) => ['division',x,y,l];
  const p = 2*(a+b), area = a*b;
  switch(s) {
    case 'SQUARE_PERIMETER': return [mul(a,4)];
    case 'SQUARE_AREA': return [mul(a,a,u)];
    case 'RECTANGLE_AREA': return [mul(a,b,u)];
    case 'RECTANGLE_PERIMETER': return [add(a,b),mul(a+b,2)];
    case 'RECTANGLE_SIDE_BY_AREA': return [div(area,a)];
    case 'SQUARE_SIDE_BY_PERIMETER': return [div(4*a,4)];
    case 'RECTANGLE_SIDE_BY_PERIMETER': return [div(p,2),sub(a+b,a)];
    case 'SQUARE_AREA_FROM_PERIMETER': return [div(4*a,4),mul(a,a,u)];
    case 'RECTANGLE_AREA_FROM_PERIMETER': return [div(p,2),sub(a+b,a),mul(a,b,u)];
    case 'RECTANGLE_PERIMETER_FROM_AREA': return [div(area,a),add(a,b),mul(a+b,2)];
    case 'ENLARGED_SQUARE_AREA': return [add(a,c),mul(a+c,a+c,u)];
    case 'REDUCED_RECTANGLE_PERIMETER': return [sub(a,c),add(a-c,b),mul(a-c+b,2)];
    case 'COMPARE_RECTANGLE_AREAS': return [mul(a,b,u),mul(c,d,u),sub(area,c*d,u)];
    case 'RECTANGLE_AREA_INCREASE': return [mul(a,b,u),add(a,c),mul(a+c,b,u),sub((a+c)*b,area,u)];
    default: throw Error(s);
  }
}
function refKey(steps) {
  return steps.map(([op,a,b,unit]) => `${op}:${unit}:${(['addition','multiplication'].includes(op)?[Math.min(a,b),Math.max(a,b)]:[a,b]).join(',')}`).join('|');
}
function independentCatalog(level,s) {
  const [min,max] = levels[level], set = new Set();
  function add(a,b,c,d) { for(const paper of [false,true]) set.add(refKey(reference(s,a,b,c,d,paper))); }
  for(let a=min;a<=max;a++) {
    if(s.startsWith('SQUARE_')) { add(a); continue; }
    if(s==='ENLARGED_SQUARE_AREA') { for(let c=1;c<=5;c++) add(a,0,c); continue; }
    for(let b=min;b<=max;b++) {
      if(a===b) continue;
      if(s.includes('SIDE_BY') || s.includes('FROM_')) { if(a>b) continue; }
      if(s==='COMPARE_RECTANGLE_AREAS') {
        for(let c=min;c<a;c++) for(let d=min;d<b;d++) if(c!==d) add(a,b,c,d);
      } else if(s==='REDUCED_RECTANGLE_PERIMETER' || s==='RECTANGLE_AREA_INCREASE') {
        for(let c=1;c<=5;c++) if(s!=='REDUCED_RECTANGLE_PERIMETER'||c<a) add(a,b,c);
      } else add(a,b);
    }
  }
  return set;
}
// Independent measurement: count unit squares by rows, and edges by four boundary runs.
function cells(a,b) { let n=0; for(let y=0;y<b;y++) for(let x=0;x<a;x++) n++; return n; }
function edges(a,b) { let n=0; for(let x=0;x<a;x++) n+=2; for(let y=0;y<b;y++) n+=2; return n; }
function check(t,level) {
  const [min,max,caps] = levels[level];
  const {scenario:s,data,context,answer,answerUnit,solutionSteps:steps} = t;
  assert.equal(t.category,'GEOMETRY'); assert.equal(t.difficulty,level); assert.ok(Object.hasOwn(caps,s));
  assert.ok(contexts.includes(context)); assert.ok([0,1].includes(t.templateVariant));
  const l=context==='PAPER'?'CENTIMETERS':'METERS', u=context==='PAPER'?'SQUARE_CENTIMETERS':'SQUARE_METERS';
  const side=n=>assert.ok(Number.isInteger(n)&&n>=min&&n<=max);
  const rect=(a,b)=>{side(a);side(b);assert.notEqual(a,b);};
  let a,b,c,d,expected,unit=l;
  switch(s) {
    case 'SQUARE_PERIMETER': a=data.side;side(a);expected=edges(a,a);break;
    case 'SQUARE_AREA': a=data.side;side(a);expected=cells(a,a);unit=u;break;
    case 'RECTANGLE_AREA': a=data.first;b=data.second;rect(a,b);expected=cells(a,b);unit=u;break;
    case 'RECTANGLE_PERIMETER': a=data.first;b=data.second;rect(a,b);expected=edges(a,b);break;
    case 'SQUARE_SIDE_BY_PERIMETER': a=Array.from({length:max-min+1},(_,i)=>min+i).find(n=>edges(n,n)===data.perimeter);side(a);expected=a;break;
    case 'RECTANGLE_SIDE_BY_AREA': a=data.knownSide;b=Array.from({length:max-min+1},(_,i)=>min+i).find(n=>cells(a,n)===data.area);rect(a,b);assert.ok(a<b);expected=b;break;
    case 'RECTANGLE_SIDE_BY_PERIMETER': a=data.knownSide;b=Array.from({length:max-min+1},(_,i)=>min+i).find(n=>edges(a,n)===data.perimeter);rect(a,b);assert.ok(a<b);expected=b;break;
    case 'SQUARE_AREA_FROM_PERIMETER': a=Array.from({length:max-min+1},(_,i)=>min+i).find(n=>edges(n,n)===data.square.perimeter);side(a);expected=cells(a,a);unit=u;break;
    case 'RECTANGLE_AREA_FROM_PERIMETER': a=data.rectangle.knownSide;b=Array.from({length:max-min+1},(_,i)=>min+i).find(n=>edges(a,n)===data.rectangle.perimeter);rect(a,b);assert.ok(a<b);expected=cells(a,b);unit=u;break;
    case 'RECTANGLE_PERIMETER_FROM_AREA': a=data.rectangle.knownSide;b=Array.from({length:max-min+1},(_,i)=>min+i).find(n=>cells(a,n)===data.rectangle.area);rect(a,b);assert.ok(a<b);expected=edges(a,b);break;
    case 'ENLARGED_SQUARE_AREA': a=data.side;c=data.increase;side(a);assert.ok(c>=1&&c<=5);expected=cells(a+c,a+c);unit=u;break;
    case 'REDUCED_RECTANGLE_PERIMETER': a=data.first;b=data.second;c=data.decrease;rect(a,b);assert.ok(c>=1&&c<=5&&a>c);expected=edges(a-c,b);break;
    case 'COMPARE_RECTANGLE_AREAS': a=data.first.first;b=data.first.second;c=data.second.first;d=data.second.second;rect(a,b);rect(c,d);assert.ok(c<a&&d<b);expected=cells(a,b)-cells(c,d);unit=u;break;
    case 'RECTANGLE_AREA_INCREASE': a=data.rectangle.first;b=data.rectangle.second;c=data.increase;rect(a,b);assert.ok(c>=1&&c<=5);expected=cells(a+c,b)-cells(a,b);unit=u;break;
  }
  assert.equal(answer,expected);assert.equal(answerUnit,unit);
  const expectedSteps=reference(s,a,b,c,d,context==='PAPER');
  assert.deepEqual(steps.map(({operation,left,right,resultUnit})=>[operation,left,right,resultUnit]),expectedSteps);
  for(const {operation:op,left:x,right:y,result:r} of steps) {
    assert.ok(Number.isInteger(r)&&r>0);
    if(op==='addition')assert.equal(r,x+y);else if(op==='subtraction')assert.equal(r+y,x);else if(op==='multiplication')assert.equal(r,x*y);else {assert.equal(op,'division');assert.equal(r*y,x);}
  }
  assert.equal(steps.at(-1).result,answer);assert.equal(steps.at(-1).resultUnit,unit);
  function verifyContext(obj) { for(const [k,v] of Object.entries(obj)) { if(k==='context')assert.equal(v,context);else if(v&&typeof v==='object')verifyContext(v); } }
  verifyContext(data);
}
for(const [difficulty,[,,caps,mixed]] of Object.entries(levels)) {
  test(`${difficulty}: full catalogs match independent enumeration and measured geometry`,()=>{
    assert.deepEqual(geometryScenarios(difficulty),Object.keys(caps));
    const union=new Set();
    for(const [scenario,count] of Object.entries(caps)) {
      const expected=independentCatalog(difficulty,scenario);
      assert.equal(expected.size,count);assert.equal(geometryCapacity(difficulty,scenario),count);
      for(const k of expected)union.add(k);
      const tasks=generateGeometryBlock({difficulty,scenario,count},seeded(13));
      assert.equal(tasks.length,count);tasks.forEach(t=>check(t,difficulty));
      assert.deepEqual(new Set(tasks.map(t=>solutionKey(t.solutionSteps))),expected);
    }
    assert.equal(union.size,mixed);assert.equal(geometryCapacity(difficulty),mixed);
    const tasks=generateGeometryBlock({difficulty,count:mixed},()=>0);
    assert.equal(tasks.length,mixed);tasks.forEach(t=>check(t,difficulty));
    assert.deepEqual(new Set(tasks.map(t=>solutionKey(t.solutionSteps))),union);
  });
}
test('short mixed blocks cover every scenario and alternate wording',()=>{
  for(const difficulty of Object.keys(levels)) for(let seed=0;seed<64;seed++) {
    const scenarios=geometryScenarios(difficulty),count=scenarios.length*2;
    const tasks=generateGeometryBlock({difficulty,count},seeded(seed));tasks.forEach(t=>check(t,difficulty));
    assert.equal(new Set(tasks.map(t=>solutionKey(t.solutionSteps))).size,count);
    for(const scenario of scenarios) {const ts=tasks.filter(t=>t.scenario===scenario);assert.equal(ts.length,2);assert.notEqual(ts[0].templateVariant,ts[1].templateVariant);}
  }
});
test('constant high random value, stable replay and caller mutation isolation',()=>{
  for(const difficulty of Object.keys(levels)) {
    const settings=Object.freeze({difficulty,count:20});
    const first=generateGeometryBlock(settings,seeded(19)),copy=structuredClone(first);
    first[0].data.corrupted=true;first[0].solutionSteps[0].result=-1;
    assert.deepEqual(generateGeometryBlock(settings,seeded(19)),copy);
    const tasks=generateGeometryBlock(settings,()=>1-Number.EPSILON);tasks.forEach(t=>check(t,difficulty));
    assert.equal(new Set(tasks.map(t=>solutionKey(t.solutionSteps))).size,20);
  }
});
test('invalid levels, scenarios, counts and random inputs fail explicitly',()=>{
  for(const settings of [{difficulty:'toString',count:1},{difficulty:'TEST',scenario:'RECTANGLE_AREA_INCREASE',count:1},{difficulty:'TEST',count:119},{difficulty:'TEST',count:0},{difficulty:'TEST',count:1.5},{difficulty:'TEST',count:'2'}]) assert.throws(()=>generateGeometryBlock(settings,()=>assert.fail('unexpected sampling')),RangeError);
  assert.throws(()=>generateGeometryBlock({difficulty:'TEST',count:1},()=>1),RangeError);
});
