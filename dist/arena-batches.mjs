// Instance static arena siblings only. Match the object's render state and
// keep named, transparent, skinned, or independently-decorated objects intact.
export function batchArena(T,root){
 const geometryGroups=new Map(), flatLamps=new Map(), plain=new WeakMap();
 const mergeMaterial=mat=>{
  if(!mat.isMeshBasicMaterial||mat.map||mat.envMap||mat.customProgramCacheKey!==T.Material.prototype.customProgramCacheKey||
   mat.onBeforeCompile!==T.Material.prototype.onBeforeCompile)return mat;
  if(plain.has(mat))return plain.get(mat);
  // Basic LED fixtures were created with separate but equivalent materials.
  // Exact serialized equality (excluding identity) gives those a shared batch
  // without coalescing anything with a different color or render configuration.
  const state=mat.toJSON();delete state.uuid;
  const key=JSON.stringify(state);
  if(!flatLamps.has(key))flatLamps.set(key,mat);
  const result=flatLamps.get(key);plain.set(mat,result);return result;
 };
 for(const mesh of root.children.slice()){
  if(!mesh.isMesh||mesh.isInstancedMesh||mesh.isSkinnedMesh||!mesh.visible||!mesh.material||
   Array.isArray(mesh.material)||mesh.material.transparent||mesh.material.opacity!==1||mesh.name||
   mesh.children.length||mesh.geometry.morphAttributes?.position?.length||
   mesh.onBeforeRender!==T.Object3D.prototype.onBeforeRender||mesh.onAfterRender!==T.Object3D.prototype.onAfterRender)continue;
  let materials=geometryGroups.get(mesh.geometry);
  if(!materials)geometryGroups.set(mesh.geometry,materials=new Map());
  const material=mergeMaterial(mesh.material);
  let renderStates=materials.get(material);
  if(!renderStates)materials.set(material,renderStates=new Map());
  const key=[mesh.castShadow,mesh.receiveShadow,mesh.layers.mask,mesh.renderOrder,mesh.frustumCulled].join(':');
  let list=renderStates.get(key);
  if(!list)renderStates.set(key,list=[]);
  list.push(mesh);
 }
 let source=0,draws=0;
 for(const [geo,mats] of geometryGroups)for(const [mat,states] of mats)for(const meshes of states.values()){
  if(meshes.length<2)continue;
  const inst=new T.InstancedMesh(geo,mat,meshes.length),first=meshes[0];
  inst.name='arena-static';inst.layers.mask=first.layers.mask;inst.renderOrder=first.renderOrder;
  inst.castShadow=first.castShadow;inst.receiveShadow=first.receiveShadow;inst.frustumCulled=first.frustumCulled;
  for(let i=0;i<meshes.length;i++){
   const node=meshes[i];if(node.matrixAutoUpdate)node.updateMatrix();
   inst.setMatrixAt(i,node.matrix);root.remove(node);
  }
  inst.computeBoundingSphere();inst.instanceMatrix.needsUpdate=true;
  root.add(inst);source+=meshes.length;draws++;
 }
 return {source,draws};
}
