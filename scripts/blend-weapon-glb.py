# -*- coding: utf-8 -*-
# Blender 无头批处理：导入 Crowbar 反编译的 reference SMD，绑定已转换的 PNG 材质，导出 GLB
# 用法：blender.exe --background --factory-startup --python blend-weapon-glb.py -- [选项]
#   --work D:/gm/mio_glb_work          工作目录（textures_meta.json / textures/）
#   --out   <GLB输出目录>              默认 <工作目录>/glb_out
#   --only  key1,key2                  仅处理指定槽位（调试用）
# 依赖：Blender Source Tools 插件（io_scene_valvesource，已通过 CLI 安装）
# 输出：<out>/<key>.glb 与 <work>/glb_stats.json（顶点/三角形统计）
import bpy
import json
import os
import sys

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []


def arg_value(name, default=None):
    if name in argv:
        return argv[argv.index(name) + 1]
    return default


WORK = arg_value("--work", "D:/gm/mio_glb_work")
OUT = arg_value("--out", os.path.join(WORK, "glb_out"))
ONLY = arg_value("--only")

META = json.load(open(os.path.join(WORK, "textures_meta.json"), encoding="utf8"))
keys = sorted(META.keys())
if ONLY:
    keys = [k for k in keys if k in ONLY.split(",")]

os.makedirs(OUT, exist_ok=True)

# 启用 Blender Source Tools
try:
    bpy.ops.preferences.addon_enable(module="io_scene_valvesource")
except Exception as e:
    print("BST 启用失败: %s" % e)
    sys.exit(1)


def reset_scene():
    bpy.ops.wm.read_homefile(use_empty=True)


def clear_scene():
    for obj in list(bpy.data.objects):
        bpy.data.objects.remove(obj, do_unlink=True)
    for block in (bpy.data.meshes, bpy.data.materials, bpy.data.armatures, bpy.data.images):
        for x in list(block):
            if x.users == 0:
                block.remove(x)


def assign_materials(key):
    """为所有对象的材质槽绑定对应 PNG（按材质名查找 textures/<key>/<材质名>.png）"""
    tex_dir = os.path.join(WORK, "textures", key)
    assigned = 0
    for obj in bpy.data.objects:
        if obj.type != "MESH":
            continue
        for slot in obj.material_slots:
            mat = slot.material
            if not mat:
                continue
            png = os.path.join(tex_dir, mat.name + ".png")
            if not os.path.exists(png):
                continue
            mat.use_nodes = True
            nt = mat.node_tree
            bsdf = next((n for n in nt.nodes if n.type == "BSDF_PRINCIPLED"), None)
            if not bsdf:
                continue
            tex = nt.nodes.new("ShaderNodeTexImage")
            tex.image = bpy.data.images.load(png, check_existing=True)
            nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
            bsdf.inputs["Roughness"].default_value = 0.9
            bsdf.inputs["Metallic"].default_value = 0.0
            assigned += 1
    return assigned


def export_glb(key):
    """应用单位换算（英寸→米），去除骨骼，导出 GLB；返回统计"""
    # 1. 先拆骨架（SMD 顶点为绑定姿态绝对坐标，骨架在静止位；先拆避免父子缩放叠加）
    for obj in list(bpy.data.objects):
        if obj.type == "ARMATURE":
            bpy.data.objects.remove(obj, do_unlink=True)
        elif obj.type == "MESH":
            for mod in list(obj.modifiers):
                if mod.type == "ARMATURE":
                    obj.modifiers.remove(mod)
            if obj.parent and obj.parent.type == "ARMATURE":
                mw = obj.matrix_world.copy()
                obj.parent = None
                obj.matrix_world = mw
    # 2. 对网格应用旋转（BST 导入坐标系）并统一缩放（英寸→米）
    scale_all = 0.0254
    meshes = [o for o in bpy.data.objects if o.type == "MESH" and o.visible_get()]
    bpy.ops.object.select_all(action="DESELECT")
    for obj in meshes:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0] if meshes else None
    if meshes:
        bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
        for obj in meshes:
            obj.scale = (scale_all, scale_all, scale_all)
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    verts = sum(len(o.data.vertices) for o in bpy.data.objects if o.type == "MESH" and o.visible_get())
    tris = sum(len(o.data.polygons) for o in bpy.data.objects if o.type == "MESH" and o.visible_get())
    meshes = len([o for o in bpy.data.objects if o.type == "MESH" and o.visible_get()])
    glb_path = os.path.join(OUT, key + ".glb")
    bpy.ops.export_scene.gltf(
        filepath=glb_path,
        export_format="GLB",
        export_apply=False,
        export_animations=False,
        export_cameras=False,
        export_lights=False,
        export_skins=False,
        export_materials="EXPORT",
    )
    return {"verts": verts, "tris": tris, "meshes": meshes, "glb": glb_path, "size": os.path.getsize(glb_path)}


stats = {}
failures = []
for i, key in enumerate(keys):
    info = META[key]
    try:
        reset_scene()
        for smd in info["smds"]:
            bpy.ops.import_scene.smd(filepath=smd)
        n_mat = assign_materials(key)
        st = export_glb(key)
        st["materials_textured"] = n_mat
        st["materials_total"] = len(info["materials"])
        stats[key] = st
        if (i + 1) % 20 == 0 or i + 1 == len(keys):
            print("进度 %d/%d: %s (%d 顶点, %d 三角形, %d KB)" % (
                i + 1, len(keys), key, st["verts"], st["tris"], st["size"] // 1024))
    except Exception as e:
        failures.append({"key": key, "error": str(e)})
        print("失败 %s: %s" % (key, e))
    finally:
        clear_scene()

with open(os.path.join(WORK, "glb_stats.json"), "w", encoding="utf8") as f:
    json.dump({"stats": stats, "failures": failures}, f, ensure_ascii=False, indent=1)
print("GLB 导出完成：成功 %d，失败 %d" % (len(stats), len(failures)))
