# Round 17: Mixamo FBX (mixamorig bones, "Without Skin" or with) -> animation-only GLB + manifest entry,
# for hooper-retarget.mjs applyMocap(). Same output contract as tools/cmu_to_glb.py.
# Usage: blender -b --python tools/mixamo_to_glb.py -- <out_dir> name=/path/clip.fbx [name=/path/clip.fbx ...]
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
        if o.type == 'MESH': bpy.data.objects.remove(o)
    for b in arm.pose.bones:
        if b.name.startswith('mixamorig:'): b.name = 'mixamorig' + b.name[len('mixamorig:'):]
    act = arm.animation_data.action; act.name = name
    a, b = [int(round(x)) for x in act.frame_range]
    sc = bpy.context.scene; fps = sc.render.fps / sc.render.fps_base
    sc.frame_start, sc.frame_end = a, b
    P = arm.pose.bones
    sc.frame_set(a); h0 = (arm.matrix_world @ P['mixamorigHips'].head).copy()
    sc.frame_set(b); h1 = (arm.matrix_world @ P['mixamorigHips'].head).copy()
    s = arm.matrix_world.to_scale()[0]
    leg = (arm.data.bones['mixamorigLeftUpLeg'].length + arm.data.bones['mixamorigLeftLeg'].length) * s
    sec = max(1e-3, (b - a) / fps)
    MAN[name] = {'src': 'Mixamo ' + os.path.basename(path), 'speed': round((h1 - h0).xy.length / sec, 4), 'leg': round(leg, 4), 'sec': round(sec, 4),
                 'dx': round(h1.x - h0.x, 3), 'dy': round(h1.y - h0.y, 3)}
    out = os.path.join(OUT, name + '.glb')
    bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_animations=True, export_frame_range=True,
        export_force_sampling=True, export_animation_mode='ACTIVE_ACTIONS', export_skins=False, export_yup=True)
    print('MIX', name, MAN[name], os.path.getsize(out))
json.dump(MAN, open(mp, 'w'), indent=1)
