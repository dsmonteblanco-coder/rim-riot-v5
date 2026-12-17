// Losslessly unpack Meshopt buffer views into a separate GLB for Blender.
// Node 22+. Never overwrites the input or an existing destination.
import {readFile,writeFile} from 'node:fs/promises';
import {MeshoptDecoder} from '../dist/vendor/addons/libs/meshopt_decoder.module.js';
const EXT='EXT_meshopt_compression';
const [src,dst]=process.argv.slice(2);
if(!src||!dst)throw Error('Usage: node tools/make-hooper-edit-copy.mjs input.glb new-output.glb');
const b=await readFile(src),jsonEnd=20+b.readUInt32LE(12);
if(b.toString('ascii',0,4)!=='glTF'||b.readUInt32LE(4)!==2||b.readUInt32LE(8)!==b.length||b.readUInt32LE(jsonEnd+4)!==0x004e4942)throw Error('Expected embedded GLB v2');
const doc=JSON.parse(b.toString('utf8',20,jsonEnd)),raw=b.subarray(jsonEnd+8);
if(doc.buffers.some(x=>x.uri))throw Error('External buffers not permitted');
await MeshoptDecoder.ready;
const parts=[];let offset=0;
const read=(a,n)=>{if(!Number.isSafeInteger(a)||!Number.isSafeInteger(n)||a<0||n<1||a+n>raw.length)throw Error('Invalid view');return raw.subarray(a,a+n);};
for(const v of doc.bufferViews){
 const m=v.extensions?.[EXT];let bytes;
 if(m){
  if(m.buffer!==0||m.count*m.byteStride!==v.byteLength||v.byteLength>32e6)throw Error('Unsupported Meshopt view');
  bytes=Buffer.alloc(v.byteLength);
  MeshoptDecoder.decodeGltfBuffer(bytes,m.count,m.byteStride,read(m.byteOffset||0,m.byteLength),m.mode,m.filter);
  delete v.extensions[EXT];if(!Object.keys(v.extensions).length)delete v.extensions;
 }else{
  if(v.buffer!==0)throw Error('Unsupported external view');
  bytes=read(v.byteOffset||0,v.byteLength);
 }
 v.buffer=0;v.byteOffset=offset;parts.push(bytes);
 const pad=(-bytes.length)&3;if(pad)parts.push(Buffer.alloc(pad));offset+=bytes.length+pad;
}
doc.buffers=[{byteLength:offset}];
for(const list of ['extensionsUsed','extensionsRequired'])if(doc[list])doc[list]=doc[list].filter(x=>x!==EXT);
const str=Buffer.from(JSON.stringify(doc)),data=Buffer.concat([str,Buffer.alloc((-str.length)&3,32)]);
const header=Buffer.alloc(20),bin=Buffer.alloc(8);
header.write('glTF');header.writeUInt32LE(2,4);header.writeUInt32LE(28+data.length+offset,8);header.writeUInt32LE(data.length,12);header.write('JSON',16);
bin.writeUInt32LE(offset);bin.writeUInt32LE(0x004e4942,4);
await writeFile(dst,Buffer.concat([header,data,bin,...parts]),{flag:'wx'});
console.log('Wrote a separate edit copy with matching rig, meshes, textures and clips.');
