# Round 17: re-rest the hooper skeleton onto the Mixamo standard rest (X Bot T-pose bone frames, hooper proportions),
# keeping every mesh's skin weights (same mixamorig bone names) so faces, hair, jerseys and shoes stay bound.
# - Trunk, limbs, head, hands, fingers: posed to the Mixamo frame, mesh baked into that pose, pose applied as rest.
# - Feet / toes: frame changed in edit mode only (the mesh foot is already flat, like Mixamo's rest foot).
# - The baked-in clips (idle, run, dribble, slide, jump ...) are re-keyed so they deform the mesh exactly as before.
# Usage: blender -b --python tools/rerig_mixamo.py -- <hooper_raw.glb> <mixamo_ref.fbx> <out.glb>
import bpy, sys
from mathutils import Matrix
argv = sys.argv[sys.argv.index('--') + 1:]
SRC, REF, OUT = argv
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.fbx(filepath=REF, ignore_leaf_bones=True)
xa = next(o for o in bpy.context.scene.objects if o.type == 'ARMATURE')
XR = {}
for b in xa.data.bones:
    m = xa.matrix_world @ b.matrix_local
    XR[b.name.replace('mixamorig:', 'mixamorig')] = m.to_quaternion().normalized().to_matrix().to_4x4()
for o in list(bpy.context.scene.objects): bpy.data.objects.remove(o)
for a in list(bpy.data.actions): bpy.data.actions.remove(a)
bpy.ops.import_scene.gltf(filepath=SRC)
arm = next(o for o in bpy.context.scene.objects if o.type == 'ARMATURE')
assert arm.matrix_world == Matrix.Identity(4)
meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH']
def _walk(b, out):
    out.append(b)
    for c in b.children: _walk(c, out)
bones = []
for b in arm.data.bones:
    if not b.parent: _walk(b, bones)   # parents first
FRAMEONLY = lambda n: any(k in n for k in ('Foot', 'Toe'))
R0 = {b.name: b.matrix_local.copy() for b in bones}
rel = lambda R, b: R[b.parent.name].inverted() @ R[b.name] if b.parent else R[b.name]
# 1) old animation, as armature-space bone matrices at every key time
ad = arm.animation_data or arm.animation_data_create()
acts = [a for a in bpy.data.actions]
OLD = {}
sc = bpy.context.scene
for a in acts:
    ad.action = a
    ts = sorted({round(k.co.x, 4) for fc in a.fcurves for k in fc.keyframe_points})
    fr = []
    for t in ts:
        sc.frame_set(int(t), subframe=t - int(t)); bpy.context.view_layer.update()
        fr.append((t, {pb.name: pb.matrix.copy() for pb in arm.pose.bones}))
    OLD[a.name] = fr
ad.action = None
for pb in arm.pose.bones: pb.matrix_basis = Matrix.Identity(4)
bpy.context.view_layer.update()
# 2) target pose P (armature space): Mixamo frame at the hooper's own joint positions
P = {}
for b in bones:
    if b.parent: base = P[b.parent.name] @ rel(R0, b)
    else: base = R0[b.name].copy()
    if b.name in XR and not FRAMEONLY(b.name): M = Matrix.Translation(base.translation) @ XR[b.name]
    else: M = base
    P[b.name] = M
for b in bones:
    pb = arm.pose.bones[b.name]
    pb.matrix_basis = (P[b.parent.name] @ rel(R0, b)).inverted() @ P[b.name] if b.parent else R0[b.name].inverted() @ P[b.name]
bpy.context.view_layer.update()
# 3) bake meshes into the pose, pose -> rest, rebind
for o in meshes:
    md = next((m for m in o.modifiers if m.type == 'ARMATURE'), None)
    if not md: continue
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.modifier_apply(modifier=md.name)
bpy.context.view_layer.objects.active = arm
bpy.ops.object.mode_set(mode='POSE'); bpy.ops.pose.armature_apply(selected=False); bpy.ops.object.mode_set(mode='EDIT')
for eb in arm.data.edit_bones:            # 4) feet / toes: Mixamo frame without moving the mesh
    if FRAMEONLY(eb.name) and eb.name in XR:
        L = eb.length; h = eb.head.copy(); eb.matrix = Matrix.Translation(h) @ XR[eb.name]; eb.length = L
bpy.ops.object.mode_set(mode='OBJECT')
for o in meshes:
    if o.parent == arm and not any(m.type == 'ARMATURE' for m in o.modifiers):
        m = o.modifiers.new('Armature', 'ARMATURE'); m.object = arm
RF = {b.name: b.matrix_local.copy() for b in arm.data.bones}
bones = []
for b in arm.data.bones:
    if not b.parent: _walk(b, bones)   # fresh refs after edit mode
# 5) re-key: same mesh deformation as before. M_new = M_old @ P^-1 @ R_final
for a in acts:
    na = bpy.data.actions.new(a.name.replace('_Armature', ''))
    ad.action = na
    for t, Mo in OLD[a.name]:
        Mn = {b.name: Mo[b.name] @ P[b.name].inverted() @ RF[b.name] for b in bones}
        for b in bones:
            pb = arm.pose.bones[b.name]; pb.rotation_mode = 'QUATERNION'
            basis = (Mn[b.parent.name] @ rel(RF, b)).inverted() @ Mn[b.name] if b.parent else RF[b.name].inverted() @ Mn[b.name]
            loc, rot, scl = basis.decompose()
            pb.location = loc; pb.rotation_quaternion = rot; pb.scale = (1, 1, 1)
            pb.keyframe_insert('location', frame=t); pb.keyframe_insert('rotation_quaternion', frame=t)
    na.use_fake_user = True
    bpy.data.actions.remove(a)
ad.action = None
for pb in arm.pose.bones: pb.matrix_basis = Matrix.Identity(4)
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_animations=True, export_animation_mode='ACTIONS',
    export_force_sampling=False, export_extras=True, export_skins=True, export_yup=True, export_apply=False)
print('RERIG ok', len(acts), 'actions', [a.name for a in bpy.data.actions])
