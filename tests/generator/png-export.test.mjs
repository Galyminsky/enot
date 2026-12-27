import test from 'node:test';
import assert from 'node:assert/strict';
import { inflateSync } from 'node:zlib';
import { encodePrintPng, zipPngPages } from '../../assets/js/generator/print-png.js';

test('PNG preserves RGB pixels, physical density and valid compressed scanlines', async () => {
    const pixels = Uint8Array.of(255,0,0,255, 0,255,0,255, 0,0,255,255, 255,255,255,255);
    const ctx = { getImageData: (_x, y, width, rows) => ({data:pixels.slice(y*width*4,(y+rows)*width*4)}) };
    const png = await encodePrintPng(ctx,2,2);
    assert.equal(png.type,'image/png');
    const data = Buffer.from(await png.arrayBuffer());
    assert.deepEqual([...data.subarray(0,8)],[137,80,78,71,13,10,26,10]);
    const chunks = new Map();
    for(let offset=8;offset<data.length;) {
        const length=data.readUInt32BE(offset);
        const type=data.toString('ascii',offset+4,offset+8);
        chunks.set(type,data.subarray(offset+8,offset+8+length));
        offset+=12+length;
    }
    assert.deepEqual([...chunks.keys()],['IHDR','pHYs','IDAT','IEND']);
    assert.equal(chunks.get('IHDR').readUInt32BE(0),2);
    assert.equal(chunks.get('IHDR').readUInt32BE(4),2);
    assert.deepEqual([...chunks.get('IHDR').subarray(8)],[8,2,0,0,0]);
    assert.equal(chunks.get('pHYs').readUInt32BE(0),11811);
    assert.equal(chunks.get('pHYs').readUInt32BE(4),11811);
    assert.equal(chunks.get('pHYs')[8],1);
    assert.deepEqual([...inflateSync(chunks.get('IDAT'))],[2,255,0,0,0,255,0,2,1,0,255,255,0,255]);
});

test('ZIP stores each PNG in page order, with correct CRC and directory offsets', async () => {
    const first=Buffer.from('123456789'), second=Buffer.from('second');
    const zip=zipPngPages([first,second]);
    assert.equal(zip.type,'application/zip');
    const data=Buffer.from(await zip.arrayBuffer());
    const end=data.length-22;
    assert.equal(data.readUInt32LE(end),0x06054b50);
    assert.equal(data.readUInt16LE(end+10),2);
    let dir=data.readUInt32LE(end+16);
    for(const [i,expected] of [first,second].entries()) {
        assert.equal(data.readUInt32LE(dir),0x02014b50);
        const offset=data.readUInt32LE(dir+42);
        const nameLen=data.readUInt16LE(dir+28);
        const name='page-00'+(i+1)+'.png';
        assert.equal(data.toString('ascii',dir+46,dir+46+nameLen),name);
        assert.equal(data.readUInt32LE(offset),0x04034b50);
        assert.equal(data.readUInt16LE(offset+8),0);
        assert.equal(data.readUInt32LE(offset+18),expected.length);
        if(i===0) assert.equal(data.readUInt32LE(offset+14),0xcbf43926);
        assert.equal(data.readUInt32LE(dir+16),data.readUInt32LE(offset+14));
        assert.deepEqual(data.subarray(offset+30+nameLen,offset+30+nameLen+expected.length),expected);
        dir+=46+nameLen;
    }
    assert.equal(dir,end);
    assert.throws(()=>zipPngPages([]),/ZIP_SIZE/);
});
