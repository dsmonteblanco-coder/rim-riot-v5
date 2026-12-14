// Round 9: tiny procedural arena environment for image-based reflections (floor gloss, skin/cloth specular).
// Built once with PMREM from a dark bowl with bright ceiling light banks and a warm floor bounce. No assets.
import * as T from './vendor/three.module.min.js';
export function arenaEnvironment(renderer) {
  const s = new T.Scene();
  const B = (c, i = 1) => new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(i), side: T.BackSide });
  const room = new T.Mesh(new T.BoxGeometry(60, 24, 60), B('#141c28'));
  room.position.y = 9; s.add(room);
  const F = (c, i) => new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(i), side: T.DoubleSide });
  const floor = new T.Mesh(new T.PlaneGeometry(18, 16), F('#b5804e', .9)); floor.rotation.x = -Math.PI / 2; floor.position.y = -2.9; s.add(floor);
  for (const x of [-7, 0, 7]) for (const z of [-9, 0, 9]) { const l = new T.Mesh(new T.PlaneGeometry(4.5, 1.6), F('#fff3e2', 9)); l.rotation.x = Math.PI / 2; l.position.set(x, 20, z); s.add(l); }
  for (const z of [-26, 26]) { const b = new T.Mesh(new T.PlaneGeometry(40, 3), F('#5a8fd0', 1.6)); b.position.set(0, 5, z); s.add(b); }
  for (const x of [-26, 26]) { const b = new T.Mesh(new T.PlaneGeometry(40, 3), F('#d08a4a', 1.2)); b.rotation.y = Math.PI / 2; b.position.set(x, 4, 0); s.add(b); }
  const pm = new T.PMREMGenerator(renderer);
  const rt = pm.fromScene(s, .02); pm.dispose();
  return rt.texture;
}
