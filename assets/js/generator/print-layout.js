// Physical A4 geometry in PDF points; the same drawing commands drive preview and export.
export const PAPER = Object.freeze({ width: 210 * 72 / 25.4, height: 297 * 72 / 25.4, margin: 12 * 72 / 25.4, cell: 5 * 72 / 25.4 });
export const LOGO = '/assets/images/illustrations/enot-kids-logo.webp';
const W = PAPER.width, H = PAPER.height, M = PAPER.margin, C = W - 2 * M, G = 18;
const INK = '#232323', MUTED = '#555a60', RULE = '#777e86', BLUE = '#0755b8', ORANGE = '#ff7d00';
const words = new Set(['movement','geometry','shopping','work']);
const phrases = Object.freeze([
    'У тебя всё получится!', 'Енот верит в тебя!', 'Решай спокойно и внимательно.',
    'Верь в свои силы!', 'Проверяй себя — это полезная привычка.', 'Не бойся ошибаться.',
    'Каждая попытка — шаг вперёд.', 'Попробуй ещё раз, если нужно.', 'У тебя есть всё, чтобы попробовать.',
    'Думай, считай, проверяй!', 'Начни с того, что уже знаешь.', 'Будь внимателен к каждому знаку.',
    'Не спеши, рассуждай.', 'Ошибки помогают учиться.', 'Ты можешь найти решение.',
    'Двигайся шаг за шагом.', 'Радуйся своим маленьким успехам.', 'Проверь, правильно ли записал ответ.',
    'Считай с удовольствием!', 'Уверенность приходит с практикой.', 'Сначала подумай, потом решай.',
    'У каждого задания есть решение.', 'Продолжай пробовать!', 'Внимательность — твой помощник.',
    'Не забывай проверять вычисления.', 'Ты учишься с каждым примером.', 'Выбери свой способ решения.',
    'Пусть каждый шаг будет понятен.', 'Пробуй разные способы.', 'Енот желает тебе удачи!',
    'Доверься своим знаниям.', 'Всё начинается с первого шага.'
]);
// UUIDs are random. Deriving the phrase from the document ID keeps old drafts and
// repeated exports stable without a schema migration or any new persistent data.
const phrasesEn = ['You can do it!','Enot believes in you!','Work calmly and carefully.','Believe in yourself!','Checking your work is a good habit.','Do not be afraid of mistakes.','Every attempt is a step forward.','Try again if you need to.','You have what it takes to try.','Think, calculate, check!','Start with what you know.','Pay attention to every sign.','Take your time and think.','Mistakes help you learn.','You can find a solution.','Take it one step at a time.','Celebrate small successes.','Check how you wrote your answer.','Enjoy doing math!','Confidence comes with practice.','Think first, then solve.','Every exercise has a solution.','Keep trying!','Careful thinking helps.','Remember to check your calculations.','You learn with every exercise.','Choose your own way to solve it.','Make each step clear.','Try different methods.','Enot wishes you good luck!','Trust what you know.','It all starts with one step.'];
const tr = (locale, ru, en) => locale === 'en' ? en : ru;
export function encouragement(id, locale = 'ru') {
    let hash = 2166136261;
    for (const ch of id) hash = Math.imul(hash ^ ch.codePointAt(0), 16777619);
    return (locale === "en" ? phrasesEn : phrases)[(hash >>> 0) % phrases.length];
}
const txt = (value,x,y,size=14,weight=400,color=INK,align='left') => ({kind:'text',value:String(value),x,y,size,weight,color,align});
const line = (x,y,x2,y2,color=RULE,weight=.65) => ({kind:'line',x,y,x2,y2,color,weight});
const rect = (x,y,w,h,color,stroke=null) => ({kind:'rect',x,y,w,h,color,stroke});
const translate = (ops,x,y) => ops.map(o=>o.kind==='line'?{...o,x:o.x+x,y:o.y+y,x2:o.x2+x,y2:o.y2+y}:{...o,x:o.x+x,y:o.y+y});
const font = (size,weight=400) => `${weight} ${size}px Nunito, sans-serif`;
function measureContext() {
    const ctx = document.createElement('canvas').getContext('2d');
    if(!ctx) throw Error('MEASURE_UNAVAILABLE');
    const widths = new Map();
    let currentFont;
    return (text,size=14,weight=400) => {
        const f=font(size,weight), key=f+'|'+text;
        if(widths.has(key)) return widths.get(key);
        if(currentFont!==f){ctx.font=f;currentFont=f;}
        const width=ctx.measureText(text).width;
        // Per-layout cache; bounded even for a worksheet with many unique lines.
        if(widths.size<8192)widths.set(key,width);
        return width;
    };
}
function wrap(value,width,measure,size=12,weight=400) {
    const rows=[];
    for(const paragraph of String(value).split('\n')) {
        let row='';
        for(const word of paragraph.split(/\s+/).filter(Boolean)) {
            const next=row?row+' '+word:word;
            if(measure(next,size,weight)<=width){row=next;continue;}
            if(row) rows.push(row);
            row='';
            for(const ch of word) {
                if(row&&measure(row+ch,size,weight)>width){rows.push(row);row='';}
                row+=ch;
            }
        }
        if(row||!paragraph) rows.push(row);
    }
    return rows.length?rows:[''];
}
function textRows(ops,value,x,y,width,measure,size=12,weight=400,color=INK) {
    const rows=wrap(value,width,measure,size,weight), h=size*1.25;
    rows.forEach((row,i)=>ops.push(txt(row,x,y+size+i*h,size,weight,color)));
    return rows.length*h;
}
function stack(tokens,measure,ops,startX,centerY,mono=false) {
    // Fractions are composed from independently positioned numerators/denominators.
    let x=startX;
    for(const token of tokens) {
        if(typeof token==='string') {
            ops.push(txt(token,x,centerY+4.5,14));x+=measure(token,14);
        } else if(token.kind==='fraction') {
            const w=Math.max(23,measure(token.n,13),measure(token.d,13))+2;
            ops.push(txt(token.n,x+w/2,centerY-4,13,400,INK,'center'),line(x,centerY,x+w,centerY,INK,.8),txt(token.d,x+w/2,centerY+14,13,400,INK,'center'));x+=w;
        } else if(token.kind==='fraction-blank') {
            // Leave a full writing cell above and below the fraction bar.
            ops.push(line(x,centerY,x+45,centerY,INK,.85));x+=45;
        } else if(token.kind==='blank') {
            ops.push(line(x,centerY+9,x+token.width,centerY+9));x+=token.width;
        } else if(token.kind==='diagram') {
            const w=14;
            for(let i=0;i<token.total;i++) ops.push(rect(x+i*w,centerY-9,w,18,i<token.shaded?(mono?'#bcbcbc':'#cfe1f6'):'#ffffff',RULE));
            x+=token.total*w;
        }
        x+=6;
    }
    return x-startX-(tokens.length?6:0);
}
const frac = f => ({kind:'fraction',n:String(f.numerator),d:String(f.denominator)});
const fracBlank = {kind:'fraction-blank'};
const blank = width => ({kind:'blank',width});
function fractionExpression(value) {
    const parts=String(value).split(/((?:\([^()]+\)|\d+)\/\d+)/g).filter(Boolean);
    return parts.map(p=>{const m=p.match(/^(.+)\/(\d+)$/);return m?{kind:'fraction',n:m[1],d:m[2]}:p.trim();}).filter(p=>p!=='');
}
function fractionSolutionRows(ops,value,x,y,width,measure,mono) {
    const tokens=fractionExpression(value);let row=[],h=0;
    const used=items=>stack(items,measure,[],0,18,mono);
    for(const token of tokens){
        if(typeof token==='string'&&measure(token,14)>width){
            if(row.length){stack(row,measure,ops,x,y+h+18,mono);h+=39;row=[];}
            h+=textRows(ops,token,x,y+h,width,measure,12);continue;
        }
        if(row.length&&used([...row,token])>width){stack(row,measure,ops,x,y+h+18,mono);h+=39;row=[];}
        row.push(token);
    }
    if(row.length){stack(row,measure,ops,x,y+h+18,mono);h+=39;}
    return h;
}
function fractionTokens(m, mixed, locale) {
    const s=m.source;
    const label=m.type==='numerator'?tr(locale,'Числитель','Numerator'):tr(locale,'Знаменатель','Denominator');
    switch(m.type) {
        case 'identify-fraction': return [...(mixed?[tr(locale,'Запиши дробь:','Write fraction:')]:[]),{kind:'diagram',total:m.totalParts,shaded:m.shadedParts},'=',fracBlank];
        case 'numerator': case 'denominator': return [frac(s),label,blank(36)];
        case 'reduce': return [...(mixed?[tr(locale,'Сократи:','Simplify:')]:[]),frac(s),'=',fracBlank];
        case 'to-mixed-number': return [...(mixed?[tr(locale,'Выдели целую часть:','Mixed number:')]:[]),frac(s),'=',blank(24),fracBlank];
        case 'compare': return [frac(m.left),blank(22),frac(m.right)];
        case 'addition': case 'subtraction': return [frac(m.left),m.type==='addition'?'+':'−',frac(m.right),'=',fracBlank];
        default: throw Error('UNKNOWN_FRACTION');
    }
}
function grid(ops,x,y,width,rows,mono) {
    const cols=Math.floor(width/PAPER.cell), w=cols*PAPER.cell, h=rows*PAPER.cell, color=mono?'#b3b3b3':'#b2c0ce';
    for(let i=0;i<=cols;i++)ops.push(line(x+i*PAPER.cell,y,x+i*PAPER.cell,y+h,color,.5));
    for(let i=0;i<=rows;i++)ops.push(line(x,y+i*PAPER.cell,x+w,y+i*PAPER.cell,color,.5));
    return h;
}
function numericTokens(statement,answerWidth=38) {
    const marker=statement.includes('□')?'□':'?';
    if(!statement.includes(marker))return [statement];
    const [a,b]=statement.split(marker);
    return [a.trim(),blank(marker==='?'?22:answerWidth),b.trim()].filter(t=>t!=='');
}
function taskLayout(task,block,width,measure,solutions,mono,columns=1,locale="ru") {
    const ops=[],m=task.math, type=block.type, number=task.number+'.';
    const numWidth=Math.max(20,measure(number,10)+2), start=numWidth+6;
    const mark=(y=14)=>ops.push(txt(number,0,y,10,400,MUTED));
    if(solutions) {
        mark(13);
        let h=0, completedStatement;
        if(type==='arithmetic'||type==='comparison') {
            completedStatement=task.statement.replace('□',task.answer).replace('?',task.answer);
            h+=textRows(ops,completedStatement,start,0,width-start,measure,13,600);
        } else if(words.has(type)) h+=textRows(ops,task.statement,start,h,width-start,measure,12);
        else if(type==='fractions') {
            // Render mathematical fractions in both the exercise and the answer, not slash strings.
            const raw=task.statement.match(/\d+\/\d+/g)||[];
            if(raw.length) h+=fractionSolutionRows(ops,task.statement.replace('□',task.answer).replace('?',task.answer),start,h,width-start,measure,mono);
            else {
                // The diagram is the actual question, including on the answer sheet.
                h+=textRows(ops,tr(locale,'Запиши дробь.','Write the fraction.'),start,h,width-start,measure,12);
                stack([{kind:'diagram',total:m.totalParts,shaded:m.shadedParts}],measure,ops,start,h+14,mono);
                h+=28;
            }
        } else h+=textRows(ops,task.statement,start,h,width-start,measure,13);
        const rows=value=>type==='fractions'&&/\d+\/\d+/.test(value)
            ?fractionSolutionRows(ops,value,start,h+3,width-start,measure,mono)
            :textRows(ops,value,start,h+3,width-start,measure,12);
        for(const step of task.steps||[]) {
            // Word-problem explanations already contain the calculation.
            const expression=typeof step==='string'?step:step.expression;
            const explanation=typeof step==='string'?'':step.explanation;
            if(expression&&expression!==completedStatement&&!words.has(type)) h+=rows(expression)+3;
            if(explanation) h+=rows(explanation)+3;
            else if(expression&&words.has(type)) h+=rows(expression)+3;
        }
        const answer=tr(locale,'Ответ: ','Answer: ')+task.answer;
        h+=(type==='fractions'&&/\d+\/\d+/.test(task.answer)?fractionSolutionRows(ops,answer,start,h+5,width-start,measure,mono):textRows(ops,answer,start,h+5,width-start,measure,12,700,mono?INK:BLUE))+5;
        return {ops,h:h+5};
    }
    if(type==='arithmetic'||type==='comparison') {
        const tokens=numericTokens(task.statement,m?.answer>=1000?50:38);
        mark(16);const used=stack(tokens,measure,ops,start,12);
        return {ops,h:26,fits:start+used<=width+.01};
    }
    if(type==='fractions') {
        mark(25);const used=stack(fractionTokens(m,block.params.type==='mixed',locale),measure,ops,start,20,mono);
        return {ops,h:44,fits:start+used<=width+.01};
    }
    if(type==='equations') {
        mark(14);let h=textRows(ops,task.statement,start,0,width-start,measure,14)+7;
        h+=grid(ops,0,h,width,block.params.difficulty==='HARD'?6:4,mono);
        return {ops,h:h+5};
    }
    // Word problems reserve writing space directly beneath their statement.
    mark(13);
    let h=textRows(ops,task.statement,start,0,width-start,measure,12)+9;
    h+=grid(ops,0,h,width,(columns===2?12:8)+(block.params.difficulty==='HARD'?2:0),mono);
    h+=7;
    const answerLabel=tr(locale,'Ответ:','Answer:');
    ops.push(txt(answerLabel,0,h+10,11,600,MUTED),line(measure(answerLabel,11,600)+10,h+13,width,h+13));
    return {ops,h:h+18};
}
function columnsFor(tasks,b,measure,solutions,mono,locale) {
    let max=solutions?(words.has(b.type)||b.type==='fractions'?1:b.type==='equations'?2:3):b.type==='arithmetic'||b.type==='comparison'?3:2;
    for(let columns=max;columns>=1;columns--) {
        const width=(C-G*(columns-1))/columns;
        const layouts=tasks.map(t=>taskLayout(t,b,width,measure,solutions,mono,1,locale));
        if(layouts.every(t=>t.fits!==false))return {columns,width,layouts};
    }
    throw Error('TASK_TOO_WIDE');
}
// A4 print master: Figma 1220:5877 / 1220:5897. All offsets in PDF points.
function header(doc,options,measure,mode,mono,locale) {
    const solutions=mode!=='worksheet';
    const ops=[],accent=mono?'#555555':BLUE,title=doc.metadata.title||tr(locale,'Математические задания','Math exercises');
    const titleRows=wrap(title,C-162,measure,26,800);
    titleRows.forEach((row,i)=>ops.push(txt(row,M,M+26+i*35,26,800,mono?INK:'#292522')));
    ops.push({kind:'logo',x:W-M-150,y:M,w:150,h:49,mono});
    const categoryTop=M+Math.max(43,titleRows.length*35+8);
    ops.push(txt(tr(locale,'МАТЕМАТИКА  /  ','MATHEMATICS  /  ')+(mode==='answers'?tr(locale,'ОТВЕТЫ','ANSWERS'):solutions?tr(locale,'ОТВЕТЫ И РЕШЕНИЯ','ANSWERS AND SOLUTIONS'):tr(locale,'РАБОЧИЙ ЛИСТ','WORKSHEET')),M,categoryTop+9,9,700,accent));
    let y=Math.max(M+49,categoryTop+12);
    if(!solutions) {
        const fields=[...(options.name?[[tr(locale,'Имя','Name'),288.28]]:[]),...(options.class?[[tr(locale,'Класс','Grade'),76]]:[]),...(options.date?[[tr(locale,'Дата','Date'),143]]:[])];
        if(fields.length) {
            y+=8;
            const gap=10,available=C-gap*(fields.length-1),total=fields.reduce((n,[,w])=>n+w,0);
            let x=M;
            fields.forEach(([label,w],i)=>{
                const len=i===fields.length-1?W-M-x:available*w/total;
                ops.push(txt(label,x,y+9,9,700,MUTED),line(x,y+34.675,x+len,y+34.675,mono?'#777777':'#8997a8',.65));
                x+=len+gap;
            });
            y+=35;
        }
    }
    // Thin brand-color rule separates the sheet identity from the exercises.
    // No colored page backgrounds, so the color edition remains economical to print.
    const ruleY=y+12;
    ops.push(line(M,ruleY,M+33,ruleY,mono?'#555555':ORANGE,2),
        line(M+33,ruleY,W-M,ruleY,mono?'#777777':BLUE,.7));
    return {ops,y:ruleY+16};
}
function headingOps(label,index,continued,measure,mono,example,locale) {
    const ops=[txt(String(index+1).padStart(2,'0'),0,15,11,700,mono?MUTED:BLUE)];
    let h=textRows(ops,label+(continued?tr(locale,' (продолжение)',' (continued)'):''),29,0,C-29,measure,15,700,mono?INK:BLUE)+8;
    if(example&&!continued)h+=textRows(ops,tr(locale,'Пример решения: ','Worked example: ')+example,0,h,C,measure,11,400,MUTED)+5;
    return {ops,h};
}
export function buildPrintPages(doc,projection,options,heading,exampleFor) {
    if(!doc.blocks.length)return [];
    const locale=projection.profile.locale, measure=measureContext(),solutions=projection.profile.mode!=='worksheet',mono=projection.profile.colorMode==='monochrome';
    const head=header(doc,options,measure,projection.profile.mode,mono,locale),bottom=H-M-17.5-18;
    if(head.y>=bottom)throw Error('TITLE_TOO_TALL');
    const pages=[];let page,y,blockCount;
    const next=()=>{page={ops:[...head.ops],taskNumbers:[],blocks:[],mono,solutions,locale};pages.push(page);y=head.y;blockCount=0;};next();
    for(const [i,b] of doc.blocks.entries()) {
        const projected=projection.blocks[i].tasks.map((t,j)=>({...t,math:b.tasks[j].math}));
        const wordWorksheet=words.has(b.type)&&!solutions;
        const regular=wordWorksheet?null:columnsFor(projected,b,measure,solutions,mono,locale);
        const half=(C-G)/2;
        const short=t=>wrap(t.statement,half-Math.max(20,measure(t.number+'.',10)+2)-6,measure,12).length<=5;
        let j=0,started=false,needsHeading=true;
        while(j<projected.length) {
            // Pair consecutive short word problems only; single, long and odd
            // final tasks use the full width. Do not split a row across pages.
            const columns=wordWorksheet?(j+1<projected.length&&short(projected[j])&&short(projected[j+1])?2:1):regular.columns;
            const width=wordWorksheet?(columns===2?half:C):regular.width;
            const row=wordWorksheet?projected.slice(j,j+columns).map(t=>taskLayout(t,b,width,measure,solutions,mono,columns,locale)):regular.layouts.slice(j,j+columns);
            const height=Math.max(...row.map(r=>r.h));
            let h=needsHeading?headingOps(heading(b),i,started,measure,mono,options.example&&!solutions?exampleFor(b):null,locale):null;
            let gap=needsHeading&&blockCount?16:0;
            if(y+gap+(h?.h||0)+height>bottom) {
                if(!page.taskNumbers.length)throw Error('TASK_TOO_TALL');
                next();needsHeading=true;gap=0;h=headingOps(heading(b),i,started,measure,mono,options.example&&!solutions?exampleFor(b):null,locale);
            }
            if(y+gap+(h?.h||0)+height>bottom)throw Error('TASK_TOO_TALL');
            if(needsHeading){y+=gap;page.ops.push(...translate(h.ops,M,y));y+=h.h;page.blocks.push(b.id);blockCount++;needsHeading=false;}
            row.forEach((r,k)=>page.ops.push(...translate(r.ops,M+k*(width+G),y)));
            page.taskNumbers.push(...projected.slice(j,j+row.length).map(t=>t.number));
            y+=height+(b.type==='fractions'?5:4);j+=row.length;started=true;
        }
    }
    const phrase=encouragement(doc.id,locale);
    pages.forEach((p,i)=>{const y=H-M-17.5;p.ops.push(line(M,y,W-M,y,RULE,.5),txt('enot.kids',M,y+14,9,600,MUTED),txt(`${i+1} / ${pages.length}`,W-M,y+14,9,400,MUTED,'right'));if(!solutions)p.ops.push(txt(phrase,W/2,y+14,8,400,MUTED,'center'));});
    // Neutralize only the two tinted gray tokens; color sheets keep their palette.
    if(mono) for(const page of pages) for(const op of page.ops) for(const key of ['color','stroke']) {
        if(op[key]===MUTED) op[key]='#595959';
        else if(op[key]===RULE) op[key]='#7d7d7d';
    }
    return pages;
}
const NS='http://www.w3.org/2000/svg';
let svgSerial=0;
function svg(tag,attributes={}) {const n=document.createElementNS(NS,tag);for(const [k,v] of Object.entries(attributes))n.setAttribute(k,String(v));return n;}
export function renderPrintSheet(page) {
    const filterId='gen-logo-gray-'+(++svgSerial);
    const s=svg('svg',{viewBox:`0 0 ${W} ${H}`,xmlns:NS,role:'img','aria-label':tr(page.locale,`Рабочий лист: ${page.taskNumbers.length} заданий`,`Worksheet: ${page.taskNumbers.length} exercises`),class:'gen-sheet-svg'});
    s.append(svg('rect',{x:0,y:0,width:W,height:H,fill:'white'}));
    // Filter is scoped to the SVG image; all remaining grayscale colors are explicit.
    if(page.mono){const defs=svg('defs'),filter=svg('filter',{id:filterId,'color-interpolation-filters':'sRGB'});filter.append(svg('feColorMatrix',{type:'saturate',values:0}));defs.append(filter);s.append(defs);}
    for(const o of page.ops) {
        if(o.kind==='text'){const n=svg('text',{x:o.x,y:o.y,'font-family':'Nunito, sans-serif','font-size':o.size,'font-weight':o.weight,fill:o.color,'text-anchor':o.align==='center'?'middle':o.align==='right'?'end':'start'});n.textContent=o.value;s.append(n);}
        else if(o.kind==='line')s.append(svg('line',{x1:o.x,y1:o.y,x2:o.x2,y2:o.y2,stroke:o.color,'stroke-width':o.weight}));
        else if(o.kind==='rect')s.append(svg('rect',{x:o.x,y:o.y,width:o.w,height:o.h,fill:o.color||'none',stroke:o.stroke||'none','stroke-width':.6}));
        else if(o.kind==='logo')s.append(svg('image',{x:o.x,y:o.y,width:o.w,height:o.h,href:LOGO,preserveAspectRatio:'xMidYMid meet',...(o.mono?{filter:'url(#'+filterId+')'}:{})}));
    }
    return s;
}
let logoPromise, monoLogo;
async function getLogo(mono=false) {
    if(mono) {
        if(!monoLogo) {
            const original=await getLogo(), canvas=document.createElement('canvas');
            canvas.width=original.naturalWidth;canvas.height=original.naturalHeight;
            const ctx=canvas.getContext('2d');if(!ctx)throw Error('CANVAS_UNAVAILABLE');
            ctx.drawImage(original,0,0);
            const pixels=ctx.getImageData(0,0,canvas.width,canvas.height);
            for(let i=0;i<pixels.data.length;i+=4) {
                const gray=Math.round(.2126*pixels.data[i]+.7152*pixels.data[i+1]+.0722*pixels.data[i+2]);
                pixels.data[i]=pixels.data[i+1]=pixels.data[i+2]=gray;
            }
            ctx.putImageData(pixels,0,0);monoLogo=canvas;
        }
        return monoLogo;
    }
    if(!logoPromise)logoPromise=new Promise((resolve,reject)=>{const im=new Image();im.onload=()=>resolve(im);im.onerror=()=>reject(Error('LOGO_LOAD'));im.src=LOGO;}).catch(e=>{logoPromise=null;throw e;});
    return logoPromise;
}
export async function paintPrintSheet(page,canvas,dpi=300) {
    const im=await getLogo(page.mono);canvas.width=Math.round(W*dpi/72);canvas.height=Math.round(H*dpi/72);
    // Alpha surfaces avoid colored subpixel text fringes in Firefox monochrome output.
    const ctx=canvas.getContext('2d',{alpha:page.mono,willReadFrequently:true});if(!ctx)throw Error('CANVAS_UNAVAILABLE');
    ctx.setTransform(canvas.width/W,0,0,canvas.height/H,0,0);ctx.fillStyle='white';ctx.fillRect(0,0,W,H);ctx.textBaseline='alphabetic';
    for(const o of page.ops) {
        if(o.kind==='text'){ctx.font=font(o.size,o.weight);ctx.textAlign=o.align;ctx.fillStyle=o.color;ctx.fillText(o.value,o.x,o.y);}
        else if(o.kind==='line'){ctx.beginPath();ctx.strokeStyle=o.color;ctx.lineWidth=o.weight;ctx.moveTo(o.x,o.y);ctx.lineTo(o.x2,o.y2);ctx.stroke();}
        else if(o.kind==='rect'){if(o.color){ctx.fillStyle=o.color;ctx.fillRect(o.x,o.y,o.w,o.h);}if(o.stroke){ctx.strokeStyle=o.stroke;ctx.lineWidth=.6;ctx.strokeRect(o.x,o.y,o.w,o.h);}}
        else if(o.kind==='logo'){ctx.save();const iw=im.naturalWidth||im.width,ih=im.naturalHeight||im.height,scale=Math.min(o.w/iw,o.h/ih),w=iw*scale,h=ih*scale;ctx.drawImage(im,o.x+(o.w-w)/2,o.y+(o.h-h)/2,w,h);ctx.restore();}
    }
    return ctx;
}
