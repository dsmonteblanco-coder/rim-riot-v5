// Stage 1: cut named segments out of the converted Rohr takes (out/rk_*.glb from tools/rohr_to_glb.py).
// Usage: node tools/slice_glb.mjs <src_dir> <out_dir> spec.json
// spec: { name: { src, t0, t1, mirror?: true, loop?: true } }  (seconds of the source take)
import fs from 'node:fs';
import path from 'node:path';
const [srcDir, outDir, specFile] = process.argv.slice(2);
const spec = JSON.parse(fs.readFileSync(specFile, 'utf8'));
fs.mkdirSync(outDir, { recursive: true });
function readGlb(p) { const b = fs.readFileSync(p); const jl = b.readUInt32LE(12); const j = JSON.parse(b.slice(20, 20 + jl).toString()); const bin = b.slice(20 + jl + 8); return { j, bin }; }
function acc(j, bin, i) { const a = j.accessors[i], bv = j.bufferViews[a.bufferView]; const n = { SCALAR: 1, VEC3: 3, VEC4: 4 }[a.type];
  if (a.componentType !== 5126) throw new Error('float only');
  const off = (bv.byteOffset || 0) + (a.byteOffset || 0), stride = bv.byteStride || n * 4, out = [];
  for (let k = 0; k < a.count; k++) { const v = []; for (let c = 0; c < n; c++) v.push(bin.readFloatLE(off + k * stride + c * 4)); out.push(v); }
  return out; }
const LR = s => s.replace(/Left|Right/, m => m === 'Left' ? 'Right' : 'Left');
const manifest = {};
for (const [name, s] of Object.entries(spec)) {
  const { j, bin } = readGlb(path.join(srcDir, s.src + '.glb'));
  const anim = j.animations[0];
  const tracks = [];
  for (const ch of anim.channels) {
    const node = j.nodes[ch.target.node].name; const smp = anim.samplers[ch.sampler];
    if (!(ch.target.path === 'rotation' || (ch.target.path === 'translation' && /Hips$/.test(node)))) continue;
    if (smp.interpolation && !['LINEAR', 'STEP'].includes(smp.interpolation)) throw new Error('interp ' + smp.interpolation);
    const times = acc(j, bin, smp.input).map(v => v[0]), vals = acc(j, bin, smp.output);
    tracks.push({ node, path: ch.target.path, times, vals });
  }
  const sample = (tr, t) => { const ts = tr.times; if (t <= ts[0]) return tr.vals[0].slice(); if (t >= ts.at(-1)) return tr.vals.at(-1).slice();
    let k = 0; while (ts[k + 1] < t) k++; const u = (t - ts[k]) / (ts[k + 1] - ts[k]); const a = tr.vals[k], b = tr.vals[k + 1];
    if (tr.path === 'rotation' && a.length === 4) { let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]; const sg = d < 0 ? -1 : 1; const q = a.map((x, i) => x * (1 - u) + b[i] * u * sg); const l = Math.hypot(...q); return q.map(x => x / l); }
    return a.map((x, i) => x * (1 - u) + b[i] * u); };
  const fps = 30, dur = s.t1 - s.t0, N = Math.max(2, Math.round(dur * fps) + 1);
  const times = Array.from({ length: N }, (_, i) => i * dur / (N - 1));
  const outTracks = [];
  for (const tr of tracks) {
    if (!(tr.path === 'rotation' || (tr.path === 'translation' && /Hips$/.test(tr.node)))) continue;
    let node = tr.node.replace('mixamorig:', 'mixamorig');
    let vals = times.map(t => sample(tr, s.t0 + t));
    if (s.mirror) { node = LR(node); vals = vals.map(v => tr.path === 'rotation' ? [v[0], -v[1], -v[2], v[3]] : [-v[0], v[1], v[2]]); }
    if (s.loop) { // close the loop: blend the tail toward the first pose over the last 0.15 s
      const bl = Math.min(0.15, dur / 3);
      vals = vals.map((v, i) => { const t = times[i]; if (t < dur - bl) return v; const u = (t - (dur - bl)) / bl, w = u * u * (3 - 2 * u) * .5;
        if (tr.path === 'rotation') { const f = vals[0]; let d = v[0] * f[0] + v[1] * f[1] + v[2] * f[2] + v[3] * f[3]; const sg = d < 0 ? -1 : 1; const q = v.map((x, k) => x * (1 - w) + f[k] * w * sg); const l = Math.hypot(...q); return q.map(x => x / l); }
        return v.map((x, k) => x * (1 - w) + vals[0][k] * w); });
    }
    outTracks.push({ node, path: tr.path, vals });
  }
  // write GLB: nodes copied (names normalised), one animation
  const nodes = j.nodes.map(n => ({ ...n, name: n.name.replace('mixamorig:', 'mixamorig') }));
  const idx = Object.fromEntries(nodes.map((n, i) => [n.name, i]));
  const parts = [], views = [], accs = [];
  let off = 0;
  const push = (arr, type) => { const n = { SCALAR: 1, VEC3: 3, VEC4: 4 }[type]; const buf = Buffer.alloc(arr.length * n * 4);
    arr.forEach((v, i) => (type === 'SCALAR' ? [v] : v).forEach((x, c) => buf.writeFloatLE(x, (i * n + c) * 4)));
    parts.push(buf); views.push({ buffer: 0, byteOffset: off, byteLength: buf.length }); off += buf.length;
    const a = { bufferView: views.length - 1, componentType: 5126, count: arr.length, type };
    if (type === 'SCALAR') { a.min = [Math.min(...arr)]; a.max = [Math.max(...arr)]; }
    accs.push(a); return accs.length - 1; };
  const ti = push(times, 'SCALAR');
  const channels = [], samplers = [];
  for (const tr of outTracks) { if (idx[tr.node] == null) continue; const oi = push(tr.vals, tr.path === 'rotation' ? 'VEC4' : 'VEC3');
    samplers.push({ input: ti, output: oi, interpolation: 'LINEAR' }); channels.push({ sampler: samplers.length - 1, target: { node: idx[tr.node], path: tr.path } }); }
  const binOut = Buffer.concat(parts);
  const json = { asset: { version: '2.0', generator: 'rim-riot slice_glb' }, scene: j.scene ?? 0, scenes: j.scenes, nodes, animations: [{ name, channels, samplers }], buffers: [{ byteLength: binOut.length }], bufferViews: views, accessors: accs };
  let js = Buffer.from(JSON.stringify(json)); const pad = (4 - js.length % 4) % 4; js = Buffer.concat([js, Buffer.alloc(pad, 0x20)]);
  const bp = (4 - binOut.length % 4) % 4; const binP = Buffer.concat([binOut, Buffer.alloc(bp)]);
  const head = Buffer.alloc(12); head.writeUInt32LE(0x46546C67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + 8 + js.length + 8 + binP.length, 8);
  const jh = Buffer.alloc(8); jh.writeUInt32LE(js.length, 0); jh.writeUInt32LE(0x4E4F534A, 4);
  const bh = Buffer.alloc(8); bh.writeUInt32LE(binP.length, 0); bh.writeUInt32LE(0x004E4942, 4);
  fs.writeFileSync(path.join(outDir, name + '.glb'), Buffer.concat([head, jh, js, bh, binP]));
  manifest[name] = { ...s, sec: +dur.toFixed(3) };
}
fs.writeFileSync(path.join(outDir, 'segments.json'), JSON.stringify(manifest, null, 1));
console.log(Object.keys(manifest).length, 'segments');
