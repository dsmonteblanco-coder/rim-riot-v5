import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import * as T from '../../dist/vendor/three.module.min.js';
import {GLTFLoader} from '../../dist/vendor/addons/loaders/GLTFLoader.js';
// Exercise the real pilot skin, compressed GLB, clip retargeting and game
// pose function without GPU or texture I/O. Not a browser/frame-pacing test.
const assets=new URL('../../dist/',import.meta.url);
export async function pilotRig(search='?qa&player=pilot'){
 globalThis.location={search};
 globalThis.window={};
 const bitmap=new Proxy({}, {get:(_,p)=>p==='createLinearGradient'||p==='createRadialGradient'?()=>({addColorStop(){}}):
  p==='measureText'?()=>({width:48}):p==='getImageData'?()=>({data:new Uint8ClampedArray(65536)}):()=>{}});
 globalThis.document={createElement:()=>({getContext:()=>bitmap})};
 T.TextureLoader.prototype.load=function(){return new T.Texture();};
 globalThis.fetch=async path=>new Response(await fs.readFile(new URL(path,assets)));
 GLTFLoader.prototype.loadAsync=async function(path){
  const bytes=await fs.readFile(new URL(path,assets));
  this.register(()=>({name:'EXT_texture_webp',loadTexture:()=>Promise.resolve(null)}));
  return this.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
 };
 const {hooperReady,createAthlete,poseAthlete}=await import('../../dist/hooper-rig.mjs');
 assert.ok(await hooperReady,'expected to decode the shipped rig');
 const a=createAthlete(new T.Scene(),false,22);
 await new Promise(resolve=>setImmediate(resolve));
 assert.ok(a.hooper);
 return {a,poseAthlete,createAthlete};
}

