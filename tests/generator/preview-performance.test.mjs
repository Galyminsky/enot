import test from 'node:test';
import assert from 'node:assert/strict';
import { createDocument } from '../../assets/js/generator/document/index.js';
import { createPageCache } from '../../assets/js/generator/preview-cache.js';
import { rgbStream } from '../../assets/js/generator/print-pdf.js';
import { fixture, command } from './document-helpers.mjs';

test('preview builds one requested version, reuses it, and invalidates only when the sheet changes', () => {
    const {doc,env}=fixture();
    const calls=[];
    const cache=createPageCache((d,o,v)=>{const page={title:d.metadata.title,view:v,name:o.name,math:d.blocks};calls.push(page);return [page]});
    const options={name:true,class:true,date:true,example:false,layout:'auto'};
    const first=cache.get(doc,options,'color');
    assert.equal(calls.length,1);
    assert.equal(cache.get(doc,{...options,layout:'single'},'color'),first);
    const mono=command(doc,'updateSettings',{settings:{...doc.settings,colorMode:'monochrome'}},env);
    assert.equal(cache.get(mono,options,'color'),first);
    const second=cache.get(mono,options,'monochrome');
    assert.equal(calls.length,2);
    assert.equal(cache.get(doc,options,'monochrome'),second);
    const edited=command(doc,'updateMetadata',{title:'New title'},env);
    assert.equal(cache.get(edited,options,'color')[0].title,'New title');
    assert.equal(calls.length,3);
    const changed=command(edited,'editBlock',{blockId:edited.blocks[0].id,params:{...edited.blocks[0].params,count:7}},env);
    assert.equal(cache.get(changed,options,'color')[0].math[0].tasks.length,7);
    assert.equal(cache.get(changed,{...options,name:false},'color')[0].name,false);
    const blank=createDocument({},env);
    assert.equal(cache.get(blank,options,'color')[0].math.length,0);
    assert.equal(calls.length,6);
    cache.clear();
    cache.get(blank,options,'color');
    assert.equal(calls.length,7);
});

test('failed layout is not cached as a valid page set', () => {
    const {doc}=fixture();
    let attempts=0;
    const cache=createPageCache(()=>{if(++attempts===1)throw Error('LAYOUT');return []});
    assert.throws(()=>cache.get(doc,{},'solutions'),/LAYOUT/);
    assert.deepEqual(cache.get(doc,{},'solutions'),[]);
    assert.equal(attempts,2);
});

test('streamed PDF prediction preserves all pixels across stripe boundaries', async () => {
    const width=17,height=259, stride=width*3;
    const data=Uint8ClampedArray.from({length:width*height*4},(_,i)=>(i*19+Math.floor(i/97)*71)%256);
    const reads=[];
    const ctx={getImageData(x,y,w,h){assert.equal(x,0);assert.equal(w,width);reads.push([y,h]);return {data:data.slice(y*width*4,(y+h)*width*4)};}};
    const compressed=await rgbStream(ctx,width,height);
    assert.deepEqual(reads,[[0,128],[128,128],[256,3]]);
    const decoded=new Uint8Array(await new Response(new Blob([compressed]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
    assert.equal(decoded.length,(stride+1)*height);
    const previous=new Uint8Array(stride);
    for(let y=0;y<height;y++){
        let offset=y*(stride+1);
        assert.equal(decoded[offset++],2);
        for(let x=0;x<stride;x++){
            previous[x]=(decoded[offset++]+previous[x])&255;
            assert.equal(previous[x],data[(y*width+Math.floor(x/3))*4+x%3]);
        }
    }
});
