import { PAPER, paintPrintSheet } from './print-layout.js?v=d21c50735486';
// Lossless 300-dpi image PDF: no external requests, packages, fonts or PDF services.
// The browser's print route remains vector-based. Only one raster page is held at a time.
const encoder=new TextEncoder();
const enc=s=>encoder.encode(s);
const pt=n=>n.toFixed(4);
const pause=()=>new Promise(resolve=>setTimeout(resolve,0));
// At most 128 scanlines of RGBA and predicted RGB are allocated at once.
export async function rgbStream(ctx,width,height) {
    const stride=width*3, rgbaStride=width*4, stripeRows=128;
    let y=0, previous=new Uint8Array(rgbaStride);
    const stripes=new ReadableStream({
        pull(controller){
            if(y>=height){controller.close();return;}
            const rows=Math.min(stripeRows,height-y);
            const rgba=ctx.getImageData(0,y,width,rows).data;
            const raw=new Uint8Array((stride+1)*rows);
            // The PNG Up predictor must retain the previous scanline across stripes.
            for(let row=0;row<rows;row++){
                let off=row*(stride+1);raw[off++]=2;
                for(let x=0;x<width;x++){
                    const i=row*rgbaStride+x*4, prev=i-rgbaStride;
                    for(let c=0;c<3;c++)raw[off++]=(rgba[i+c]-(row?rgba[prev+c]:previous[x*4+c]))&255;
                }
            }
            previous.set(rgba.subarray((rows-1)*rgbaStride));
            y+=rows;
            controller.enqueue(raw);
        }
    });
    return new Uint8Array(await new Response(stripes.pipeThrough(new CompressionStream('deflate'))).arrayBuffer());
}
export async function createPrintPdf(pages,onProgress=()=>{}) {
    if(!pages.length)throw Error('EMPTY_PDF');
    if(typeof CompressionStream==='undefined')throw Error('PDF_UNSUPPORTED');
    const parts=[],offsets=[0];let position=0;
    const put=value=>{const b=typeof value==='string'?enc(value):value;parts.push(b);position+=b.byteLength;};
    const object=(id,body)=>{offsets[id]=position;put(`${id} 0 obj\n`);put(body);put('\nendobj\n');};
    const stream=(id,dict,data)=>{offsets[id]=position;put(`${id} 0 obj\n<< ${dict} /Length ${data.byteLength} >>\nstream\n`);put(data);put('\nendstream\nendobj\n');};
    put('%PDF-1.4\n');put(new Uint8Array([37,226,227,207,211,10]));
    object(1,'<< /Type /Catalog /Pages 2 0 R >>');
    object(2,`<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_,i)=>`${3+i*3} 0 R`).join(' ')}] >>`);
    const canvas=document.createElement('canvas');
    try {
        for(let i=0;i<pages.length;i++) {
            onProgress(i+1,pages.length);await pause();
            const ctx=await paintPrintSheet(pages[i],canvas),w=canvas.width,h=canvas.height;
            const image=await rgbStream(ctx,w,h),page=3+i*3,contents=page+1,img=page+2;
            object(page,`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pt(PAPER.width)} ${pt(PAPER.height)}] /Resources << /XObject << /Sheet ${img} 0 R >> >> /Contents ${contents} 0 R >>`);
            stream(contents,'',enc(`q\n${pt(PAPER.width)} 0 0 ${pt(PAPER.height)} 0 0 cm\n/Sheet Do\nQ\n`));
            stream(img,`/Type /XObject /Subtype /Image /Width ${w} /Height ${h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /FlateDecode /DecodeParms << /Predictor 15 /Colors 3 /BitsPerComponent 8 /Columns ${w} >>`,image);
        }
    }finally{canvas.width=canvas.height=1;}
    const xref=position;put(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`);
    for(let i=1;i<offsets.length;i++)put(`${String(offsets[i]).padStart(10,'0')} 00000 n \n`);
    put(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
    return new Blob(parts,{type:'application/pdf'});
}
