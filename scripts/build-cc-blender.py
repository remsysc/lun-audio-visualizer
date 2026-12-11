#!/usr/bin/env python3
"""Build a 3D cel-shaded chibi C.C. in Blender, save assets/cc/cc-chibi.blend,
and render 360-degree 3D directional + expressive animation clips."""

import math
import shutil
from pathlib import Path

import bpy
import bmesh
from mathutils import Euler, Matrix, Vector

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "assets" / "cc"
TMP_DIR = Path("/tmp/cc-blender-frames")

RENDER_W = 400
RENDER_H = 580

YAW_ANGLES = [
    ("front", 0.0),
    ("front34", 45.0),
    ("side", 90.0),
    ("back34", 135.0),
    ("back", 180.0),
]


def srgb_to_linear(c: float) -> float:
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def hex_rgba(h: str, a: float = 1.0) -> tuple[float, float, float, float]:
    h = h.lstrip("#")
    r, g, b = (int(h[i : i + 2], 16) / 255.0 for i in (0, 2, 4))
    return (srgb_to_linear(r), srgb_to_linear(g), srgb_to_linear(b), a)


COL_INK = hex_rgba("#6E423F")
COL_HAIR = hex_rgba("#A3DF86")
COL_HAIR_SHADOW = hex_rgba("#7DC067")
COL_SKIN = hex_rgba("#FFF2E6")
COL_SKIN_SHADOW = hex_rgba("#F2D8C4")
COL_SHIRT = hex_rgba("#FFFFFF")
COL_SHIRT_SHADOW = hex_rgba("#E4E4EE")
COL_SHIRT_INNER = hex_rgba("#C2C2CE")
COL_EYE_GOLD = hex_rgba("#C78D26")
COL_EYE_LIGHT = hex_rgba("#E8B84B")
COL_BLUSH = hex_rgba("#F7B3B3")
COL_MOUTH_IN = hex_rgba("#E8868E")
COL_PLUSH = hex_rgba("#FCD378")
COL_PLUSH_SHADOW = hex_rgba("#E6B34C")
COL_PLUSH_NOSE = hex_rgba("#C9656E")
COL_WHITE = hex_rgba("#FFFFFF")
COL_SWEAT = hex_rgba("#78D2FF")
COL_SWEAT_OUT = hex_rgba("#285A8A")
COL_EXCLAIM = hex_rgba("#FF5A5F")
COL_SPARKLE = hex_rgba("#FFE266")
COL_SPARKLE_LIGHT = hex_rgba("#FFF4AA")
COL_GLOOM = hex_rgba("#73B8FA")
COL_TEAR = hex_rgba("#82D6FF", 0.85)


def clear_scene() -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_toon_mat(
    name: str,
    base_col: tuple[float, float, float, float],
    shadow_col: tuple[float, float, float, float] | None = None,
    cutoff: float = 0.28,
) -> bpy.types.Material:
    mat = bpy.data.materials.new(name)
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    if shadow_col is None:
        emit = nt.nodes.new("ShaderNodeEmission")
        emit.inputs["Color"].default_value = base_col
        emit.inputs["Strength"].default_value = 1.0
        nt.links.new(emit.outputs["Emission"], out.inputs["Surface"])
    else:
        diff = nt.nodes.new("ShaderNodeBsdfDiffuse")
        diff.inputs["Color"].default_value = (1.0, 1.0, 1.0, 1.0)
        s2rgb = nt.nodes.new("ShaderNodeShaderToRGB")
        ramp = nt.nodes.new("ShaderNodeValToRGB")
        ramp.color_ramp.interpolation = "CONSTANT"
        ramp.color_ramp.elements[0].position = 0.0
        ramp.color_ramp.elements[0].color = shadow_col
        ramp.color_ramp.elements[1].position = cutoff
        ramp.color_ramp.elements[1].color = base_col
        emit = nt.nodes.new("ShaderNodeEmission")
        emit.inputs["Strength"].default_value = 1.0
        nt.links.new(diff.outputs["BSDF"], s2rgb.inputs["Shader"])
        nt.links.new(s2rgb.outputs["Color"], ramp.inputs["Fac"])
        nt.links.new(ramp.outputs["Color"], emit.inputs["Color"])
        nt.links.new(emit.outputs["Emission"], out.inputs["Surface"])
    return mat


def make_outline_mat(name: str = "Mat_Outline", col: tuple = COL_INK) -> bpy.types.Material:
    mat = bpy.data.materials.new(name)
    mat.use_backface_culling = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    emit = nt.nodes.new("ShaderNodeEmission")
    emit.inputs["Color"].default_value = col
    emit.inputs["Strength"].default_value = 1.0
    nt.links.new(emit.outputs["Emission"], out.inputs["Surface"])
    return mat


def add_subsurf(obj: bpy.types.Object, levels: int = 1) -> None:
    sub = obj.modifiers.new("Subsurf", "SUBSURF")
    sub.levels = levels
    sub.render_levels = levels


def add_outline(
    obj: bpy.types.Object,
    outline_mat: bpy.types.Material,
    thickness: float = 0.017,
    smooth_levels: int = 1,
) -> None:
    if len(obj.data.materials) == 0:
        return
    if smooth_levels > 0:
        add_subsurf(obj, smooth_levels)
    obj.data.materials.append(outline_mat)
    mod = obj.modifiers.new("Outline", "SOLIDIFY")
    mod.thickness = thickness
    mod.offset = 1.0
    mod.use_flip_normals = True
    mod.material_offset = len(obj.data.materials) - 1
    mod.use_rim = False
    mod.use_quality_normals = True


def set_smooth(obj: bpy.types.Object) -> None:
    for poly in obj.data.polygons:
        poly.use_smooth = True


def new_mesh_obj(name: str, bm: bmesh.types.BMesh, mat: bpy.types.Material) -> bpy.types.Object:
    mesh = bpy.data.meshes.new(name)
    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(mat)
    set_smooth(obj)
    return obj


def bind_to_bone(obj: bpy.types.Object, arm_obj: bpy.types.Object, bone_name: str) -> None:
    obj.parent = arm_obj
    obj.parent_type = "BONE"
    obj.parent_bone = bone_name
    bone = arm_obj.data.bones[bone_name]
    parent_mat = arm_obj.matrix_world @ bone.matrix_local @ Matrix.Translation((0.0, bone.length, 0.0))
    obj.matrix_parent_inverse = parent_mat.inverted()


def set_bone_world_pose(
    arm_obj: bpy.types.Object,
    bone_name: str,
    rot_deg: tuple[float, float, float] = (0.0, 0.0, 0.0),
    loc: tuple[float, float, float] = (0.0, 0.0, 0.0),
    scale: tuple[float, float, float] = (1.0, 1.0, 1.0),
) -> None:
    pb = arm_obj.pose.bones[bone_name]
    bone = arm_obj.data.bones[bone_name]
    bmat = bone.matrix_local.to_3x3()
    bmat_inv = bmat.inverted()
    if rot_deg != (0.0, 0.0, 0.0):
        r_world = Euler(tuple(math.radians(a) for a in rot_deg), "XYZ").to_matrix()
        pb.rotation_euler = (bmat_inv @ r_world @ bmat).to_euler("XYZ")
    else:
        pb.rotation_euler = (0.0, 0.0, 0.0)
    if loc != (0.0, 0.0, 0.0):
        pb.location = bmat_inv @ Vector(loc)
    else:
        pb.location = (0.0, 0.0, 0.0)
    if scale != (1.0, 1.0, 1.0):
        sx, sy, sz = scale
        s_local = bmat_inv @ Matrix.Diagonal((sx, sy, sz)) @ bmat
        pb.scale = (
            max(0.1, abs(s_local[0][0])),
            max(0.1, abs(s_local[1][1])),
            max(0.1, abs(s_local[2][2])),
        )
    else:
        pb.scale = (1.0, 1.0, 1.0)


def make_uv_sphere_bm(
    radius: float = 1.0,
    u_segs: int = 28,
    v_segs: int = 20,
    scale: tuple[float, float, float] = (1.0, 1.0, 1.0),
    center: tuple[float, float, float] = (0.0, 0.0, 0.0),
) -> bmesh.types.BMesh:
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=u_segs, v_segments=v_segs, radius=radius)
    for v in bm.verts:
        v.co.x = v.co.x * scale[0] + center[0]
        v.co.y = v.co.y * scale[1] + center[1]
        v.co.z = v.co.z * scale[2] + center[2]
    return bm


def make_capsule_bm(
    p0: Vector,
    p1: Vector,
    r0: float,
    r1: float,
    segs: int = 16,
    rings: int = 8,
) -> bmesh.types.BMesh:
    bm = bmesh.new()
    axis = p1 - p0
    length = axis.length
    if length < 1e-6:
        axis = Vector((0, 0, 1))
        length = 0.01
    z_dir = axis.normalized()
    up = Vector((1, 0, 0)) if abs(z_dir.z) > 0.9 else Vector((0, 0, 1))
    x_dir = up.cross(z_dir).normalized()
    y_dir = z_dir.cross(x_dir).normalized()

    ring_verts = []
    total_steps = rings + 6
    for i in range(total_steps + 1):
        u = i / total_steps
        if u < 0.2:
            ang = (u / 0.2) * (math.pi * 0.5)
            z_off = -math.cos(ang) * r0
            rad = math.sin(ang) * r0
        elif u > 0.8:
            ang = ((u - 0.8) / 0.2) * (math.pi * 0.5)
            z_off = length + math.sin(ang) * r1
            rad = math.cos(ang) * r1
        else:
            t = (u - 0.2) / 0.6
            z_off = t * length
            rad = r0 * (1.0 - t) + r1 * t
        rad = max(rad, 1e-4)
        c = p0 + z_dir * z_off
        row = []
        for j in range(segs):
            th = (j / segs) * math.tau
            pt = c + (x_dir * math.cos(th) + y_dir * math.sin(th)) * rad
            row.append(bm.verts.new(pt))
        ring_verts.append(row)

    for i in range(len(ring_verts) - 1):
        r_a = ring_verts[i]
        r_b = ring_verts[i + 1]
        for j in range(segs):
            jn = (j + 1) % segs
            bm.faces.new((r_a[j], r_a[jn], r_b[jn], r_b[j]))

    bm.faces.new(list(reversed(ring_verts[0])))
    bm.faces.new(ring_verts[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm


def make_hair_strand_bm(
    points: list[tuple[float, float, float]],
    widths: list[float],
    thicknesses: list[float],
    segs: int = 10,
) -> bmesh.types.BMesh:
    bm = bmesh.new()
    n = len(points)
    pts = [Vector(p) for p in points]
    rings = []
    for i in range(n):
        if i == 0:
            tang = (pts[1] - pts[0]).normalized()
        elif i == n - 1:
            tang = (pts[-1] - pts[-2]).normalized()
        else:
            tang = (pts[i + 1] - pts[i - 1]).normalized()
        ref = Vector((0, -1, 0)) if abs(tang.y) < 0.85 else Vector((1, 0, 0))
        side = tang.cross(ref).normalized()
        front = side.cross(tang).normalized()
        w = max(widths[i], 0.002)
        th = max(thicknesses[i], 0.002)
        row = []
        for j in range(segs):
            a = (j / segs) * math.tau
            pt = pts[i] + side * (math.cos(a) * w) + front * (math.sin(a) * th)
            row.append(bm.verts.new(pt))
        rings.append(row)

    for i in range(n - 1):
        for j in range(segs):
            jn = (j + 1) % segs
            bm.faces.new((rings[i][j], rings[i][jn], rings[i + 1][jn], rings[i + 1][j]))
    bm.faces.new(list(reversed(rings[0])))
    bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm


def make_curved_disc_bm(rx: float, rz: float, depth: float = 0.012, segs: int = 20) -> bmesh.types.BMesh:
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=segs, v_segments=12, radius=1.0)
    for v in bm.verts:
        v.co.x *= rx
        v.co.y *= depth
        v.co.z *= rz
    return bm


def make_arc_bm(
    cx: float,
    cy: float,
    cz: float,
    rx: float,
    rz: float,
    ang0: float,
    ang1: float,
    tube_r: float = 0.012,
    steps: int = 12,
    segs: int = 8,
) -> bmesh.types.BMesh:
    pts = []
    for i in range(steps + 1):
        u = i / steps
        ang = ang0 + (ang1 - ang0) * u
        x = cx + math.cos(ang) * rx
        z = cz + math.sin(ang) * rz
        y = cy + (x * x) * 0.35
        pts.append((x, y, z))
    return make_hair_strand_bm(pts, [tube_r] * len(pts), [tube_r * 0.8] * len(pts), segs=segs)


def build_armature() -> bpy.types.Object:
    arm_data = bpy.data.armatures.new("CC_Armature")
    arm_obj = bpy.data.objects.new("CC_Armature", arm_data)
    bpy.context.collection.objects.link(arm_obj)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode="EDIT")
    eb = arm_data.edit_bones

    def add_bone(name: str, head: tuple, tail: tuple, parent: str | None = None):
        b = eb.new(name)
        b.head = Vector(head)
        b.tail = Vector(tail)
        if parent:
            b.parent = eb[parent]
        return b

    add_bone("root", (0.0, 0.0, 0.0), (0.0, 0.0, 0.25))
    add_bone("hip", (0.0, 0.0, 0.34), (0.0, 0.0, 0.56), "root")
    add_bone("spine", (0.0, 0.0, 0.56), (0.0, 0.0, 0.80), "hip")
    add_bone("head", (0.0, 0.0, 0.80), (0.0, 0.0, 1.48), "spine")

    add_bone("hair_back_1", (0.0, 0.24, 1.15), (0.0, 0.28, 0.72), "head")
    add_bone("hair_back_2", (0.0, 0.28, 0.72), (0.0, 0.30, 0.32), "hair_back_1")
    add_bone("hair_side_L", (0.34, -0.08, 1.05), (0.36, -0.10, 0.44), "head")
    add_bone("hair_side_R", (-0.34, -0.08, 1.05), (-0.36, -0.10, 0.44), "head")

    # 2-bone articulated arms (upper arm + forearm)
    add_bone("arm_L", (0.20, 0.0, 0.74), (0.27, -0.02, 0.56), "spine")
    add_bone("forearm_L", (0.27, -0.02, 0.56), (0.33, -0.05, 0.38), "arm_L")
    add_bone("arm_R", (-0.20, 0.0, 0.74), (-0.27, -0.02, 0.56), "spine")
    add_bone("forearm_R", (-0.27, -0.02, 0.56), (-0.33, -0.05, 0.38), "arm_R")

    # 2-bone articulated legs (thigh + shin/foot) for crisp knee bend!
    add_bone("leg_L", (0.11, 0.0, 0.34), (0.11, -0.01, 0.18), "hip")
    add_bone("shin_L", (0.11, -0.01, 0.18), (0.11, -0.02, 0.03), "leg_L")
    add_bone("leg_R", (-0.11, 0.0, 0.34), (-0.11, -0.01, 0.18), "hip")
    add_bone("shin_R", (-0.11, -0.01, 0.18), (-0.11, -0.02, 0.03), "leg_R")

    add_bone("plushie", (0.36, -0.05, 0.34), (0.62, -0.04, 0.14), "forearm_L")

    bpy.ops.object.mode_set(mode="OBJECT")
    for pb in arm_obj.pose.bones:
        pb.rotation_mode = "XYZ"
    return arm_obj


def build_cc_model(arm_obj: bpy.types.Object) -> dict[str, list[bpy.types.Object]]:
    mat_outline = make_outline_mat("Mat_Outline", COL_INK)
    mat_hair = make_toon_mat("Mat_Hair", COL_HAIR)
    mat_skin = make_toon_mat("Mat_Skin", COL_SKIN)
    mat_shirt = make_toon_mat("Mat_Shirt", COL_SHIRT, COL_SHIRT_SHADOW, cutoff=0.24)
    mat_shirt_inner = make_toon_mat("Mat_ShirtInner", COL_SHIRT_INNER)
    mat_eye_gold = make_toon_mat("Mat_EyeGold", COL_EYE_GOLD)
    mat_eye_light = make_toon_mat("Mat_EyeLight", COL_EYE_LIGHT)
    mat_ink = make_toon_mat("Mat_InkFlat", COL_INK)
    mat_white = make_toon_mat("Mat_White", COL_WHITE)
    mat_blush = make_toon_mat("Mat_Blush", COL_BLUSH)
    mat_mouth = make_toon_mat("Mat_Mouth", COL_MOUTH_IN)
    mat_plush = make_toon_mat("Mat_Plush", COL_PLUSH, COL_PLUSH_SHADOW, cutoff=0.24)
    mat_plush_nose = make_toon_mat("Mat_PlushNose", COL_PLUSH_NOSE)
    mat_sweat = make_toon_mat("Mat_Sweat", COL_SWEAT)
    mat_sweat_out = make_outline_mat("Mat_SweatOut", COL_SWEAT_OUT)
    mat_exclaim = make_toon_mat("Mat_Exclaim", COL_EXCLAIM)
    mat_sparkle = make_toon_mat("Mat_Sparkle", COL_SPARKLE)
    mat_sparkle_light = make_toon_mat("Mat_SparkleLight", COL_SPARKLE_LIGHT)
    mat_gloom = make_toon_mat("Mat_Gloom", COL_GLOOM)
    mat_tear = make_toon_mat("Mat_Tear", COL_TEAR)

    # ---- HEAD (wide, squishy flat-jawed mochi chibi face matching reference!) ----
    bm_head = make_uv_sphere_bm(1.0, u_segs=36, v_segs=26)
    for v in bm_head.verts:
        x, y, z = v.co.x, v.co.y, v.co.z
        # Softly squared wide cheeks near bottom, gently flattened cute horizontal chin
        cheek = 1.0 + 0.19 * math.exp(-((z + 0.38) / 0.36) ** 2)
        z_shaped = z
        if z < -0.58:
            z_shaped = -0.58 + (z + 0.58) * 0.42
        v.co.x = x * 0.39 * cheek
        v.co.y = y * 0.29 * (1.0 - 0.14 * max(0.0, -y))
        v.co.z = z_shaped * 0.33 + 1.08
    head_obj = new_mesh_obj("CC_Head", bm_head, mat_skin)
    add_outline(head_obj, mat_outline, 0.017, smooth_levels=1)
    bind_to_bone(head_obj, arm_obj, "head")

    # ---- HAIR DOME ----
    bm_dome = make_uv_sphere_bm(1.0, u_segs=36, v_segs=26)
    for v in bm_dome.verts:
        x, y, z = v.co.x, v.co.y, v.co.z
        top_puff = 1.0 + 0.09 * max(0.0, z)
        if y < -0.06 and z < 0.22:
            push = (-y - 0.06) * (0.22 - z)
            y += push * 0.90
        # Keep lower dome tucked above chin so no green rim peeks under the jaw
        z_clamp = max(z, -0.54) if y < 0.15 else z
        v.co.x = x * 0.48 * top_puff
        v.co.y = y * 0.39 + 0.03
        v.co.z = z_clamp * 0.38 + 1.18
    dome_obj = new_mesh_obj("CC_HairDome", bm_dome, mat_hair)
    add_outline(dome_obj, mat_outline, 0.018, smooth_levels=1)
    bind_to_bone(dome_obj, arm_obj, "head")

    # ---- FRONT BANGS (airy sweeping center-parted bangs sitting above the eyes like reference!) ----
    bang_specs = [
        # Delicate center lock dipping cleanly between wide-set eyes
        ([(0.00, -0.10, 1.46), (-0.01, -0.27, 1.30), (-0.02, -0.320, 1.17), (-0.03, -0.312, 1.05)],
         [0.052, 0.068, 0.044, 0.007], [0.022, 0.028, 0.018, 0.006]),
        # Soft mid-left bang curving just above brow
        ([(0.09, -0.10, 1.46), (0.11, -0.27, 1.30), (0.11, -0.315, 1.18), (0.08, -0.308, 1.08)],
         [0.058, 0.078, 0.048, 0.008], [0.024, 0.030, 0.020, 0.006]),
        # Soft mid-right bang curving just above brow
        ([(-0.09, -0.10, 1.46), (-0.11, -0.27, 1.30), (-0.11, -0.315, 1.18), (-0.08, -0.308, 1.08)],
         [0.058, 0.078, 0.048, 0.008], [0.024, 0.030, 0.020, 0.006]),
        # Outer-left bang sweeping smoothly outside left eye
        ([(0.20, -0.08, 1.43), (0.26, -0.23, 1.27), (0.28, -0.275, 1.15), (0.25, -0.275, 1.07)],
         [0.064, 0.086, 0.054, 0.010], [0.026, 0.034, 0.022, 0.007]),
        # Outer-right bang sweeping smoothly outside right eye
        ([(-0.20, -0.08, 1.43), (-0.26, -0.23, 1.27), (-0.28, -0.275, 1.15), (-0.25, -0.275, 1.07)],
         [0.064, 0.086, 0.054, 0.010], [0.026, 0.034, 0.022, 0.007]),
        # Fluffy temple sweep left
        ([(0.31, -0.04, 1.38), (0.40, -0.14, 1.22), (0.42, -0.175, 1.08), (0.38, -0.185, 0.99)],
         [0.066, 0.094, 0.066, 0.016], [0.030, 0.044, 0.030, 0.010]),
        # Fluffy temple sweep right
        ([(-0.31, -0.04, 1.38), (-0.40, -0.14, 1.22), (-0.42, -0.175, 1.08), (-0.38, -0.185, 0.99)],
         [0.066, 0.094, 0.066, 0.016], [0.030, 0.044, 0.030, 0.010]),
    ]
    for idx, (pts, ws, ts) in enumerate(bang_specs):
        bm = make_hair_strand_bm(pts, ws, ts, segs=12)
        obj = new_mesh_obj(f"CC_Bang_{idx}", bm, mat_hair)
        add_outline(obj, mat_outline, 0.012, smooth_levels=2)
        bind_to_bone(obj, arm_obj, "head")

    # ---- WHITE HAIR SHINE BLOBS (front + back crown so 360 views shine!) ----
    shine_specs = [
        # Front crown shines
        (-0.26, -0.25, 1.36, 0.040, 0.022, 0.012, 0.45, 0.42),
        (-0.12, -0.31, 1.36, 0.046, 0.028, 0.012, 0.45, 0.16),
        (0.03, -0.33, 1.35, 0.030, 0.018, 0.012, 0.45, -0.05),
        (0.17, -0.30, 1.36, 0.042, 0.025, 0.012, 0.45, -0.22),
        (0.28, -0.23, 1.36, 0.026, 0.016, 0.012, 0.45, -0.42),
        # Side & back crown halo shines (visible in side/back34/back 3D views!)
        (-0.24, 0.28, 1.35, 0.042, 0.024, 0.012, -0.45, -0.38),
        (0.00, 0.34, 1.34, 0.050, 0.026, 0.012, -0.45, 0.0),
        (0.24, 0.28, 1.35, 0.042, 0.024, 0.012, -0.45, 0.38),
    ]
    for idx, (sx, sy, sz, rx, rz, ry, rot_x, rot_y) in enumerate(shine_specs):
        bm = make_curved_disc_bm(rx, rz, ry, segs=16)
        obj = new_mesh_obj(f"CC_HairShine_{idx}", bm, mat_white)
        obj.location = (sx, sy, sz)
        obj.rotation_euler = (rot_x, rot_y, 0.0)
        bind_to_bone(obj, arm_obj, "head")

    # ---- TWIN FRONT SIDE-LOCKS ----
    for side_sign, bone_name in [(1.0, "hair_side_L"), (-1.0, "hair_side_R")]:
        pts = [
            (side_sign * 0.36, -0.06, 1.12),
            (side_sign * 0.39, -0.10, 0.90),
            (side_sign * 0.38, -0.12, 0.66),
            (side_sign * 0.33, -0.11, 0.44),
            (side_sign * 0.28, -0.09, 0.30),
        ]
        ws = [0.095, 0.092, 0.082, 0.056, 0.010]
        ts = [0.060, 0.055, 0.046, 0.030, 0.008]
        bm = make_hair_strand_bm(pts, ws, ts, segs=12)
        obj = new_mesh_obj(f"CC_{bone_name}", bm, mat_hair)
        add_outline(obj, mat_outline, 0.016, smooth_levels=1)
        bind_to_bone(obj, arm_obj, bone_name)

    # ---- LONG FLOWING BACK HAIR (2-bone articulated curtain with 3 layered tips) ----
    bm_hb1 = make_hair_strand_bm(
        [(0.0, 0.16, 1.24), (0.0, 0.24, 1.02), (0.0, 0.26, 0.74)],
        [0.41, 0.43, 0.42],
        [0.14, 0.12, 0.10],
        segs=16,
    )
    hb1_obj = new_mesh_obj("CC_HairBackUpper", bm_hb1, mat_hair)
    add_outline(hb1_obj, mat_outline, 0.017, smooth_levels=1)
    bind_to_bone(hb1_obj, arm_obj, "hair_back_1")

    bm_hb2 = make_hair_strand_bm(
        [(0.0, 0.26, 0.78), (0.0, 0.27, 0.56), (0.0, 0.26, 0.36), (0.0, 0.24, 0.24)],
        [0.42, 0.43, 0.36, 0.16],
        [0.10, 0.085, 0.065, 0.022],
        segs=16,
    )
    hb2_obj = new_mesh_obj("CC_HairBackLower", bm_hb2, mat_hair)
    add_outline(hb2_obj, mat_outline, 0.017, smooth_levels=1)
    bind_to_bone(hb2_obj, arm_obj, "hair_back_2")

    for side_sign, tag in [(1.0, "L"), (-1.0, "R")]:
        bm_tip = make_hair_strand_bm(
            [
                (side_sign * 0.34, 0.18, 0.78),
                (side_sign * 0.38, 0.18, 0.54),
                (side_sign * 0.37, 0.16, 0.34),
                (side_sign * 0.33, 0.14, 0.22),
            ],
            [0.095, 0.090, 0.062, 0.010],
            [0.055, 0.048, 0.032, 0.008],
            segs=10,
        )
        tip_obj = new_mesh_obj(f"CC_HairBackTip_{tag}", bm_tip, mat_hair)
        add_outline(tip_obj, mat_outline, 0.015, smooth_levels=1)
        bind_to_bone(tip_obj, arm_obj, "hair_back_2")

    # ---- OVERSIZED WHITE BUTTON-UP SHIRT (curved shirt-tail hem + crisp V-collar matching reference!) ----
    bm_shirt = bmesh.new()
    shirt_rings = []
    ring_specs = [
        (0.79, 0.12, 0.11),
        (0.71, 0.185, 0.155),
        (0.58, 0.225, 0.180),
        (0.44, 0.255, 0.200),
        (0.31, 0.265, 0.205),
        (0.21, 0.235, 0.185),
    ]
    segs = 28
    for z_val, rx, ry in ring_specs:
        row = []
        for j in range(segs):
            th = (j / segs) * math.tau
            cx = math.cos(th) * rx
            cy = math.sin(th) * ry
            z_mod = z_val
            # Deep curved shirt-tail slits on left/right sides, long rounded white front & back tails
            if z_val <= 0.33:
                side_arch = (math.cos(th) ** 2) * (0.145 if z_val < 0.25 else 0.065)
                z_mod += side_arch
            row.append(bm_shirt.verts.new((cx, cy, z_mod)))
        shirt_rings.append(row)
    for i in range(len(shirt_rings) - 1):
        for j in range(segs):
            jn = (j + 1) % segs
            bm_shirt.faces.new((shirt_rings[i][j], shirt_rings[i][jn], shirt_rings[i + 1][jn], shirt_rings[i + 1][j]))
    bm_shirt.faces.new(shirt_rings[0])
    bm_shirt.faces.new(list(reversed(shirt_rings[-1])))
    bmesh.ops.recalc_face_normals(bm_shirt, faces=bm_shirt.faces)
    shirt_obj = new_mesh_obj("CC_Shirt", bm_shirt, mat_shirt)
    add_outline(shirt_obj, mat_outline, 0.016, smooth_levels=1)
    bind_to_bone(shirt_obj, arm_obj, "spine")

    # Subtle cool-gray inner-hem shadow tucked strictly inside the curved side slits (never protruding in front!)
    for side_sign, tag in [(1.0, "L"), (-1.0, "R")]:
        bm_slit = make_uv_sphere_bm(
            1.0,
            u_segs=14,
            v_segs=10,
            scale=(0.045, 0.095, 0.065),
            center=(side_sign * 0.215, 0.01, 0.30),
        )
        slit_obj = new_mesh_obj(f"CC_ShirtSideShadow_{tag}", bm_slit, mat_shirt_inner)
        add_outline(slit_obj, mat_outline, 0.010, smooth_levels=0)
        bind_to_bone(slit_obj, arm_obj, "spine")

    # Crisp small V-pointed shirt collar flaps
    for side_sign, tag in [(1.0, "L"), (-1.0, "R")]:
        bm_col = make_hair_strand_bm(
            [
                (side_sign * 0.012, -0.140, 0.785),
                (side_sign * 0.055, -0.155, 0.745),
                (side_sign * 0.088, -0.148, 0.705),
            ],
            [0.026, 0.032, 0.008],
            [0.012, 0.010, 0.006],
            segs=8,
        )
        col_obj = new_mesh_obj(f"CC_Collar_{tag}", bm_col, mat_shirt)
        add_outline(col_obj, mat_outline, 0.009, smooth_levels=1)
        bind_to_bone(col_obj, arm_obj, "spine")

    # Subtle thin front button placket seam
    bm_placket = make_hair_strand_bm(
        [(0.0, -0.152, 0.75), (0.0, -0.188, 0.56), (0.0, -0.208, 0.36), (0.0, -0.194, 0.24)],
        [0.005, 0.005, 0.005, 0.005],
        [0.005, 0.005, 0.005, 0.005],
        segs=6,
    )
    placket_obj = new_mesh_obj("CC_Placket", bm_placket, mat_ink)
    bind_to_bone(placket_obj, arm_obj, "spine")

    # ---- 2-BONE BAGGY SLEEVES & HANDS ----
    for side_sign, tag in [(1.0, "L"), (-1.0, "R")]:
        p0 = Vector((side_sign * 0.20, 0.0, 0.73))
        p1 = Vector((side_sign * 0.27, -0.02, 0.56))
        p2 = Vector((side_sign * 0.32, -0.05, 0.44))

        bm_ua = make_capsule_bm(p0, p1, 0.072, 0.076, segs=16, rings=6)
        ua_obj = new_mesh_obj(f"CC_UpperSleeve_{tag}", bm_ua, mat_shirt)
        add_outline(ua_obj, mat_outline, 0.015, smooth_levels=1)
        bind_to_bone(ua_obj, arm_obj, f"arm_{tag}")

        bm_fa = make_capsule_bm(p1, p2, 0.076, 0.082, segs=16, rings=6)
        fa_obj = new_mesh_obj(f"CC_ForearmSleeve_{tag}", bm_fa, mat_shirt)
        add_outline(fa_obj, mat_outline, 0.015, smooth_levels=1)
        bind_to_bone(fa_obj, arm_obj, f"forearm_{tag}")

        bm_hand = make_uv_sphere_bm(
            1.0,
            u_segs=16,
            v_segs=12,
            scale=(0.056, 0.048, 0.060),
            center=(side_sign * 0.33, -0.05, 0.38),
        )
        hand_obj = new_mesh_obj(f"CC_Hand_{tag}", bm_hand, mat_skin)
        add_outline(hand_obj, mat_outline, 0.013, smooth_levels=1)
        bind_to_bone(hand_obj, arm_obj, f"forearm_{tag}")

    # ---- 2-BONE CHIBI LEGS (THIGH + SHIN/FOOT) ----
    for side_sign, tag in [(1.0, "L"), (-1.0, "R")]:
        p0 = Vector((side_sign * 0.11, 0.0, 0.33))
        p1 = Vector((side_sign * 0.11, -0.01, 0.18))
        p2 = Vector((side_sign * 0.11, -0.015, 0.065))

        bm_th = make_capsule_bm(p0, p1, 0.068, 0.058, segs=16, rings=6)
        th_obj = new_mesh_obj(f"CC_Thigh_{tag}", bm_th, mat_skin)
        add_outline(th_obj, mat_outline, 0.015, smooth_levels=1)
        bind_to_bone(th_obj, arm_obj, f"leg_{tag}")

        bm_sh = make_capsule_bm(p1, p2, 0.056, 0.048, segs=16, rings=6)
        sh_obj = new_mesh_obj(f"CC_Shin_{tag}", bm_sh, mat_skin)
        add_outline(sh_obj, mat_outline, 0.015, smooth_levels=1)
        bind_to_bone(sh_obj, arm_obj, f"shin_{tag}")

        bm_foot = make_uv_sphere_bm(
            1.0,
            u_segs=14,
            v_segs=10,
            scale=(0.052, 0.068, 0.036),
            center=(side_sign * 0.11, -0.030, 0.038),
        )
        foot_obj = new_mesh_obj(f"CC_Foot_{tag}", bm_foot, mat_skin)
        add_outline(foot_obj, mat_outline, 0.014, smooth_levels=1)
        bind_to_bone(foot_obj, arm_obj, f"shin_{tag}")

    # ---- YELLOW PLUSHIE (plump horizontal floppy plushie resting flat beside her foot like reference!) ----
    # Rounded plush head (left side, held near her left hand)
    bm_phead = make_uv_sphere_bm(1.0, u_segs=20, v_segs=16, scale=(0.145, 0.125, 0.130), center=(0.40, -0.02, 0.155))
    phead_obj = new_mesh_obj("CC_PlushHead", bm_phead, mat_plush)
    add_outline(phead_obj, mat_outline, 0.016, smooth_levels=1)
    bind_to_bone(phead_obj, arm_obj, "plushie")

    # Plump rounded plush body/rump (right side, horizontal on floor)
    bm_pb = make_uv_sphere_bm(1.0, u_segs=22, v_segs=16, scale=(0.165, 0.135, 0.125), center=(0.56, -0.01, 0.145))
    pb_obj = new_mesh_obj("CC_PlushBody", bm_pb, mat_plush)
    add_outline(pb_obj, mat_outline, 0.016, smooth_levels=1)
    bind_to_bone(pb_obj, arm_obj, "plushie")

    # Long floppy ear/arm draped horizontally along bottom front
    bm_pe1 = make_capsule_bm(Vector((0.39, -0.105, 0.095)), Vector((0.60, -0.110, 0.072)), 0.044, 0.050, segs=14, rings=6)
    pe1_obj = new_mesh_obj("CC_PlushArmFront", bm_pe1, mat_plush)
    add_outline(pe1_obj, mat_outline, 0.014, smooth_levels=1)
    bind_to_bone(pe1_obj, arm_obj, "plushie")

    # Held ear connecting straight up to C.C.'s left hand
    bm_pe2 = make_capsule_bm(Vector((0.33, -0.04, 0.35)), Vector((0.38, -0.03, 0.23)), 0.034, 0.044, segs=12, rings=6)
    pe2_obj = new_mesh_obj("CC_PlushEarHeld", bm_pe2, mat_plush)
    add_outline(pe2_obj, mat_outline, 0.013, smooth_levels=1)
    bind_to_bone(pe2_obj, arm_obj, "plushie")

    # Cute rounded top hind leg bump
    bm_pe3 = make_capsule_bm(Vector((0.54, -0.03, 0.245)), Vector((0.66, -0.03, 0.225)), 0.044, 0.046, segs=12, rings=6)
    pe3_obj = new_mesh_obj("CC_PlushLegTop", bm_pe3, mat_plush)
    add_outline(pe3_obj, mat_outline, 0.014, smooth_levels=1)
    bind_to_bone(pe3_obj, arm_obj, "plushie")

    # Tiny pink-red nose/tail nub on far right
    bm_pnose = make_uv_sphere_bm(1.0, u_segs=12, v_segs=10, scale=(0.022, 0.022, 0.030), center=(0.72, -0.02, 0.165))
    pnose_obj = new_mesh_obj("CC_PlushNose", bm_pnose, mat_plush_nose)
    bind_to_bone(pnose_obj, arm_obj, "plushie")

    # Delicate vertical closed-eye stitch on plush head
    bm_pstitch = make_hair_strand_bm([(0.42, -0.145, 0.205), (0.42, -0.148, 0.145)], [0.007, 0.007], [0.006, 0.006], segs=6)
    pstitch_obj = new_mesh_obj("CC_PlushStitch", bm_pstitch, mat_ink)
    bind_to_bone(pstitch_obj, arm_obj, "plushie")

    # ---- PERMANENT FACE BLUSH (soft wide horizontal pink bars under outer eyes) ----
    for side_sign, tag in [(1.0, "L"), (-1.0, "R")]:
        bm_bl = make_curved_disc_bm(0.056, 0.018, 0.008, segs=16)
        bl_obj = new_mesh_obj(f"CC_Blush_{tag}", bm_bl, mat_blush)
        bl_obj.location = (side_sign * 0.215, -0.258, 0.942)
        bl_obj.rotation_euler = (0.0, 0.0, -side_sign * 0.28)
        bind_to_bone(bl_obj, arm_obj, "head")

    # ---- EXPRESSION GROUPS ----
    expr_groups: dict[str, list[bpy.types.Object]] = {
        "default": [],
        "blink": [],
        "happy": [],
        "panicked": [],
        "sad": [],
        "vfx_sprint": [],
        "vfx_arrived": [],
        "vfx_blocked": [],
        "vfx_napping": [],
    }

    def add_expr(group: str, obj: bpy.types.Object, bone: str | None = "head") -> None:
        if bone is not None:
            bind_to_bone(obj, arm_obj, bone)
        expr_groups[group].append(obj)

    # Wide-set half-lidded C.C. eyes (flat upper lid, flat amber iris + lighter bottom crescent, NO white dot!)
    def build_open_eyes(group: str, brow_tilt: float = 0.32) -> None:
        for side_sign, tag in [(1.0, "L"), (-1.0, "R")]:
            ex = side_sign * 0.175
            ey = -0.262
            ez = 1.005
            # Dark reddish-brown iris rim
            bm_rim = make_curved_disc_bm(0.056, 0.048, 0.010, segs=20)
            rim = new_mesh_obj(f"CC_{group}_EyeRim_{tag}", bm_rim, mat_ink)
            rim.location = (ex, ey + 0.004, ez)
            rim.rotation_euler = (0.0, 0.0, -side_sign * 0.24)
            add_expr(group, rim)

            # Warm amber-gold iris
            bm_ir = make_curved_disc_bm(0.044, 0.036, 0.010, segs=20)
            ir = new_mesh_obj(f"CC_{group}_EyeIris_{tag}", bm_ir, mat_eye_gold)
            ir.location = (ex, ey - 0.002, ez - 0.002)
            ir.rotation_euler = (0.0, 0.0, -side_sign * 0.24)
            add_expr(group, ir)

            # Lighter warm golden lower crescent
            bm_lo = make_curved_disc_bm(0.028, 0.018, 0.008, segs=16)
            lo = new_mesh_obj(f"CC_{group}_EyeLow_{tag}", bm_lo, mat_eye_light)
            lo.location = (ex, ey - 0.007, ez - 0.014)
            lo.rotation_euler = (0.0, 0.0, -side_sign * 0.24)
            add_expr(group, lo)

            # Signature flat/straight half-lidded upper lash bar (jidome C.C. gaze!)
            lid_pts = [
                (ex - side_sign * 0.068, ey - 0.012, ez + 0.026),
                (ex, ey - 0.016, ez + 0.031),
                (ex + side_sign * 0.074, ey - 0.004, ez + 0.036),
            ]
            bm_lash = make_hair_strand_bm(lid_pts, [0.013, 0.014, 0.012], [0.010, 0.010, 0.010], segs=8)
            lash = new_mesh_obj(f"CC_{group}_Lash_{tag}", bm_lash, mat_ink)
            add_expr(group, lash)

            # Crisp angled eyebrows sitting clearly visible in front of the bangs!
            bm_br = make_hair_strand_bm(
                [
                    (ex - side_sign * 0.064, ey - 0.058, ez + 0.088 - brow_tilt * 0.035),
                    (ex + side_sign * 0.062, ey - 0.044, ez + 0.088 + brow_tilt * 0.035),
                ],
                [0.011, 0.011],
                [0.009, 0.009],
                segs=6,
            )
            br = new_mesh_obj(f"CC_{group}_Brow_{tag}", bm_br, mat_ink)
            add_expr(group, br)

    # 1. DEFAULT (stoic/curious "なるほど" face + tiny oval mouth low near chin)
    build_open_eyes("default", brow_tilt=0.38)
    m0_out = new_mesh_obj("CC_DefaultMouthOut", make_curved_disc_bm(0.024, 0.016, 0.008, segs=16), mat_ink)
    m0_out.location = (0.010, -0.276, 0.878)
    add_expr("default", m0_out)
    m0_in = new_mesh_obj("CC_DefaultMouthIn", make_curved_disc_bm(0.014, 0.008, 0.007, segs=14), mat_white)
    m0_in.location = (0.010, -0.282, 0.878)
    add_expr("default", m0_in)

    # 2. BLINK
    for side_sign, tag in [(1.0, "L"), (-1.0, "R")]:
        cl = new_mesh_obj(
            f"CC_BlinkEye_{tag}",
            make_arc_bm(side_sign * 0.175, -0.278, 1.005, 0.064, 0.020, math.pi + 0.2, math.tau - 0.2, tube_r=0.013, steps=10),
            mat_ink,
        )
        add_expr("blink", cl)
    mb = new_mesh_obj("CC_BlinkMouth", make_curved_disc_bm(0.020, 0.012, 0.008, segs=14), mat_ink)
    mb.location = (0.010, -0.278, 0.878)
    add_expr("blink", mb)

    # 3. HAPPY
    for side_sign, tag in [(1.0, "L"), (-1.0, "R")]:
        hp = new_mesh_obj(
            f"CC_HappyEye_{tag}",
            make_arc_bm(side_sign * 0.175, -0.278, 0.992, 0.064, 0.040, 0.25, math.pi - 0.25, tube_r=0.014, steps=10),
            mat_ink,
        )
        add_expr("happy", hp)
    hm_out = new_mesh_obj("CC_HappyMouthOut", make_curved_disc_bm(0.044, 0.032, 0.010, segs=18), mat_ink)
    hm_out.location = (0.0, -0.276, 0.882)
    add_expr("happy", hm_out)
    hm_in = new_mesh_obj("CC_HappyMouthIn", make_curved_disc_bm(0.033, 0.021, 0.009, segs=16), mat_mouth)
    hm_in.location = (0.0, -0.282, 0.879)
    add_expr("happy", hm_in)

    # 4. PANICKED
    for side_sign, tag in [(1.0, "L"), (-1.0, "R")]:
        ex, ey, ez = side_sign * 0.175, -0.274, 1.008
        pts_c = [
            (ex + side_sign * 0.048, ey + 0.010, ez + 0.036),
            (ex - side_sign * 0.036, ey - 0.005, ez),
            (ex + side_sign * 0.048, ey + 0.010, ez - 0.036),
        ]
        ch = new_mesh_obj(f"CC_PanicEye_{tag}", make_hair_strand_bm(pts_c, [0.014] * 3, [0.010] * 3, segs=8), mat_ink)
        add_expr("panicked", ch)
    pm_out = new_mesh_obj("CC_PanicMouthOut", make_curved_disc_bm(0.034, 0.030, 0.010, segs=16), mat_ink)
    pm_out.location = (0.0, -0.276, 0.880)
    add_expr("panicked", pm_out)
    pm_in = new_mesh_obj("CC_PanicMouthIn", make_curved_disc_bm(0.023, 0.020, 0.009, segs=14), mat_mouth)
    pm_in.location = (0.0, -0.282, 0.880)
    add_expr("panicked", pm_in)

    # 5. SAD
    build_open_eyes("sad", brow_tilt=-0.42)
    for side_sign, tag in [(1.0, "L"), (-1.0, "R")]:
        tr = new_mesh_obj(f"CC_SadTear_{tag}", make_curved_disc_bm(0.044, 0.020, 0.008, segs=14), mat_tear)
        tr.location = (side_sign * 0.175, -0.278, 0.978)
        add_expr("sad", tr)
    sm = new_mesh_obj("CC_SadMouth", make_arc_bm(0.0, -0.278, 0.868, 0.040, 0.022, 0.35, math.pi - 0.35, tube_r=0.011, steps=10), mat_ink)
    add_expr("sad", sm)

    # ---- ANIME 3D VFX (world-space, always facing camera cleanly!) ----
    bm_sw = make_hair_strand_bm(
        [(0.46, -0.20, 1.54), (0.46, -0.20, 1.46), (0.46, -0.20, 1.39)],
        [0.008, 0.042, 0.030],
        [0.008, 0.034, 0.026],
        segs=12,
    )
    sw_obj = new_mesh_obj("CC_VFX_Sweat", bm_sw, mat_sweat)
    add_outline(sw_obj, mat_sweat_out, 0.012, smooth_levels=0)
    add_expr("vfx_sprint", sw_obj, None)

    ex_bar = new_mesh_obj(
        "CC_VFX_ExclaimBar",
        make_capsule_bm(Vector((0.58, -0.20, 1.44)), Vector((0.58, -0.20, 1.56)), 0.018, 0.026, segs=10, rings=4),
        mat_exclaim,
    )
    add_outline(ex_bar, mat_outline, 0.010, smooth_levels=0)
    add_expr("vfx_sprint", ex_bar, None)

    ex_dot = new_mesh_obj("CC_VFX_ExclaimDot", make_uv_sphere_bm(0.024, u_segs=10, v_segs=8, center=(0.58, -0.20, 1.38)), mat_exclaim)
    add_outline(ex_dot, mat_outline, 0.010, smooth_levels=0)
    add_expr("vfx_sprint", ex_dot, None)

    spark_coords = [(-0.48, -0.20, 1.46, 0.075), (0.50, -0.20, 1.54, 0.092), (0.04, -0.20, 1.72, 0.080)]
    for idx, (sx, sy, sz, sr) in enumerate(spark_coords):
        bm_sp = bmesh.new()
        r_in = sr * 0.28
        pts2d = [
            (0, sr), (r_in, r_in), (sr, 0), (r_in, -r_in),
            (0, -sr), (-r_in, -r_in), (-sr, 0), (-r_in, r_in),
        ]
        f_verts = [bm_sp.verts.new((sx + px, sy - 0.012, sz + pz)) for px, pz in pts2d]
        b_verts = [bm_sp.verts.new((sx + px, sy + 0.012, sz + pz)) for px, pz in pts2d]
        bm_sp.faces.new(f_verts)
        bm_sp.faces.new(list(reversed(b_verts)))
        for k in range(len(pts2d)):
            kn = (k + 1) % len(pts2d)
            bm_sp.faces.new((f_verts[k], f_verts[kn], b_verts[kn], b_verts[k]))
        bmesh.ops.recalc_face_normals(bm_sp, faces=bm_sp.faces)
        sp_obj = new_mesh_obj(f"CC_VFX_Sparkle_{idx}", bm_sp, mat_sparkle if idx == 1 else mat_sparkle_light)
        add_outline(sp_obj, mat_outline, 0.008, smooth_levels=0)
        add_expr("vfx_arrived", sp_obj, None)

    for i in range(3):
        gx = -0.44 + i * 0.065
        gh = 0.16 + (i % 2) * 0.06
        gl_obj = new_mesh_obj(
            f"CC_VFX_Gloom_{i}",
            make_capsule_bm(Vector((gx, -0.20, 1.38)), Vector((gx, -0.20, 1.38 + gh)), 0.014, 0.014, segs=8, rings=4),
            mat_gloom,
        )
        add_expr("vfx_blocked", gl_obj, None)

    # Napping VFX: 3 floating pastel-blue Z glyphs drifting gently upward
    z_specs = [(0.34, 1.24, 0.055), (0.46, 1.38, 0.072), (0.58, 1.54, 0.088)]
    for idx, (zx, zz, zs) in enumerate(z_specs):
        pts_z = [
            (zx - zs * 0.55, -0.20, zz + zs * 0.55),
            (zx + zs * 0.55, -0.20, zz + zs * 0.55),
            (zx - zs * 0.55, -0.20, zz - zs * 0.55),
            (zx + zs * 0.55, -0.20, zz - zs * 0.55),
        ]
        z_obj = new_mesh_obj(f"CC_VFX_Zzz_{idx}", make_hair_strand_bm(pts_z, [0.013] * 4, [0.009] * 4, segs=6), mat_gloom)
        add_outline(z_obj, mat_outline, 0.006, smooth_levels=0)
        add_expr("vfx_napping", z_obj, None)

    return expr_groups


def set_expression_visibility(expr_groups: dict[str, list[bpy.types.Object]], active: set[str]) -> None:
    for grp, objs in expr_groups.items():
        hide = grp not in active
        for o in objs:
            o.hide_render = hide
            o.hide_viewport = hide


def reset_pose(arm_obj: bpy.types.Object) -> None:
    for pb in arm_obj.pose.bones:
        pb.location = (0.0, 0.0, 0.0)
        pb.rotation_euler = (0.0, 0.0, 0.0)
        pb.scale = (1.0, 1.0, 1.0)


def pose_for_mode(arm_obj: bpy.types.Object, mode: str, t: float, yaw_deg: float = 0.0) -> set[str]:
    """Compute fluid, expressive 3D chibi pose with full 360-degree root yaw."""
    reset_pose(arm_obj)
    ph = t * math.tau
    active_groups: set[str] = set()
    wp = lambda name, rot=(0.0, 0.0, 0.0), loc=(0.0, 0.0, 0.0), sc=(1.0, 1.0, 1.0): set_bone_world_pose(
        arm_obj, name, rot, loc, sc
    )

    if mode == "idle":
        br = math.sin(ph)
        wp("root", rot=(0.0, 0.0, 6.0))
        wp("hip", loc=(0.0, 0.0, br * 0.012), sc=(1.0 + br * 0.016, 1.0 + br * 0.016, 1.0 - br * 0.016))
        wp("spine", rot=(0.0, br * 1.5, 0.0))
        wp("head", rot=(-2.0 + math.sin(ph - 0.5) * 2.0, math.sin(ph - 0.5) * 2.8, -3.0))
        # Right hand near chin ("なるほど" pose) with bent elbow!
        wp("arm_R", rot=(-36.0, -34.0 + br * 1.5, 10.0))
        wp("forearm_R", rot=(-52.0, -30.0, 16.0))
        wp("arm_L", rot=(4.0, -4.0 + br * 2.0, 0.0))
        wp("forearm_L", rot=(-8.0, 4.0, 0.0))
        wp("plushie", rot=(0.0, br * 2.5, 0.0))
        wp("hair_back_1", rot=(3.0 + math.sin(ph - 0.4) * 2.5, 0.0, 0.0))
        wp("hair_back_2", rot=(math.sin(ph - 1.0) * 3.5, 0.0, 0.0))
        wp("hair_side_L", rot=(0.0, math.sin(ph - 0.6) * 2.8, 0.0))
        wp("hair_side_R", rot=(0.0, -math.sin(ph - 0.6) * 2.8, 0.0))
        active_groups.add("blink" if 0.76 <= t <= 0.86 else "default")

    elif mode == "walk":
        sn = math.sin(ph)
        cn = math.cos(ph)
        bounce = math.cos(ph * 2.0)
        wp("root", rot=(0.0, 0.0, yaw_deg))
        wp("hip", loc=(0.0, 0.0, 0.028 + (-bounce) * 0.036), sc=(1.0 - bounce * 0.030, 1.0 - bounce * 0.030, 1.0 + bounce * 0.036))
        wp("spine", rot=(-9.0, sn * 4.0, -sn * 9.0))
        wp("head", rot=(6.0 + bounce * 3.0, -sn * 3.5, sn * 4.0))

        # 2-bone legs with crisp knee bend on push-off & lift-through!
        wp("leg_L", rot=(sn * 34.0, 0.0, 0.0), loc=(0.0, 0.0, max(0.0, cn) * 0.025))
        wp("shin_L", rot=(-(max(0.0, -sn) * 44.0 + max(0.0, cn) * 28.0), 0.0, 0.0))
        wp("leg_R", rot=(-sn * 34.0, 0.0, 0.0), loc=(0.0, 0.0, max(0.0, -cn) * 0.025))
        wp("shin_R", rot=(-(max(0.0, sn) * 44.0 + max(0.0, -cn) * 28.0), 0.0, 0.0))

        # 2-bone opposite arm swing with natural elbow bend
        wp("arm_L", rot=(-sn * 28.0 + 10.0, -8.0, 0.0))
        wp("forearm_L", rot=(24.0 + max(0.0, -sn) * 18.0, 0.0, 0.0))
        wp("arm_R", rot=(sn * 30.0, 8.0, 0.0))
        wp("forearm_R", rot=(28.0 + max(0.0, sn) * 18.0, 0.0, 0.0))

        # Plushie trails & bobs dynamically
        wp("plushie", rot=(18.0 - math.sin(ph - 0.7) * 12.0, 12.0 + bounce * 7.0, -14.0))
        # Lush 2-bone flowing back hair
        wp("hair_back_1", rot=(11.0 + math.sin(ph * 2.0 - 0.5) * 4.5, sn * 5.0, 0.0))
        wp("hair_back_2", rot=(8.0 + math.sin(ph * 2.0 - 1.2) * 6.5, sn * 8.0, 0.0))
        wp("hair_side_L", rot=(14.0 + sn * 7.0, -6.0, 0.0))
        wp("hair_side_R", rot=(14.0 - sn * 7.0, 6.0, 0.0))
        active_groups.add("default")

    elif mode == "sprint":
        sn = math.sin(ph)
        cn = math.cos(ph)
        bounce = math.cos(ph * 2.0)
        wp("root", rot=(0.0, 0.0, yaw_deg))
        wp("hip", loc=(0.0, 0.0, 0.052 + (-bounce) * 0.055), sc=(1.0 - bounce * 0.048, 1.0 - bounce * 0.048, 1.0 + bounce * 0.054))
        wp("spine", rot=(-18.0, sn * 6.0, -sn * 14.0))
        wp("head", rot=(11.0 + bounce * 4.5, -sn * 5.0, sn * 6.0))

        # Deep 2-bone sprinting knees!
        wp("leg_L", rot=(sn * 46.0, 0.0, 0.0), loc=(0.0, 0.0, max(0.0, cn) * 0.042))
        wp("shin_L", rot=(-(max(0.0, -sn) * 68.0 + max(0.0, cn) * 42.0), 0.0, 0.0))
        wp("leg_R", rot=(-sn * 46.0, 0.0, 0.0), loc=(0.0, 0.0, max(0.0, -cn) * 0.042))
        wp("shin_R", rot=(-(max(0.0, sn) * 68.0 + max(0.0, -cn) * 42.0), 0.0, 0.0))

        # Fast pumping arms with bent elbows
        wp("arm_L", rot=(-sn * 42.0 + 16.0, -14.0, 0.0))
        wp("forearm_L", rot=(44.0 + max(0.0, -sn) * 24.0, 0.0, 0.0))
        wp("arm_R", rot=(sn * 44.0 - 6.0, 14.0, 0.0))
        wp("forearm_R", rot=(48.0 + max(0.0, sn) * 24.0, 0.0, 0.0))

        # Plushie flies dramatically behind!
        wp("plushie", rot=(34.0 - math.sin(ph - 0.6) * 16.0, 22.0 + bounce * 12.0, -20.0))
        wp("hair_back_1", rot=(20.0 + math.sin(ph * 2.0 - 0.5) * 7.0, sn * 7.0, 0.0))
        wp("hair_back_2", rot=(14.0 + math.sin(ph * 2.0 - 1.2) * 9.0, sn * 11.0, 0.0))
        wp("hair_side_L", rot=(24.0 + sn * 10.0, -12.0, 0.0))
        wp("hair_side_R", rot=(24.0 - sn * 10.0, 12.0, 0.0))
        active_groups.update({"panicked", "vfx_sprint"})

    elif mode == "arrived":
        # Fluid, elastic 24-frame anime chibi joy-jump!
        # Phase 1: Deep anticipation crouch (0.00..0.20)
        # Phase 2: Explosive launch, hang-time apex & mid-air kick/twist (0.20..0.68)
        # Phase 3: Cushioned landing squash & soft settle rebound (0.68..1.00)
        if t < 0.20:
            u = t / 0.20
            antic = math.sin(u * math.pi)
            hop = 0.0
            land = 0.0
            takeoff_str = 0.0
            drop_lag = 0.0
        elif t < 0.68:
            u = (t - 0.20) / 0.48
            # Smooth hang-time parabola (slightly flatter peak, snappier lift/drop)
            hop = math.sin(u * math.pi) ** 0.78
            antic = 0.0
            land = 0.0
            # Stretch peaks right on launch (u~0.12) and pre-landing (u~0.88)
            takeoff_str = math.exp(-((u - 0.14) / 0.14) ** 2) + 0.65 * math.exp(-((u - 0.88) / 0.12) ** 2)
            drop_lag = math.sin(max(0.0, (u - 0.35) / 0.65) * math.pi) if u > 0.35 else 0.0
        else:
            u = (t - 0.68) / 0.32
            # Damped bounce settle on landing
            land = math.sin(u * math.pi) * (1.0 - 0.35 * u)
            antic = 0.0
            hop = 0.0
            takeoff_str = 0.0
            drop_lag = (1.0 - u) * 0.65

        hip_z = -antic * 0.115 + hop * 0.32 - land * 0.095
        sx = 1.0 + antic * 0.15 - takeoff_str * 0.10 + land * 0.13
        sz = 1.0 - antic * 0.16 + takeoff_str * 0.14 - land * 0.14

        # Joyful 3D mid-air hip/body sway & twist
        air_twist = hop * math.sin(t * math.tau * 1.5) * 14.0
        air_roll = hop * math.sin(t * math.tau * 2.0) * 8.0
        wp("root", rot=(0.0, 0.0, air_twist * 0.45))
        wp("hip", loc=(0.0, 0.0, hip_z), sc=(sx, sx, sz))
        wp("spine", rot=(-antic * 18.0 - land * 14.0 + hop * 8.0, air_roll, air_twist * 0.55))
        wp("head", rot=(antic * 10.0 + land * 8.0 - hop * 10.0, -air_roll * 0.8 + math.sin(ph * 2.0 - 0.4) * 6.0, -air_twist * 0.3))

        # Legs: deep bend on crouch/landing, playful tucked anime heel-kick in mid-air!
        crouch_bend = antic * 1.0 + land * 0.85
        kick_wave = math.sin(ph * 2.0)
        wp("leg_L", rot=(-crouch_bend * 34.0 + hop * (18.0 + kick_wave * 10.0), -hop * 14.0, 0.0))
        wp("shin_L", rot=(-(crouch_bend * 54.0 + hop * (64.0 + kick_wave * 14.0)), 0.0, 0.0))
        wp("leg_R", rot=(-crouch_bend * 34.0 + hop * (14.0 - kick_wave * 10.0), hop * 14.0, 0.0))
        wp("shin_R", rot=(-(crouch_bend * 54.0 + hop * (58.0 - kick_wave * 14.0)), 0.0, 0.0))

        # Arms: pull back/down in crouch, fling skyward & wave with overlapping forearm lag!
        arm_raise = -antic * 28.0 + hop * 118.0 + (1.0 - antic) * (1.0 - hop) * 32.0 - land * 24.0
        wave = hop * math.sin(ph * 3.0) * 18.0
        fore_wave = hop * math.sin(ph * 3.0 - 0.7) * 24.0
        wp("arm_L", rot=(-hop * 18.0 + antic * 22.0, -(arm_raise + wave), 0.0))
        wp("forearm_L", rot=(antic * 30.0 + land * 24.0, -(fore_wave * 0.7), 0.0))
        wp("arm_R", rot=(-hop * 18.0 + antic * 22.0, (arm_raise + wave), 0.0))
        wp("forearm_R", rot=(antic * 30.0 + land * 24.0, (fore_wave * 0.7), 0.0))

        # Plushie swings joyfully with follow-through
        wp("plushie", rot=(hop * 16.0, 48.0 * hop - antic * 14.0 + fore_wave * 0.8, 0.0))

        # Hair trails downward on launch, billows high on descent!
        hair_lift = drop_lag * 38.0 - takeoff_str * 12.0 + land * 14.0
        wp("hair_back_1", rot=(hair_lift, 0.0, 0.0))
        wp("hair_back_2", rot=(drop_lag * 28.0 + land * 18.0, 0.0, 0.0))
        wp("hair_side_L", rot=(0.0, -(12.0 + drop_lag * 24.0 + hop * 10.0), 0.0))
        wp("hair_side_R", rot=(0.0, (12.0 + drop_lag * 24.0 + hop * 10.0), 0.0))

        active_groups.add("happy")
        if hop > 0.15:
            active_groups.add("vfx_arrived")

    elif mode == "blocked":
        sigh = math.sin(ph)
        wp("root", rot=(0.0, 0.0, 6.0))
        wp("hip", loc=(0.0, 0.0, -0.042 - sigh * 0.018), sc=(1.03 + sigh * 0.018, 1.03 + sigh * 0.018, 0.96 - sigh * 0.020))
        wp("spine", rot=(-10.0 - sigh * 3.0, 0.0, 0.0))
        wp("head", rot=(-12.0 - sigh * 4.0, math.sin(ph - 0.4) * 3.5, 0.0))
        wp("leg_L", rot=(-8.0, 0.0, 0.0))
        wp("shin_L", rot=(-12.0, 0.0, 0.0))
        wp("leg_R", rot=(-8.0, 0.0, 0.0))
        wp("shin_R", rot=(-12.0, 0.0, 0.0))
        wp("arm_L", rot=(-8.0, 8.0 + sigh * 2.5, 0.0))
        wp("forearm_L", rot=(14.0, 0.0, 0.0))
        wp("arm_R", rot=(-8.0, -8.0 - sigh * 2.5, 0.0))
        wp("forearm_R", rot=(14.0, 0.0, 0.0))
        wp("plushie", rot=(0.0, -10.0 - sigh * 3.0, 0.0))
        wp("hair_back_1", rot=(4.0, 0.0, 0.0))
        wp("hair_side_L", rot=(-6.0, 4.0, 0.0))
        wp("hair_side_R", rot=(-6.0, -4.0, 0.0))
        active_groups.update({"sad", "vfx_blocked"})

    elif mode == "napping":
        # Long-idle (10 min): sitting on the ground, hugging yellow plushie, napping peacefully
        br = math.sin(ph)
        wp("root", rot=(0.0, 0.0, 8.0))
        wp("hip", loc=(0.0, 0.0, -0.22 + br * 0.012), sc=(1.04 + br * 0.018, 1.04 + br * 0.018, 0.96 - br * 0.018))
        wp("spine", rot=(-8.0 - br * 2.0, math.sin(ph * 0.5) * 2.0, 0.0))
        wp("head", rot=(-14.0 - br * 3.5, 11.0 + math.sin(ph - 0.5) * 3.0, -4.0))
        # Seated legs tucked forward cleanly on the ground
        wp("leg_L", rot=(-72.0, -14.0, 0.0))
        wp("shin_L", rot=(32.0, 0.0, 0.0))
        wp("leg_R", rot=(-72.0, 14.0, 0.0))
        wp("shin_R", rot=(32.0, 0.0, 0.0))
        # Both arms gently cradling the yellow plushie against her chest
        wp("arm_L", rot=(-34.0, 26.0 + br * 1.5, 18.0))
        wp("forearm_L", rot=(-36.0, 22.0, 12.0))
        wp("arm_R", rot=(-36.0, -28.0 - br * 1.5, -18.0))
        wp("forearm_R", rot=(-38.0, -24.0, -12.0))
        wp("plushie", rot=(-22.0, 18.0 + br * 2.0, 32.0))
        wp("hair_back_1", rot=(12.0 + br * 2.0, 0.0, 0.0))
        wp("hair_back_2", rot=(14.0 + br * 2.5, 0.0, 0.0))
        wp("hair_side_L", rot=(-10.0, -6.0, 0.0))
        wp("hair_side_R", rot=(-10.0, 6.0, 0.0))
        active_groups.update({"blink", "vfx_napping"})

    return active_groups


def animate_vfx(expr_groups: dict[str, list[bpy.types.Object]], mode: str, t: float) -> None:
    for grp in ("vfx_sprint", "vfx_arrived", "vfx_blocked", "vfx_napping"):
        for o in expr_groups[grp]:
            o.delta_location = (0.0, 0.0, 0.0)
            o.delta_scale = (1.0, 1.0, 1.0)
    if mode == "sprint":
        bob = math.sin(t * math.tau * 2.0) * 0.035
        for o in expr_groups["vfx_sprint"]:
            o.delta_location = (0.0, 0.0, bob)
    elif mode == "arrived":
        lift = t * 0.18
        sc = max(0.15, math.sin(t * math.pi))
        for o in expr_groups["vfx_arrived"]:
            o.delta_location = (0.0, 0.0, lift)
            o.delta_scale = (sc, sc, sc)
    elif mode == "blocked":
        for idx, o in enumerate(expr_groups["vfx_blocked"]):
            o.delta_location = (0.0, 0.0, math.sin(t * math.tau + idx * 0.8) * 0.025)
    elif mode == "napping":
        for idx, o in enumerate(expr_groups["vfx_napping"]):
            phase = (t + idx * 0.33) % 1.0
            drift_z = phase * 0.16
            drift_x = math.sin(phase * math.tau) * 0.025
            sc = max(0.15, math.sin(phase * math.pi))
            o.delta_location = (drift_x, 0.0, drift_z)
            o.delta_scale = (sc, sc, sc)


def bake_actions(arm_obj: bpy.types.Object, clip_specs: list[tuple[str, str, int, float]]) -> None:
    if arm_obj.animation_data is None:
        arm_obj.animation_data_create()
    for clip_name, mode, count, yaw_deg in clip_specs:
        act = bpy.data.actions.new(name=f"CC_{clip_name}")
        act.use_fake_user = True
        arm_obj.animation_data.action = act
        for i in range(count):
            frame = i + 1
            bpy.context.scene.frame_set(frame)
            pose_for_mode(arm_obj, mode, i / count, yaw_deg)
            for pb in arm_obj.pose.bones:
                pb.keyframe_insert(data_path="location", frame=frame)
                pb.keyframe_insert(data_path="rotation_euler", frame=frame)
                pb.keyframe_insert(data_path="scale", frame=frame)
    arm_obj.animation_data.action = bpy.data.actions["CC_idle"]
    bpy.context.scene.frame_start = 1
    bpy.context.scene.frame_end = 32
    bpy.context.scene.frame_set(1)


def setup_scene() -> None:
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.film_transparent = True
    scene.render.resolution_x = RENDER_W
    scene.render.resolution_y = RENDER_H
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.eevee.taa_render_samples = 20

    scene.view_settings.view_transform = "Standard"
    scene.view_settings.look = "None"
    scene.view_settings.exposure = 0.0

    # Centered camera so 360-degree yaw transitions & left/right flips have zero lateral pop
    cam_data = bpy.data.cameras.new("CC_Camera")
    cam_data.type = "ORTHO"
    cam_data.ortho_scale = 2.68
    cam_obj = bpy.data.objects.new("CC_Camera", cam_data)
    bpy.context.collection.objects.link(cam_obj)
    cam_obj.location = (0.0, -4.5, 1.24)
    cam_obj.rotation_euler = (math.radians(88.0), 0.0, 0.0)
    scene.camera = cam_obj

    sun_data = bpy.data.lights.new("CC_KeyLight", type="SUN")
    sun_data.energy = 2.6
    sun_obj = bpy.data.objects.new("CC_KeyLight", sun_data)
    bpy.context.collection.objects.link(sun_obj)
    sun_obj.rotation_euler = (math.radians(38.0), math.radians(-18.0), math.radians(22.0))


def render_all_clips(
    arm_obj: bpy.types.Object,
    expr_groups: dict[str, list[bpy.types.Object]],
    clip_specs: list[tuple[str, str, int, float]],
) -> None:
    if TMP_DIR.exists():
        shutil.rmtree(TMP_DIR)
    TMP_DIR.mkdir(parents=True, exist_ok=True)
    OUT_DIR.mkdir(parents=True, exist_ok=True)

    saved_action = arm_obj.animation_data.action if arm_obj.animation_data else None
    if arm_obj.animation_data:
        arm_obj.animation_data.action = None

    scene = bpy.context.scene
    for clip_name, mode, count, yaw_deg in clip_specs:
        clip_dir = TMP_DIR / clip_name
        clip_dir.mkdir(parents=True, exist_ok=True)
        for i in range(count):
            t = i / count
            active = pose_for_mode(arm_obj, mode, t, yaw_deg)
            set_expression_visibility(expr_groups, active)
            animate_vfx(expr_groups, mode, t)
            bpy.context.view_layer.update()
            scene.render.filepath = str(clip_dir / f"frame_{i:04d}.png")
            bpy.ops.render.render(write_still=True)
        print(f"RENDERED {clip_name}: {count} frames (yaw={yaw_deg} deg)")

    active = pose_for_mode(arm_obj, "idle", 0.0, 0.0)
    set_expression_visibility(expr_groups, active)
    if arm_obj.animation_data and saved_action:
        arm_obj.animation_data.action = saved_action
    bpy.context.view_layer.update()


def main() -> None:
    clip_specs: list[tuple[str, str, int, float]] = [
        ("idle", "idle", 32, 0.0),
        ("napping", "napping", 32, 0.0),
        ("arrived", "arrived", 24, 0.0),
        ("blocked", "blocked", 20, 0.0),
    ]
    for angle_name, yaw_deg in YAW_ANGLES:
        clip_specs.append((f"walk-{angle_name}", "walk", 12, yaw_deg))
    for angle_name, yaw_deg in YAW_ANGLES:
        clip_specs.append((f"sprint-{angle_name}", "sprint", 10, yaw_deg))

    clear_scene()
    setup_scene()
    arm_obj = build_armature()
    expr_groups = build_cc_model(arm_obj)
    bake_actions(arm_obj, clip_specs)

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    blend_path = OUT_DIR / "cc-chibi.blend"
    set_expression_visibility(expr_groups, {"default"})
    bpy.ops.wm.save_as_mainfile(filepath=str(blend_path))
    print(f"SAVED {blend_path}")

    render_all_clips(arm_obj, expr_groups, clip_specs)


if __name__ == "__main__":
    main()
