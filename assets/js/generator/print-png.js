import { paintPrintSheet } from './print-layout.js?v=d21c50735486';
import { rgbStream } from './print-pdf.js?v=35ed52ccaa29';

const encoder = new TextEncoder();
const crcTable = Uint32Array.from({length:256}, (_, i) => {
    for(let bit=0;bit<8;bit++) i = (i>>>1) ^ ((i&1) ? 0xedb88320 : 0);
    return i;
});
function crc32(...parts) {
    let crc=0xffffffff;
    for(const bytes of parts) for(const byte of bytes) crc=crcTable[(crc^byte)&255]^(crc>>>8);
    return (crc^0xffffffff)>>>0;
}
function bytes(size, write) {
    const result=new Uint8Array(size);
    write(new DataView(result.buffer));
    return result;
}
function chunk(type, data) {
    const name=encoder.encode(type);
    return [bytes(4,v=>v.setUint32(0,data.length)),name,data,bytes(4,v=>v.setUint32(0,crc32(name,data)))];
}

// Reuse PDF's lossless RGB and PNG Up predictor; record the actual print density.
export async function encodePrintPng(ctx,width,height) {
    const header=bytes(13,v=>{
        v.setUint32(0,width);v.setUint32(4,height);
        v.setUint8(8,8);v.setUint8(9,2); // 8-bit RGB
    });
    const density=bytes(9,v=>{
        v.setUint32(0,11811);v.setUint32(4,11811);v.setUint8(8,1); // 300 dpi in pixels/metre
    });
    const image=await rgbStream(ctx,width,height);
    return new Blob([
        new Uint8Array([137,80,78,71,13,10,26,10]),
        ...chunk('IHDR',header),...chunk('pHYs',density),...chunk('IDAT',image),
        ...chunk('IEND',new Uint8Array())
    ],{type:'image/png'});
}

// PNG is already compressed: ZIP STORE avoids another compression pass and extra memory.
export function zipPngPages(images) {
    if(!images.length || images.length>65535) throw Error('ZIP_SIZE');
    const local=[],central=[];
    let offset=0, directorySize=0;
    const limit=0xfffffffe;
    for(const [i,data] of images.entries()) {
        const name=encoder.encode('page-'+String(i+1).padStart(3,'0')+'.png');
        const crc=crc32(data), size=data.length;
        const header=bytes(30,v=>{
            v.setUint32(0,0x04034b50,true);v.setUint16(4,20,true);
            v.setUint16(12,33,true);v.setUint32(14,crc,true);
            v.setUint32(18,size,true);v.setUint32(22,size,true);v.setUint16(26,name.length,true);
        });
        const dir=bytes(46,v=>{
            v.setUint32(0,0x02014b50,true);v.setUint16(4,20,true);v.setUint16(6,20,true);
            v.setUint16(14,33,true);v.setUint32(16,crc,true);
            v.setUint32(20,size,true);v.setUint32(24,size,true);v.setUint16(28,name.length,true);
            v.setUint32(42,offset,true);
        });
        offset+=header.length+name.length+size;
        directorySize+=dir.length+name.length;
        if(size>limit || offset+directorySize+22>limit) throw Error('ZIP_SIZE');
        local.push(header,name,data);central.push(dir,name);
    }
    const end=bytes(22,v=>{
        v.setUint32(0,0x06054b50,true);
        v.setUint16(8,images.length,true);v.setUint16(10,images.length,true);
        v.setUint32(12,directorySize,true);v.setUint32(16,offset,true);
    });
    return new Blob([...local,...central,end],{type:'application/zip'});
}
export async function createPrintPng(pages,onProgress=()=>{}) {
    if(!pages.length) throw Error('EMPTY_PNG');
    const canvas=document.createElement('canvas'),images=[];
    try {
        for(let i=0;i<pages.length;i++) {
            onProgress(i+1,pages.length);
            await new Promise(resolve=>setTimeout(resolve,0));
            const ctx=await paintPrintSheet(pages[i],canvas);
            const png=await encodePrintPng(ctx,canvas.width,canvas.height);
            if(pages.length===1) return png;
            images.push(new Uint8Array(await png.arrayBuffer()));
        }
        return zipPngPages(images);
    } finally {canvas.width=canvas.height=1;}
}
