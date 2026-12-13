import test from 'node:test';
import assert from 'node:assert/strict';
import { shoppingScenarios, shoppingCapacity, generateShoppingBlock } from '../../assets/js/generator/core/word-problems/shopping.js';
import { solutionKey } from '../../assets/js/generator/core/word-problems/solution.js';

const levels = {
  TEST: [200, 4, { COST: 48, PRICE: 48, QUANTITY: 48 }, 144],
  EASY: [400, 6, { COST: 100, PRICE: 100, QUANTITY: 100, CHANGE: 420 }, 720],
  NORMAL: [600, 5, { TOTAL: 2456, CHANGE: 2520 }, 4976],
  HARD: [600, 8, { REMAINDER: 85848 }, 85848],
};
const products = { PENCIL: [50,150,10], ERASER: [50,150,10], NOTEBOOK: [100,400,50], RULER: [100,300,50], PEN: [80,200,10], ALBUM: [250,600,50] };
const seeded = n => () => ((n = (Math.imul(n, 1664525) + 1013904223) >>> 0) / 2 ** 32);
function reference(scenario, p, q, r, paid) {
  const cost = p*q, total = cost+r;
  const mul = ['multiplication',p,q,'TENGE'];
  const add = ['addition',cost,r,'TENGE'];
  const prefix = q>1 ? [mul] : [];
  switch (scenario) {
    case 'COST': return [mul];
    case 'PRICE': return [['division',cost,q,'TENGE']];
    case 'QUANTITY': return [['division',cost,p,'PIECES']];
    case 'TOTAL': return [...prefix,add];
    case 'CHANGE': return [...prefix,['subtraction',paid,cost,'TENGE']];
    case 'REMAINDER': return [...prefix,add,['subtraction',paid,total,'TENGE']];
  }
}
function key(steps) {
  return steps.map(([op,a,b,u]) => op+':'+u+':'+(['addition','multiplication'].includes(op)?[Math.min(a,b),Math.max(a,b)]:[a,b]).join(',')).join('|');
}
// Independently enumerate product identities and legal prices, not the virtual catalog rows.
function independentCatalog(level, scenario) {
  const [limit,maxQ] = levels[level];
  const lines = [];
  for (const [product,[min,max,step]] of Object.entries(products)) {
    for (let price=min;price<=Math.min(max,limit);price+=step) lines.push({product,price});
  }
  const result = new Set();
  for (const a of lines) for (let q=1;q<=maxQ;q++) {
    if (['COST','PRICE','QUANTITY'].includes(scenario)) {
      if(q>=2)result.add(key(reference(scenario,a.price,q,0,0)));
    } else if(scenario==='CHANGE') {
      if(level==='EASY'&&q!==1)continue;
      for(let change=0;change<=1000;change+=50) result.add(key(reference(scenario,a.price,q,0,a.price*q+change)));
    } else for (const b of lines) {
      if(a.product===b.product)continue;
      if(scenario==='TOTAL')result.add(key(reference(scenario,a.price,q,b.price,0)));
      else for(let change=0;change<=1000;change+=50) result.add(key(reference(scenario,a.price,q,b.price,a.price*q+b.price+change)));
    }
  }
  return result;
}
function receipt(price,quantity) { let total=0;for(let i=0;i<quantity;i++)total+=price;return total; }
function check(t,level) {
  const [limit,maxQ,caps] = levels[level];
  const {scenario:s,data:d,answer,answerUnit,solutionSteps:steps} = t;
  assert.equal(t.category,'SHOPPING');assert.equal(t.difficulty,level);assert.ok(Object.hasOwn(caps,s));assert.ok([0,1].includes(t.templateVariant));
  const validLine = ({product,price,quantity}) => {
    assert.ok(Object.hasOwn(products,product));const [min,max,step]=products[product];
    assert.ok(Number.isInteger(price)&&price>=min&&price<=Math.min(max,limit)&&(price-min)%step===0);
    assert.ok(Number.isInteger(quantity)&&quantity>=1&&quantity<=maxQ);
  };
  let p,q,r=0,paid=0,expected,unit='TENGE';
  if(s==='COST'||s==='CHANGE') {
    validLine(d.line);p=d.line.price;q=d.line.quantity;
    if(s==='COST'){assert.ok(q>=2);expected=receipt(p,q);}
    else {if(level==='EASY')assert.equal(q,1);paid=d.paid;expected=paid-receipt(p,q);}
  } else if(s==='PRICE') {
    p=answer;q=d.quantity;validLine({product:d.product,price:p,quantity:q});assert.ok(q>=2);
    assert.equal(receipt(p,q),d.cost);expected=p;
  } else if(s==='QUANTITY') {
    p=d.price;q=answer;validLine({product:d.product,price:p,quantity:q});assert.ok(q>=2);
    assert.equal(receipt(p,q),d.cost);expected=q;unit='PIECES';
  } else {
    const {first,second}=s==='TOTAL'?d:d.basket;
    validLine(first);validLine(second);assert.notEqual(first.product,second.product);assert.equal(second.quantity,1);
    p=first.price;q=first.quantity;r=second.price;
    const total=receipt(p,q)+receipt(r,1);
    if(s==='TOTAL')expected=total;else {paid=d.budget;expected=paid-total;}
  }
  if(s==='CHANGE'||s==='REMAINDER')assert.ok(Number.isInteger(paid)&&paid<=10000&&expected>=0&&expected<=1000&&expected%50===0);
  assert.equal(answer,expected);assert.equal(answerUnit,unit);
  assert.deepEqual(steps.map(({operation,left,right,resultUnit})=>[operation,left,right,resultUnit]),reference(s,p,q,r,paid));
  for(const {operation:op,left:a,right:b,result:v} of steps) {
    assert.ok(Number.isInteger(v)&&v>=0);
    if(op==='addition')assert.equal(v,a+b);else if(op==='subtraction')assert.equal(v+b,a);else if(op==='multiplication')assert.equal(v,a*b);else {assert.equal(op,'division');assert.equal(v*b,a);}
  }
  assert.equal(steps.at(-1).result,answer);assert.equal(steps.at(-1).resultUnit,unit);
  const [minSteps,maxSteps]=level==='HARD'?[2,3]:level==='NORMAL'?[1,2]:[1,1];
  assert.ok(steps.length>=minSteps&&steps.length<=maxSteps);
}
for(const [difficulty,[,,caps,mixed]] of Object.entries(levels)) {
  test(difficulty+' full catalogs agree with independent product and receipt enumeration',()=>{
    assert.deepEqual(shoppingScenarios(difficulty),Object.keys(caps));
    const union=new Set();
    for(const [scenario,count] of Object.entries(caps)) {
      const expected=independentCatalog(difficulty,scenario);
      assert.equal(expected.size,count);assert.equal(shoppingCapacity(difficulty,scenario),count);
      for(const k of expected)union.add(k);
      const tasks=generateShoppingBlock({difficulty,scenario,count},seeded(13));
      tasks.forEach(t=>check(t,difficulty));assert.equal(tasks.length,count);
      assert.deepEqual(new Set(tasks.map(t=>solutionKey(t.solutionSteps))),expected);
      if(scenario==='CHANGE'||scenario==='REMAINDER') {assert.ok(tasks.some(t=>t.answer===0));assert.ok(tasks.some(t=>t.answer===1000));}
    }
    assert.equal(union.size,mixed);assert.equal(shoppingCapacity(difficulty),mixed);
    const tasks=generateShoppingBlock({difficulty,count:mixed},()=>0);
    tasks.forEach(t=>check(t,difficulty));assert.equal(tasks.length,mixed);
    assert.deepEqual(new Set(tasks.map(t=>solutionKey(t.solutionSteps))),union);
  });
}
test('short mixed blocks cover all types and alternate wording per scenario',()=>{
  for(const difficulty of Object.keys(levels))for(let seed=0;seed<64;seed++) {
    const scenarios=shoppingScenarios(difficulty),count=scenarios.length*3;
    const tasks=generateShoppingBlock({difficulty,count},seeded(seed));tasks.forEach(t=>check(t,difficulty));
    assert.equal(new Set(tasks.map(t=>solutionKey(t.solutionSteps))).size,count);
    for(const s of scenarios) {const ts=tasks.filter(t=>t.scenario===s);assert.equal(ts.length,3);assert.notEqual(ts[0].templateVariant,ts[1].templateVariant);assert.notEqual(ts[1].templateVariant,ts[2].templateVariant);}
  }
});
test('constant randomness, reproducible generation and caller mutation isolation',()=>{
  for(const difficulty of Object.keys(levels)) {
    const settings=Object.freeze({difficulty,count:20});
    const first=generateShoppingBlock(settings,seeded(19)),copy=structuredClone(first);
    first[0].data.corrupted=true;first[0].solutionSteps[0].result=-1;
    assert.deepEqual(generateShoppingBlock(settings,seeded(19)),copy);
    const tasks=generateShoppingBlock(settings,()=>1-Number.EPSILON);tasks.forEach(t=>check(t,difficulty));
    assert.equal(new Set(tasks.map(t=>solutionKey(t.solutionSteps))).size,20);
  }
});
test('invalid settings and random inputs fail explicitly',()=>{
  for(const settings of [{difficulty:'toString',count:1},{difficulty:'TEST',scenario:'REMAINDER',count:1},{difficulty:'TEST',count:145},{difficulty:'TEST',count:0},{difficulty:'TEST',count:1.5},{difficulty:'TEST',count:'2'}])assert.throws(()=>generateShoppingBlock(settings,()=>assert.fail('unexpected sampling')),RangeError);
  assert.throws(()=>generateShoppingBlock({difficulty:'TEST',count:1},()=>1),RangeError);
});
