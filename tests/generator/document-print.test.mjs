import test from 'node:test';
import assert from 'node:assert/strict';
import { createProjection, BLOCK_TYPES } from '../../assets/js/generator/document/index.js';
import { PAPER, buildPrintPages, encouragement } from '../../assets/js/generator/print-layout.js';
import { fixture, add, environment } from './document-helpers.mjs';

// Deterministic measuring surface; real font/Canvas/PDF checks run in browser_smoke.py.
globalThis.document = { createElement: () => ({ getContext: () => ({
  font: '', measureText(value) { return { width: String(value).length * Number(this.font.match(/(\d+)px/)[1]) * .55 }; },
}) }) };
const options = { name: true, class: true, date: true };
const pagesFor = (doc, mode = 'worksheet', colorMode = 'color') => buildPrintPages(doc,
  createProjection(doc, { mode, colorMode }), options, b => b.type, () => '');
const text = pages => pages.flatMap(p => p.ops.filter(o => o.kind === 'text').map(o => o.value)).join(' ').replace(/\s/g, '');

test('print solutions consume existing arithmetic/comparison steps without recalculation', () => {
  const { doc } = fixture(['arithmetic', 'comparison']);
  const projection = createProjection(doc, { mode: 'solutions' });
  const steps = projection.blocks.flatMap(b => b.tasks.flatMap(t => t.steps));
  const pages = pagesFor(doc, 'solutions');
  for (const step of steps) assert.ok(text(pages).includes(step.expression.replace(/\s/g, '')));
  const changed = { ...projection, blocks: projection.blocks.map(b => ({ ...b, tasks: b.tasks.map(t =>
    ({ ...t, steps: [{ expression: 'MODEL_STEP_ONLY' }] })) })) };
  assert.ok(text(buildPrintPages(doc, changed, options, b => b.type, () => '')).includes('MODEL_STEP_ONLY'));
  assert.ok(!text(pagesFor(doc)).includes('MODEL_STEP_ONLY'));
});

test('all eight families preserve numbering and suppress encouragement on answers/solutions', () => {
  const { doc } = fixture(BLOCK_TYPES);
  for (const mode of ['worksheet', 'answers', 'solutions']) for (const color of ['color', 'monochrome']) {
    const pages = pagesFor(doc, mode, color);
    assert.deepEqual(pages.flatMap(p => p.taskNumbers), Array.from({ length: 40 }, (_, i) => i + 1));
    assert.equal(pages.every(p => p.mono), color === 'monochrome');
    assert.equal(text(pages).includes(encouragement(doc.id).replace(/\s/g, '')), mode === 'worksheet');
    for (const p of pages) for (const o of p.ops) {
      for (const k of ['x', 'y', 'x2', 'y2', 'w', 'h']) if (k in o) assert.ok(Number.isFinite(o[k]));
      assert.ok(o.x >= PAPER.margin - .01 && o.y >= PAPER.margin - .01);
      assert.ok(o.x <= PAPER.width - PAPER.margin + .01 && o.y <= PAPER.height - PAPER.margin + .01);
      if (o.kind === 'line') assert.ok(o.x2 <= PAPER.width - PAPER.margin + .01 && o.y2 <= PAPER.height - PAPER.margin + .01);
    }
  }
});

test('A4 uses 12mm margins and 5mm cells, with minimum equation/word writing rows', () => {
  const mm = n => n * 25.4 / 72;
  assert.equal(mm(PAPER.width), 210); assert.equal(mm(PAPER.height), 297);
  assert.equal(mm(PAPER.margin), 12); assert.equal(mm(PAPER.cell), 5);
  for (const type of ['equations', 'movement', 'geometry', 'shopping', 'work']) {
    const { doc } = fixture([type]);
    const vertical = pagesFor(doc).flatMap(p => p.ops).filter(o => o.kind === 'line' && o.x === o.x2 && o.y2 > o.y);
    assert.ok(vertical.length);
    for (const o of vertical) assert.ok(o.y2 - o.y >= (type === 'equations' ? 4 : 8) * PAPER.cell - .001);
    const xs = [...new Set(vertical.map(o => o.x))].sort((a,b) => a-b);
    assert.ok(xs.some((x,i) => i && Math.abs(x - xs[i-1] - PAPER.cell) < .001));
  }
});

test('multi-page numbering is continuous across block boundaries', () => {
  const { env } = environment(); let { doc } = fixture([]);
  for (let i=0;i<5;i++) doc = add(doc, 'comparison', env, { difficulty: 'HARD', count: 100 });
  for (const mode of ['worksheet', 'solutions']) {
    const pages = pagesFor(doc, mode); assert.ok(pages.length > 1);
    assert.deepEqual(pages.flatMap(p => p.taskNumbers), Array.from({ length: 500 }, (_, i) => i+1));
  }
});


test('monochrome tokens are achromatic and do not change color sheets', () => {
  const { doc } = fixture(BLOCK_TYPES);
  const original = pagesFor(doc);
  assert.ok(original.flatMap(p => p.ops).some(o => o.color === '#555a60'));
  for (const mode of ['worksheet', 'answers', 'solutions']) {
    const gray = pagesFor(doc, mode, 'monochrome');
    for (const o of gray.flatMap(p => p.ops)) for (const key of ['color', 'stroke']) {
      if (!o[key]) continue;
      assert.match(o[key], /^#[0-9a-f]{6}$/i);
      assert.equal(o[key].slice(1,3), o[key].slice(3,5));
      assert.equal(o[key].slice(3,5), o[key].slice(5,7));
    }
  }
  assert.deepEqual(pagesFor(doc), original);
});


test('approved A4 header preserves geometry, optional fields, long titles and solutions', () => {
  const { doc } = fixture(['arithmetic']);
  const projection=createProjection(doc,{mode:'worksheet'});
  const build=(d=doc,opts=options,mode='worksheet',colorMode='color')=>buildPrintPages(d,mode==='worksheet'&&colorMode==='color'?projection:createProjection(d,{mode,colorMode}),opts,b=>b.type,()=> '')[0];
  const p=build(), logo=p.ops.find(o=>o.kind==='logo'), title=p.ops.find(o=>o.kind==='text'&&o.size===26);
  assert.equal(logo.w,150);assert.equal(logo.h,49);assert.equal(logo.y,PAPER.margin);assert.equal(title.weight,800);
  const labels=p.ops.filter(o=>o.kind==='text'&&['Имя','Класс','Дата'].includes(o.value));
  assert.equal(labels.length,3);assert.ok(labels.every(o=>o.size===9&&o.weight===700));
  const rules=p.ops.filter(o=>o.kind==='line'&&o.y===o.y2&&o.color==='#8997a8');
  assert.equal(rules.length,3);assert.ok(rules[0].x2-rules[0].x>288);
  assert.ok(Math.abs(rules[2].x2-(PAPER.width-PAPER.margin))<.001);
  const neutral=build(doc,options,'worksheet','monochrome');
  const geometry=page=>page.ops.map(({color,stroke,mono,...op})=>op);
  assert.deepEqual(geometry(neutral),geometry(p));
  for(const opts of [{name:true,class:false,date:true},{name:false,class:true,date:false},{name:false,class:false,date:false}]){
    const page=build(doc,opts);
    assert.equal(page.ops.filter(o=>o.kind==='text'&&['Имя','Класс','Дата'].includes(o.value)).length,Object.values(opts).filter(Boolean).length);
  }
  const long={...doc,metadata:{...doc.metadata,title:'Длинное название рабочего листа для проверки переноса заголовка'}};
  const lp=build(long),category=lp.ops.find(o=>o.kind==='text'&&o.value.includes('РАБОЧИЙ ЛИСТ'));
  assert.ok(lp.ops.filter(o=>o.kind==='text'&&o.size===26).length>1);
  assert.ok(lp.ops.filter(o=>o.kind==='text'&&o.size===26).every(o=>o.y<category.y));
  const solution=build(doc,options,'solutions');
  assert.ok(!solution.ops.some(o=>o.kind==='text'&&['Имя','Класс','Дата'].includes(o.value)));
});

test('word rows pair only adjacent short tasks and use 8/10 or 12/14 grid rows',()=>{
  for(const difficulty of ['EASY','HARD']){
    const {env}=environment();let {doc}=fixture([]);
    doc=add(doc,'shopping',env,{difficulty,count:5,scenario:'mixed'});
    const projection=createProjection(doc,{mode:'worksheet'});
    const statements=['Купили 2 ручки по 5 тенге. Сколько заплатили?','Купили 3 ручки по 5 тенге. Сколько заплатили?', 'Длинное условие задачи. '.repeat(12), 'Купили 4 ручки по 5 тенге. Сколько заплатили?', 'Купили 5 ручек по 5 тенге. Сколько заплатили?'];
    const run=ss=>{
      const proj={...projection,blocks:projection.blocks.map(b=>({...b,tasks:b.tasks.map((t,i)=>({...t,statement:ss[i]}))}))};
      const pages=buildPrintPages(doc,proj,options,b=>b.type,()=> '');
      assert.deepEqual(pages.flatMap(p=>p.taskNumbers),[1,2,3,4,5]);
      return pages;
    };
    const check=pages=>{
      const grids=pages.flatMap(p=>p.ops.filter(o=>o.kind==='line'&&o.x===o.x2&&o.y2>o.y));
      const counts=[...new Set(grids.map(o=>Math.round((o.y2-o.y)/PAPER.cell)))].sort((a,b)=>a-b);
      assert.deepEqual(counts,difficulty==='HARD'?[10,14]:[8,12]);
      const full=grids.filter(o=>Math.round((o.y2-o.y)/PAPER.cell)===(difficulty==='HARD'?10:8));
      assert.ok(full.some(o=>o.x>PAPER.width/2));
    };
    check(run(statements));
    check(run(Array.from({length:5},(_,i)=>'Купили '+(i+1)+' ручек по 5 тенге. Сколько заплатили?')));
  }
});
