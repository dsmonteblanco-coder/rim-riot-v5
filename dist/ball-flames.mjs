// One camera-facing mesh, only rendered when the ball is live and hot.
// Animated tongues and embers are in the shader, not individual meshes.
export function ballFlames(T,parent){
 const controls={clock:{value:0},lean:{value:0},burst:{value:0}};
 const mat=new T.ShaderMaterial({
  uniforms:controls,transparent:true,depthWrite:false,depthTest:true,blending:T.NormalBlending,
  vertexShader:`varying vec2 clothUV;
  void main(){clothUV=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
  fragmentShader:`
  varying vec2 clothUV;
  uniform float clock,lean,burst;
  float tongue(vec2 p,float start,float curl,float length,float seed){
   float v=clamp((p.y-.15)/length,0.0,1.0);
   float center=start*(1.0-0.64*v)+curl*v*v+sin(v*8.5-clock*15.0+seed)*.092*v;
   float width=mix(.26,.012,pow(v,.86));
   float cap=1.0-smoothstep(.80,1.0,v);
   return (1.0-smoothstep(width*.56,width,abs(p.x-center)))*cap*smoothstep(.09,.22,p.y);
  }
  void main(){
   vec2 p=vec2((clothUV.x-.5)*2.0,clothUV.y);
   p.x-=lean*max(0.0,p.y-.28);
   float phase=clock*14.1;
   float a=tongue(p,-.27,.21,.61+.053*sin(phase+2.2),0.3);
   float b=tongue(p,.23,-.19,.56+.047*sin(phase+4.2),1.7);
   float c=tongue(p,-.02,.07,.78+.066*sin(phase),2.7);
   float root=1.0-smoothstep(.56,1.0,length(vec2(p.x/.48,(p.y-.23)/.22)));
   float fire=max(max(a,b),max(c,root*.77));
   float heat=clamp((1.0-p.y)*.92+root*.35,0.0,1.0);
   vec3 core=mix(vec3(1.0,.075,.008),vec3(1.0,.86,.18),heat);
   float halo=(1.0-smoothstep(.24,1.0,length(vec2(p.x,(p.y-.36)*1.7))))*.27;
   float embers=0.0;
   for(int i=0;i<7;i++){
    float n=float(i),u=fract(clock*(1.15+n*.071)+n*.149);
    vec2 seed=vec2(sin(n*18.3)*(.15+.64*u)+sin(u*5.0+n)*.13,.19+u*.77);
    float spark=1.0-smoothstep(.014,.039,length(vec2((p.x-seed.x)*.72,p.y-seed.y)));
    embers+=spark*sin(u*3.14159)*.94;
   }
   vec3 col=mix(vec3(1.0,.19,.019),core,clamp(fire*1.12+embers,0.0,1.0));
   float alpha=clamp(fire*.96+halo+embers*(.70+burst*.20),0.0,1.0);
   alpha*=smoothstep(0.0,.045,p.y)*(1.0-smoothstep(.95,1.0,p.y));
   if(alpha<.018)discard;
   gl_FragColor=vec4(col+vec3(.22,.10,.01)*embers,alpha);
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
  }`
 });
 const sprite=new T.Mesh(new T.PlaneGeometry(1,1),mat),right=new T.Vector3();
 sprite.visible=false;sprite.renderOrder=4;sprite.name='On Fire flame';
 parent.add(sprite);
 return {sprite,draw(ball,camera,t,hot,source,ignition){
  sprite.visible=hot;
  if(!hot)return;
  right.set(1,0,0).applyQuaternion(camera.quaternion);
  const boost=Math.max(0,1-Math.max(0,t-ignition)*3.4);
  controls.clock.value=t;
  controls.lean.value=-T.MathUtils.clamp(right.x*(source?.vx??0)+right.z*(source?.vz??0),-9,9)*.046;
  controls.burst.value=boost;
  sprite.position.set(ball.x,ball.y+.205,ball.z);
  sprite.quaternion.copy(camera.quaternion);
  sprite.scale.set(.70+.10*boost,.79+.13*boost,1);
 }};
}
