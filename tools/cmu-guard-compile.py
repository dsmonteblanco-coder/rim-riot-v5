# CMU Graphics Lab basketball 06_14: local BVH -> temporary skeleton GLB.
# The game artifact is produced by bake-guard-capture.mjs, NOT this file.
# blender -b --python tools/cmu-guard-compile.py -- INPUT.bvh TEMP.glb
import bpy, sys
src, out = sys.argv[sys.argv.index('--')+1:]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_anim.bvh(filepath=src, global_scale=0.056444, frame_start=1,
    use_fps_scale=False, update_scene_fps=False, update_scene_duration=True,
    axis_forward='-Z', axis_up='Y')
ob=bpy.context.object
mapping={'Hips':'Hips','LowerBack':'Spine','Spine':'Spine1','Spine1':'Spine2','Neck':'Neck','Head':'Head'}
for side in ('Left','Right'):
    for bone in ('Shoulder','Arm','ForeArm','Hand','UpLeg','Leg','Foot','ToeBase'):
        mapping[side+bone]=side+bone
for pb in ob.pose.bones:
    if pb.name in mapping:
        pb.name='mixamorig'+mapping[pb.name]
ob.name='Armature'
action=ob.animation_data.action;action.name='cmu_guard_take'
sx=bpy.context.scene
sx.frame_start,sx.frame_end=map(int,action.frame_range);sx.render.fps=120
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_animations=True,
    export_frame_range=True, export_force_sampling=True,export_frame_step=1,
    export_animation_mode='ACTIVE_ACTIONS',export_skins=False,export_def_bones=False,
    export_yup=True,export_apply=False)
