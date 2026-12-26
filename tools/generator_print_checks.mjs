// Browser-only regression helper, called by browser_smoke.py. No production imports it.
import { createDocument, applyCommand, createProjection, BLOCK_TYPES } from '../assets/js/generator/document/index.js';
import { PAPER, buildPrintPages, renderPrintSheet, paintPrintSheet, encouragement } from '../assets/js/generator/print-layout.js';
import { createPrintPdf } from '../assets/js/generator/print-pdf.js';
const check = (ok, message) => { if (!ok) throw Error(message); };
const compact = s => s.replace(/\s/g, '');
function checkAllPrintLayouts() {
    const measure = document.createElement('canvas').getContext('2d');
    let layouts=0, tasks=0, pagesChecked=0;
    for (const locale of ['ru','en']) for (const type of BLOCK_TYPES)
        for (const difficulty of ['TEST','EASY','NORMAL','HARD']) {
            let doc=createDocument({settings:{locale}});
            doc=applyCommand(doc,{type:'addBlock',documentId:doc.id,expectedRevision:doc.revision,
                blockType:type,params:{difficulty,count:5,...(type==='arithmetic'?{operation:'addition',format:'mixed'}:{})},seed:51});
            const before=JSON.stringify(doc);
            for (const mode of ['worksheet','solutions']) for (const colorMode of ['color','monochrome']) {
                const label=[locale,type,difficulty,mode,colorMode].join('/');
                const projection=createProjection(doc,{mode,colorMode});
                const pages=buildPrintPages(doc,projection,{name:true,class:true,date:true},()=>type,()=> '');
                check(JSON.stringify(pages.flatMap(p=>p.taskNumbers))==='[1,2,3,4,5]',label+' task numbering');
                for(const page of pages)for(const o of page.ops){
                    let w=o.w||0;
                    if(o.kind==='text'){
                        measure.font=o.weight+' '+o.size+'px Nunito';
                        w=measure.measureText(o.value).width;
                    }
                    const left=o.x-(o.align==='center'?w/2:o.align==='right'?w:0);
                    check(left>=PAPER.margin-1&&left+w<=PAPER.width-PAPER.margin+1,label+' horizontal overflow: '+JSON.stringify(o));
                    check(o.y>=PAPER.margin-1&&o.y+(o.h||0)<=PAPER.height-PAPER.margin+1,label+' vertical overflow: '+JSON.stringify(o));
                    if(o.kind==='line')check(o.x2<=PAPER.width-PAPER.margin+1&&o.y2<=PAPER.height-PAPER.margin+1,label+' line overflow');
                    if(colorMode==='monochrome') for(const color of [o.color,o.stroke].filter(Boolean))
                        check(/^#([0-9a-f]{2})\1\1$/i.test(color),label+' colored monochrome op');
                }
                layouts++;tasks+=5;pagesChecked+=pages.length;
            }
            check(before===JSON.stringify(doc),'acceptance changed document');
        }
    return {layouts,tasks,pages:pagesChecked};
}
export async function checkPrintExport() {
    const acceptance = checkAllPrintLayouts();
    const exported = [];
    let combinations = 0;
    for (const type of BLOCK_TYPES) {
        let doc = createDocument({ title: 'Проверка печати' });
        doc = applyCommand(doc, { type: 'addBlock', documentId: doc.id, expectedRevision: doc.revision,
            blockType: type, seed: 51, params: { difficulty: 'HARD', count: 3,
                ...(type === 'arithmetic' ? { operation: 'division', format: 'missing-operand' } : {}) } });
        const before = JSON.stringify(doc);
        for (const mode of ['worksheet', 'solutions']) for (const colorMode of ['color', 'monochrome']) {
            const projection = createProjection(doc, { mode, colorMode });
            const pages = buildPrintPages(doc, projection, { name: true, class: true, date: true }, () => type, () => '');
            check(JSON.stringify(pages.flatMap(p => p.taskNumbers)) === '[1,2,3]', 'Task numbering');
            const values = pages.flatMap(p => p.ops.filter(o => o.kind === 'text').map(o => o.value));
            check(values.includes(encouragement(doc.id)) === (mode === 'worksheet'), 'Encouragement visibility');
            if (mode === 'solutions' && ['arithmetic', 'comparison'].includes(type)) {
                const printed = compact(values.join(' '));
                for (const task of projection.blocks[0].tasks) for (const step of task.steps)
                    check(printed.includes(compact(step.expression)), 'Missing model solution step: ' + step.expression);
            }
            for (const page of pages) {
                const svg = renderPrintSheet(page);
                check(JSON.stringify([...svg.querySelectorAll('text')].map(n => n.textContent)) === JSON.stringify(page.ops.filter(o => o.kind === 'text').map(o => o.value)), 'Preview lost text');
                const ctx = document.createElement('canvas').getContext('2d');
                for (const o of page.ops.filter(o => o.kind === 'text')) {
                    ctx.font = o.weight + ' ' + o.size + 'px Nunito';
                    const w = ctx.measureText(o.value).width, left = o.x - (o.align === 'center' ? w/2 : o.align === 'right' ? w : 0);
                    check(left >= PAPER.margin - 1 && left + w <= PAPER.width - PAPER.margin + 1, 'Text horizontal overflow');
                    check(o.y <= PAPER.height - PAPER.margin + 1, 'Text vertical overflow');
                }
            }
            if (mode === 'solutions' && colorMode === 'monochrome') exported.push(...pages);
            combinations++;
        }
        check(JSON.stringify(doc) === before, 'Presentation changed document');
    }
    // Compare every decoded PDF pixel with the same preview ops painted on a real Canvas.
    // This checks the exporter, including row prediction/deflate, not just its PDF header.
    const blob = await createPrintPdf(exported), bytes = new Uint8Array(await blob.arrayBuffer());
    const wire = new TextDecoder('latin1').decode(bytes);
    check(wire.includes('/MediaBox [0 0 595.2756 841.8898]'), 'PDF A4 geometry');
    const images = [...wire.matchAll(/\/Subtype \/Image[\s\S]*?\/Length (\d+) >>\nstream\n/g)];
    check(images.length === exported.length, 'PDF page/image count');
    const canvas = document.createElement('canvas');
    try {
        for (const [index, match] of images.entries()) {
            check(match[0].includes('/Width 2480 /Height 3508'), 'PDF resolution');
            const start = match.index + match[0].length, compressed = bytes.slice(start, start + Number(match[1]));
            const raw = new Uint8Array(await new Response(new Blob([compressed]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
            const ctx = await paintPrintSheet(exported[index], canvas);
            const expected = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
            const stride = canvas.width * 3, previous = new Uint8Array(stride);
            for (let y=0;y<canvas.height;y++) {
                let pos = y * (stride+1); check(raw[pos++] === 2, 'PDF predictor');
                for (let x=0;x<stride;x++) {
                    const value = (raw[pos++] + previous[x]) & 255;
                    check(value === expected[(y*canvas.width + Math.floor(x/3))*4 + x%3], 'PDF/preview pixel mismatch');
                    previous[x] = value;
                    if (x%3 && value !== previous[x-1]) throw Error('Monochrome pixel has color at '+Math.floor(x/3)+','+y+': '+previous.slice(x-x%3,x-x%3+3));
                }
            }
        }
    } finally { canvas.width = canvas.height = 1; }
    return { combinations, pages: exported.length, pdfBytes: blob.size, decodedPixelsMatch: true, acceptance };
}
