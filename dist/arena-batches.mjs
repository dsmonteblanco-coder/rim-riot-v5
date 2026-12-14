// Preserve each arena transform, color, texture, and shadow. Only opaque,
// static siblings are instanced: net, glass and players stay independent.
export function batchArena(T,root){
 const geometryGroups=new Map();
 for(const mesh of root.children.slice()){
  if(!mesh.isMesh||!mesh.visible||!mesh.material||Array.isArray(mesh.material)||
   mesh.material.transparent||mesh.material.opacity!==1||mesh.name)continue;
  let materials=geometryGroups.get(mesh.geometry);
  if(!materials)geometryGroups.set(mesh.geometry,materials=new Map());
  let list=materials.get(mesh.material);
  if(!list)materials.set(mesh.material,list=[]);
  list.push(mesh);
 }
 let source=0,draws=0;
 for(const [geo,mats] of geometryGroups)for(const [mat,meshes] of mats){
  if(meshes.length<2)continue;
  const inst=new T.InstancedMesh(geo,mat,meshes.length);
  inst.name='arena-static';
  for(let i=0;i<meshes.length;i++){
   const node=meshes[i];node.updateMatrix();
   inst.setMatrixAt(i,node.matrix);root.remove(node);
  }
  inst.computeBoundingSphere();inst.instanceMatrix.needsUpdate=true;
  root.add(inst);source+=meshes.length;draws++;
 }
 return {source,draws};
}
