"""
高級感シリーズ共通の部品(Blender 用)。
大理石・金のマテリアル、SOFT に応じた素材(鉄 → 液体の金)、ホリゾント背景、ライト、レンダー設定。

使い方(各シーンのスクリプトから):
  sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
  import lux_common as lux
"""
import math

import bpy
import bmesh
from mathutils import Vector


def lerp(a, b, t):
    return a + (b - a) * t


def loglerp(a, b, t):
    return 10 ** lerp(math.log10(a), math.log10(b), t)


def link(o):
    bpy.context.scene.collection.objects.link(o)
    return o


def mesh_obj(name, bm, matrix=None):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    if matrix is not None:
        me.transform(matrix)
    return link(bpy.data.objects.new(name, me))


def shade_smooth(o):
    for p in o.data.polygons:
        p.use_smooth = True


def bevel(o, w=0.01, seg=3):
    b = o.modifiers.new("Bevel", "BEVEL")
    b.width, b.segments = w, seg
    b.limit_method = "ANGLE"


def assign(o, *mats):
    o.data.materials.clear()
    for m in mats:
        o.data.materials.append(m)


def cylinder(name, r, depth, loc, segs=96):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=segs, radius1=r, radius2=r, depth=depth)
    o = mesh_obj(name, bm)
    o.location = loc
    return o


# ----------------------------------------------------------------------------
# マテリアル
# ----------------------------------------------------------------------------
def principled(name):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    return mat, mat.node_tree, mat.node_tree.nodes.get("Principled BSDF")


def marble(name, base, vein, vein_w=0.012, rough=0.18, scale=1.0):
    mat, nt, b = principled(name)
    N, L = nt.nodes, nt.links
    tc = N.new("ShaderNodeTexCoord")

    def layer(sc, dist, width, off):
        mp = N.new("ShaderNodeMapping")
        mp.inputs["Location"].default_value = (off, off * 0.7, off * 0.3)
        mp.inputs["Rotation"].default_value = (0.3, 0.2, 0.6 + off)
        mp.inputs["Scale"].default_value = (scale, scale, scale)
        L.new(tc.outputs["Object"], mp.inputs["Vector"])
        nz = N.new("ShaderNodeTexNoise")
        nz.inputs["Scale"].default_value = 1.3
        nz.inputs["Detail"].default_value = 14
        nz.inputs["Roughness"].default_value = 0.65
        L.new(mp.outputs["Vector"], nz.inputs["Vector"])
        mx = N.new("ShaderNodeMix")
        mx.data_type = "VECTOR"
        mx.inputs["Factor"].default_value = 0.5
        L.new(mp.outputs["Vector"], mx.inputs[4])
        L.new(nz.outputs["Color"], mx.inputs[5])
        wv = N.new("ShaderNodeTexWave")
        wv.inputs["Scale"].default_value = sc
        wv.inputs["Distortion"].default_value = dist
        wv.inputs["Detail"].default_value = 12
        wv.inputs["Detail Roughness"].default_value = 0.75
        L.new(mx.outputs[1], wv.inputs["Vector"])
        rp = N.new("ShaderNodeValToRGB")
        rp.color_ramp.interpolation = "EASE"
        rp.color_ramp.elements[0].color = (1, 1, 1, 1)
        rp.color_ramp.elements[1].position = width
        rp.color_ramp.elements[1].color = (0, 0, 0, 1)
        L.new(wv.outputs["Fac"], rp.inputs["Fac"])
        return rp

    v1 = layer(0.7, 7.0, vein_w, 0.0)
    v2 = layer(2.0, 10.0, vein_w * 0.5, 3.1)
    m2 = N.new("ShaderNodeMath")
    m2.operation = "MULTIPLY"
    m2.inputs[1].default_value = 0.45
    L.new(v2.outputs["Color"], m2.inputs[0])
    mxm = N.new("ShaderNodeMath")
    mxm.operation = "MAXIMUM"
    L.new(v1.outputs["Color"], mxm.inputs[0])
    L.new(m2.outputs[0], mxm.inputs[1])
    col = N.new("ShaderNodeMix")
    col.data_type = "RGBA"
    col.inputs[6].default_value = (*base, 1)
    col.inputs[7].default_value = (*vein, 1)
    L.new(mxm.outputs[0], col.inputs["Factor"])
    L.new(col.outputs[2], b.inputs["Base Color"])
    b.inputs["Roughness"].default_value = rough
    b.inputs["Coat Weight"].default_value = 0.7
    b.inputs["Coat Roughness"].default_value = 0.04
    return mat


def metal(name, color, rough, coat=0.0):
    mat, nt, b = principled(name)
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Metallic"].default_value = 1.0
    b.inputs["Roughness"].default_value = rough
    b.inputs["Coat Weight"].default_value = coat
    return mat


def mat_object(soft):
    """SOFT(0〜1)に応じて 鉄 → 鋼 → 真鍮 → 金 → 液体の金"""
    keys = [
        (0.00, (0.035, 0.035, 0.038), 0.55),   # 黒い鍛造鉄
        (0.25, (0.55, 0.56, 0.58), 0.22),      # 鋼
        (0.50, (0.80, 0.62, 0.33), 0.18),      # 真鍮
        (0.75, (1.00, 0.72, 0.36), 0.10),      # 金
        (1.00, (1.00, 0.70, 0.30), 0.03),      # 液体の金
    ]
    for i in range(len(keys) - 1):
        a, b = keys[i], keys[i + 1]
        if a[0] <= soft <= b[0]:
            t = (soft - a[0]) / (b[0] - a[0])
            col = tuple(lerp(x, y, t) for x, y in zip(a[1], b[1]))
            rough = lerp(a[2], b[2], t)
            break
    mat, nt, bs = principled("ObjectMetal")
    N, L = nt.nodes, nt.links
    bs.inputs["Base Color"].default_value = (*col, 1)
    bs.inputs["Metallic"].default_value = 1.0
    bs.inputs["Coat Weight"].default_value = 0.6 if soft >= 0.99 else 0.0
    nz = N.new("ShaderNodeTexNoise")
    nz.inputs["Scale"].default_value = 40.0
    nz.inputs["Detail"].default_value = 10
    mr = N.new("ShaderNodeMapRange")
    mr.inputs["To Min"].default_value = rough * (1 - 0.5 * (1 - soft))
    mr.inputs["To Max"].default_value = rough * (1 + 0.6 * (1 - soft))
    L.new(nz.outputs["Fac"], mr.inputs["Value"])
    L.new(mr.outputs["Result"], bs.inputs["Roughness"])
    return mat


def standard_materials():
    M = {}
    M["black"] = marble("BlackMarble", (0.010, 0.010, 0.011), (0.70, 0.68, 0.64))
    M["white"] = marble("WhiteMarble", (0.80, 0.78, 0.75), (0.20, 0.19, 0.19), 0.02, 0.15)
    M["gold"] = metal("GoldBrushed", (1.0, 0.72, 0.36), 0.22)
    M["gold_pol"] = metal("GoldPolished", (1.0, 0.74, 0.40), 0.07, coat=0.3)
    back = principled("Backdrop")[0]
    back.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.10, 0.078, 0.064, 1)
    back.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = 0.9
    M["back"] = back
    return M


# ----------------------------------------------------------------------------
# 背景・ライト・カメラ
# ----------------------------------------------------------------------------
def backdrop(mat, y_off=3.2, height=14.0):
    prof = [(y, 0.0) for y in [-14, -10, -6, -4, -3]]
    for i in range(1, 25):
        a = (i / 24) * (math.pi / 2)
        prof.append((-3 + 3 * math.sin(a), 3 - 3 * math.cos(a)))
    prof += [(0.0, 7.0), (0.0, height)]
    prof = [(y + y_off, z) for y, z in prof]
    bm = bmesh.new()
    rows = [[bm.verts.new((x, y, z)) for y, z in prof] for x in (-14, 14)]
    for i in range(len(prof) - 1):
        bm.faces.new((rows[0][i], rows[1][i], rows[1][i + 1], rows[0][i + 1]))
    o = mesh_obj("Backdrop", bm)
    shade_smooth(o)
    assign(o, mat)
    return o


def area(name, size, energy, loc, target, color=(1, 1, 1), sy=None):
    ld = bpy.data.lights.new(name, "AREA")
    ld.energy, ld.color = energy, color
    if sy:
        ld.shape = "RECTANGLE"
        ld.size, ld.size_y = size, sy
    else:
        ld.size = size
    o = link(bpy.data.objects.new(name, ld))
    o.location = loc
    o.rotation_euler = (Vector(target) - o.location).to_track_quat("-Z", "Y").to_euler()
    return o


def world(color=(0.05, 0.045, 0.04), strength=0.6):
    w = bpy.data.worlds.new("World")
    bpy.context.scene.world = w
    w.use_nodes = True
    w.node_tree.nodes["Background"].inputs["Color"].default_value = (*color, 1)
    w.node_tree.nodes["Background"].inputs["Strength"].default_value = strength


def camera(loc, target, lens=50, fstop=8, focus=None):
    scene = bpy.context.scene
    cd = bpy.data.cameras.new("Cam")
    cd.lens = lens
    cd.sensor_fit = "VERTICAL"
    cd.sensor_height = 36
    cd.dof.use_dof = True
    cd.dof.aperture_fstop = fstop
    cam = link(bpy.data.objects.new("Cam", cd))
    cam.location = loc
    cam.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    scene.camera = cam
    f = link(bpy.data.objects.new("Focus", None))
    f.location = focus if focus is not None else target
    cd.dof.focus_object = f
    return cam


# ----------------------------------------------------------------------------
# 柔らかい物体(Cloth + 圧力)/ 硬い物体(Rigid Body)
# ----------------------------------------------------------------------------
def make_rigid(obj, passive, frames, mass=4.0, restitution=0.5, friction=0.3, shape="SPHERE",
               substeps=60):
    scene = bpy.context.scene
    bpy.context.view_layer.objects.active = obj
    bpy.ops.rigidbody.world_add()
    rw = scene.rigidbody_world
    rw.point_cache.frame_end = frames
    rw.substeps_per_frame = substeps
    rw.solver_iterations = 30
    bpy.ops.rigidbody.object_add()
    rb = obj.rigid_body
    rb.collision_shape = shape
    rb.mass = mass
    rb.restitution = restitution
    rb.friction = friction
    rb.collision_margin = 0.0
    for o in passive:
        bpy.context.view_layer.objects.active = o
        bpy.ops.rigidbody.object_add()
        o.rigid_body.type = "PASSIVE"
        o.rigid_body.collision_shape = "MESH"
        o.rigid_body.restitution = restitution
        o.rigid_body.friction = friction
        o.rigid_body.collision_margin = 0.001


def make_soft(obj, soft, frames, k, bend, press, mass, spring_len, self_col=None):
    cl = obj.modifiers.new("Cloth", "CLOTH")
    s = cl.settings
    s.quality = 15
    s.mass = mass
    s.air_damping = 0.5
    s.tension_stiffness = s.compression_stiffness = s.shear_stiffness = k
    s.bending_stiffness = bend
    s.tension_damping = s.compression_damping = s.shear_damping = 5
    s.use_pressure = True
    s.uniform_pressure_force = 0.0
    bmv = bmesh.new()
    bmv.from_mesh(obj.data)
    s.use_pressure_volume = True
    s.target_volume = bmv.calc_volume()
    bmv.free()
    s.pressure_factor = press
    s.use_internal_springs = True
    s.internal_spring_max_length = spring_len
    s.internal_tension_stiffness = k
    s.internal_compression_stiffness = k
    c = cl.collision_settings
    c.collision_quality = 6
    c.distance_min = 0.004
    c.use_self_collision = soft >= 0.7 if self_col is None else self_col
    c.self_distance_min = 0.004
    cl.point_cache.frame_end = frames
    cs = obj.modifiers.new("Goo", "CORRECTIVE_SMOOTH")
    cs.rest_source = "ORCO"
    cs.factor = 0.9
    cs.iterations = int(lerp(2, 16, soft))
    sub = obj.modifiers.new("Subsurf", "SUBSURF")
    sub.levels = sub.render_levels = 1
    return cl


def add_collision(objs, friction=0.3, thickness=0.005):
    for o in objs:
        o.modifiers.new("Collision", "COLLISION")
        o.collision.thickness_outer = thickness
        o.collision.cloth_friction = friction
        o.collision.use_culling = False


# ----------------------------------------------------------------------------
# レンダー設定
# ----------------------------------------------------------------------------
def render_setup(res=None, samples=16, step=1):
    scene = bpy.context.scene
    rd = scene.render
    rd.engine = "CYCLES"
    scene.cycles.device = "CPU"
    try:
        prefs = bpy.context.preferences.addons["cycles"].preferences
        for tname in ("OPTIX", "CUDA", "HIP", "METAL", "ONEAPI"):
            try:
                prefs.compute_device_type = tname
                prefs.get_devices()
                if any(d.type == tname for d in prefs.devices):
                    for d in prefs.devices:
                        d.use = True
                    scene.cycles.device = "GPU"
                    break
            except Exception:
                continue
    except Exception:
        pass
    rd.resolution_x, rd.resolution_y = 1080, 1920
    if res:
        rd.resolution_x, rd.resolution_y = (int(v) for v in res.split("x"))
    rd.resolution_percentage = 100
    scene.cycles.samples = samples
    scene.frame_step = step
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = 0.02
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 8
    scene.cycles.diffuse_bounces = 3
    scene.cycles.glossy_bounces = 5
    scene.cycles.caustics_reflective = False
    scene.cycles.caustics_refractive = False
    scene.cycles.blur_glossy = 1.0
    scene.view_settings.view_transform = "AgX"
    try:
        scene.view_settings.look = "AgX - Medium High Contrast"
    except Exception:
        pass
    rd.use_motion_blur = True
    rd.motion_blur_shutter = 0.5
    rd.image_settings.file_format = "PNG"
    # 途中で止まっても、書き出し済みのフレームを飛ばして再開できるようにする
    rd.use_overwrite = False
    rd.use_placeholder = True
    return rd
