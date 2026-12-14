import {test} from 'node:test';
import assert from 'node:assert/strict';
import {contour} from '../dist/contour.mjs';
test('rounded garment rings preserve landmarks and do not expand past the seam',()=>{
 const rings=[[0,.16,.11],[.2,.22,.15],[.33,.23,.14],[.45,.19,.10],[.5,.09,.07]];
 const out=contour(rings,4);
 for(let i=0;i<rings.length;i++)assert.deepEqual(out[i*4],rings[i]);
 for(let i=0;i<out.length-1;i++){
  const r=Math.floor(i/4);
  assert.ok(out[i][0]<out[i+1][0]);
  for(let k=1;k<3;k++)assert.ok(out[i][k]>=Math.min(rings[r][k],rings[r+1][k])-1e-10&&out[i][k]<=Math.max(rings[r][k],rings[r+1][k])+1e-10);
 }
});
