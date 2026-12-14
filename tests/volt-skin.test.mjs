import assert from 'node:assert/strict';
import {test} from 'node:test';
import fs from 'node:fs';
import {validateSkinBuffer} from '../dist/volt-skin.mjs';
const blob=fs.readFileSync(new URL('../dist/assets/mercer-03-body.bin',import.meta.url));
const buf=blob.buffer.slice(blob.byteOffset,blob.byteOffset+blob.byteLength);
const rig=JSON.parse(fs.readFileSync(new URL('../dist/assets/mercer-03-rig.json',import.meta.url)));
test('single-player skin has a compact indexed mesh and normalized weighted joints',()=>{
 const {count,indexes,d}=validateSkinBuffer(buf,rig.length);
 assert.equal(rig.length,11);
 assert.ok(count>5000&&count<18000);
 assert.ok(indexes/3<24000&&indexes/3>12000);
 const seen=new Set();
 for(let i=0;i<count;i++)for(let j=0;j<4;j++)if(d.getUint8(12+32*i+26+j)>0)seen.add(d.getUint8(12+32*i+22+j));
 assert.equal(seen.size,11);
 assert.ok(blob.byteLength<650000);
});
test('rejects corrupt skin weights before bringing geometry onto the court',()=>{
 const bad=buf.slice(0);
 new DataView(bad).setUint8(12+26,0);
 assert.throws(()=>validateSkinBuffer(bad,rig.length),/weights/);
});
