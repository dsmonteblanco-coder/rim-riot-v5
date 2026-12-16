# Stage 1: Anderson Rohr "Free Mocap Pack 09: Basketball" (iClone FBX, mixamorig names, Mixamo-standard T-pose rest)
# -> animation-only GLB per take + manifest entry with the hips path per frame (glTF axes, metres).
# Same output contract as tools/mixamo_to_glb.py (played by hooper-retarget nativeMocap).
# Usage: blender -b --python tools/rohr_to_glb.py -- <out_dir> name=/path/clip.fbx [name=/path/clip.fbx ...]
import bpy, sys, os, json
argv = sys.argv[sys.argv.index('--') + 1:]
OUT = argv[0]; os.makedirs(OUT, exist_ok=True)
mp = os.path.join(OUT, 'manifest.json')
MAN = json.load(open(mp)) if os.path.exists(mp) else {}
for spec in argv[1:]:
    name, path = spec.split('=', 1)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.fbx(filepath=path, automatic_bone_orientation=False, ignore_leaf_bones=True)
    arm = next(o for o in bpy.context.scene.objects if o.type == 'ARMATURE')
    for o in list(bpy.context.scene.objects):
        if o.type != 'ARMATURE': bpy.data.objects.remove(o)
    for b in arm.pose.bones:
        if b.name.startswith('mixamorig:'): b.name = 'mixamorig' + b.name[len('mixamorig:'):]
    act = arm.animation_data.action; act.name = name
    a, b = [int(round(x)) for x in act.frame_range]
    sc = bpy.context.scene; fps = sc.render.fps / sc.render.fps_base
    sc.frame_start, sc.frame_end = a, b
    P = arm.pose.bones; H = []
    for f in range(a, b + 1):
        sc.frame_set(f); w = arm.matrix_world @ P['mixamorigHips'].head
        H.append([round(w.x, 4), round(w.z, 4), round(-w.y, 4)])  # blender z-up -> glTF y-up
    s = arm.matrix_world.to_scale()[0]
    leg = (arm.data.bones['mixamorigLeftUpLeg'].length + arm.data.bones['mixamorigLeftLeg'].length) * s
    sec = max(1e-3, (b - a) / fps)
    MAN[name] = {'src': 'Rohr Mocap Pack 09 (iClone) ' + os.path.basename(path), 'sec': round(sec, 4), 'fps': fps, 'leg': round(leg, 4), 'hips': H}
    out = os.path.join(OUT, name + '.glb')
    bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_animations=True, export_frame_range=True,
        export_force_sampling=True, export_animation_mode='ACTIVE_ACTIONS', export_skins=False, export_yup=True)
    print('ROHR', name, round(sec, 2), os.path.getsize(out))
json.dump(MAN, open(mp, 'w'), separators=(',', ':'))
