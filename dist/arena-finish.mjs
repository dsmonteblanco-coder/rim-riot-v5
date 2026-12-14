/* Arena look-dev only. Never writes simulation or controller state. */
export const ARENA_LOOK = Object.freeze({
  paint:'#172943', trim:'#f0c38d', border:'#101824',
  maple:0xf0d5ae, riser:0x142033, seats:0x1a2839, steel:0x313b47,
  warm:0xfff3e3, cool:0xc8e0ff, light:3.05, rimLight:1.19
});
const pattern = i => ((i * .61803398875) % 1 + 1) % 1;
export function crowdTile(i) { return Math.min(15,Math.floor(pattern(i+1)*16)); }

export function drawArenaSignature(g,w,h){
  g.fillStyle='#101824';g.fillRect(0,0,w,h);
  g.fillStyle='#eac69a';g.fillRect(0,0,w,3);g.fillRect(0,h-3,w,3);
  g.textAlign='center';g.textBaseline='middle';
  const labels=['RIM RIOT','NIGHT GAME','BROADCAST'];
  for(let i=0;i<labels.length;i++){
    const x=(i+.5)*w/3;
    g.fillStyle=i===1?'#f9d6aa':'#f1f6ff';
    g.font='italic 900 34px Arial,sans-serif';g.fillText(labels[i],x,h*.52);
    if(i<labels.length-1){g.fillStyle='#5e6f87';g.fillRect((i+1)*w/3,h*.29,1,h*.42);}
  }
}

// One alpha-tested instanced draw; lower-cost than drawing 3D body + head for every seat.
export function makeCrowdCards(T,seats,texture){
  const g=new T.PlaneGeometry(.68,1.26);
  const cells=new Float32Array(seats.length*2);
  const sways=new Float32Array(seats.length);
  for(let i=0;i<seats.length;i++){
    const tile=crowdTile(i);
    cells[i*2]=tile%4;cells[i*2+1]=3-Math.floor(tile/4);
    sways[i]=pattern(i*5+17);
  }
  g.setAttribute('seatCell',new T.InstancedBufferAttribute(cells,2));
  g.setAttribute('seatSway',new T.InstancedBufferAttribute(sways,1));
  const mat=new T.MeshBasicMaterial({map:texture,alphaTest:.45,side:T.DoubleSide,color:0xe3e4e9});
  const u={value:0};
  mat.onBeforeCompile=sh=>{
    sh.uniforms.crowdClock=u;
    sh.vertexShader=sh.vertexShader
      .replace('#include <common>','#include <common>\nattribute vec2 seatCell; attribute float seatSway; uniform float crowdClock;')
      .replace('#include <uv_vertex>',`#include <uv_vertex>
        #ifdef USE_MAP
          vMapUv = (seatCell + vMapUv*0.988 + 0.006) * .25;
        #endif`)
      .replace('#include <begin_vertex>',`#include <begin_vertex>
        transformed.x += sin(crowdClock*.76+seatSway*83.)*0.018*smoothstep(-.5,.63,position.y);
        transformed.y += sin(crowdClock*.93+seatSway*51.)*0.012*smoothstep(-.48,.63,position.y);`);
  };
  mat.customProgramCacheKey=()=> 'rr-spectator-atlas-1';
  const cards=new T.InstancedMesh(g,mat,seats.length);
  const mx=new T.Matrix4(), p=new T.Vector3(), s=new T.Vector3(), q=new T.Quaternion(), yAxis=new T.Vector3(0,1,0);
  const tint=new T.Color();
  for(let i=0;i<seats.length;i++){
    const [x,y,z,ry,seatSize=1]=seats[i], size=(.84+pattern(i+13)*.17)*seatSize;
    const yaw=ry+(pattern(i*9+14)-.5)*.28;
    q.setFromAxisAngle(yAxis,yaw);
    // Every card faces in toward the floor. Negative-z grandstand is viewed head on.
    p.set(x,y+.55*size,z); s.set(size*(.9+pattern(i*3+8)*.17),size,1);
    cards.setMatrixAt(i,mx.compose(p,q,s));
    const a=.76+.24*pattern(i*7+1);
    cards.setColorAt(i,tint.setRGB(a*.91,a*.96,a));
  }
  cards.computeBoundingSphere();
  return {cards,clock:u};
}

export function floorSheen(material){
  material.onBeforeCompile=sh=>{
    sh.vertexShader=sh.vertexShader
      .replace('#include <common>','#include <common>\nvarying vec2 arenaFloorXZ;')
      .replace('#include <begin_vertex>','#include <begin_vertex>\narenaFloorXZ=(modelMatrix*vec4(position,1.0)).xz;');
    sh.fragmentShader=sh.fragmentShader
      .replace('#include <common>','#include <common>\nvarying vec2 arenaFloorXZ;')
      .replace('#include <opaque_fragment>',`
        vec2 court=arenaFloorXZ;
        vec3 toEye=normalize(cameraPosition-vec3(court.x,0.,court.y));
        float fr=pow(1.-clamp(toEye.y,0.,1.),2.6);
        float fwd=1.-smoothstep(0.,0.82,abs(court.y+6.9));
        vec2 q0=court+vec2(8.,3.2), q1=court+vec2(-7.8,3.2);
        float pools=exp(-dot(q0*q0,vec2(.065,.45)))+exp(-dot(q1*q1,vec2(.065,.45)));
        float mask=1.-smoothstep(13.55,14.28,abs(court.x));
        outgoingLight+=vec3(.30,.39,.54)*(fr*fwd*.42+fr*pools*.34)*mask;
        #include <opaque_fragment>`);
  };
  material.customProgramCacheKey=()=> 'rr-maple-sheen-1';
}
