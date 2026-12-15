# Round 16: CMU Graphics Lab mocap (cgspeed BVH conversion) -> animation-only GLB with mixamorig bone names.
# The output drops straight into hooper-retarget.mjs applyMocap() (same path a Mixamo FBX->GLB export would use).
# Usage: blender -b --python tools/cmu_to_glb.py -- <bvh_dir> <out_dir>
# CMU data: "free for all uses" (http://mocap.cs.cmu.edu). Credit in dist/credits.md.
import bpy, sys, os, json
argv = sys.argv[sys.argv.index('--') + 1:]
SRC, OUT = argv[0], argv[1]
os.makedirs(OUT, exist_ok=True)
MAP = {'Hips':'Hips','LowerBack':'Spine','Spine':'Spine1','Spine1':'Spine2','Neck':'Neck','Head':'Head'}
for s in ('Left','Right'):
    for b in ('Shoulder','Arm','ForeArm','Hand','UpLeg','Leg','Foot','ToeBase'): MAP[s+b] = s+b
# name: (bvh, cycle kind, cycles). 'lift' = start/end the loop on successive lift-offs of the left foot.
CLIPS = {
  'cmu_run':   ('16_55', 'lift', 1),
  'cmu_jog':   ('16_35', 'lift', 1),
  'cmu_walk_drib': ('06_04', 'lift', 1),
  'cmu_back':  ('06_06', 'lift', 1),
  'cmu_side':  ('06_08', 'lift', 1),
  'cmu_stop':  ('16_57', 'whole', 0),
}
def liftoffs(ob, a, b):
    sc = bpy.context.scene; hs = []
    for f in range(a, b + 1):
        sc.frame_set(f); hs.append((ob.matrix_world @ ob.pose.bones['LeftFoot'].head).z)
    lo = sorted(hs)[len(hs)//20]; out = []
    for i in range(1, len(hs)):
        if hs[i-1] < lo + .035 <= hs[i]: out.append(a + i)
    return out
MAN = {}
for name, (bvh, kind, cyc) in CLIPS.items():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_anim.bvh(filepath=os.path.join(SRC, bvh + '.bvh'), global_scale=0.056444, frame_start=1,
        use_fps_scale=False, update_scene_fps=False, update_scene_duration=True, axis_forward='-Z', axis_up='Y')
    ob = bpy.context.object; act = ob.animation_data.action; n = int(act.frame_range[1])
    a, b = 8, n  # frame 1 is the CMU T-pose
    if kind == 'lift':
        L = liftoffs(ob, 12, n); print('LIFT', name, L)
        mid = len(L) // 2 - 1 if len(L) > 3 else 0
        a, b = L[mid], L[mid + cyc]
    # real root travel over the exported cycle (m/s in actor units) + actor leg length: stride matching in game
    sc0 = bpy.context.scene; P = ob.pose.bones
    sc0.frame_set(a); h0 = (ob.matrix_world @ P['Hips'].head).copy(); sc0.frame_set(b); h1 = (ob.matrix_world @ P['Hips'].head).copy()
    MAN[name] = {'src': 'CMU ' + bvh, 'speed': round((h1 - h0).xy.length / max(1e-3, (b - a) / 120), 4),
                 'leg': round(ob.data.bones['LeftUpLeg'].length + ob.data.bones['LeftLeg'].length, 4), 'sec': round((b - a) / 120, 4)}
    for pb in ob.pose.bones:
        if pb.name in MAP: pb.name = 'mixamorig' + MAP[pb.name]
    ob.name = 'Armature'; act.name = name
    sc = bpy.context.scene; sc.frame_start, sc.frame_end = a, b; sc.render.fps = 120
    out = os.path.join(OUT, name + '.glb')
    bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_animations=True, export_frame_range=True,
        export_force_sampling=True, export_frame_step=3, export_animation_mode='ACTIVE_ACTIONS', export_skins=False,
        export_def_bones=False, export_yup=True, export_apply=False)
    print('CMU', name, bvh, 'frames', a, b, 'sec', round((b - a) / 120, 3), os.path.getsize(out))
json.dump(MAN, open(os.path.join(OUT, 'manifest.json'), 'w'), indent=1)
print('MANIFEST', MAN)
