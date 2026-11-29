"""
金のピン盤 — Blender シーン生成スクリプト(企画 #03)

黒大理石の傾いた盤に金のピンが並び、上から玉を落とす。
SOFT が上がるほど玉が 鉄 → 鋼 → 真鍮 → 金 → 液体の金 に変わる。
ピンの間を跳ねながら落ち、下のじょうごで中央の金のゲート(玉より狭い隙間)に集まる。
硬い玉はゲートを通れず上に乗ったまま。柔らかいほど食い込み、75% はじわじわ押し出されて
ギリギリ通過、100% はぬるっと一気に通り抜けて、下の金の当たり部屋に落ちる。

使い方:
  blender -b -P pin_board.py -- --soft 50 --report
  blender -b -P pin_board.py -- --soft 50 --res 270x480 --samples 6 --render prev/s50/f_
"""
import sys
import math
import argparse

import bpy
import bmesh
from mathutils import Vector, Matrix

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else sys.argv[1:]
ap = argparse.ArgumentParser()
ap.add_argument("--soft", type=float, default=50)
ap.add_argument("--frames", type=int, default=180)
ap.add_argument("--res", type=str, default=None)
ap.add_argument("--samples", type=int, default=None)
ap.add_argument("--still", type=int, default=None)
ap.add_argument("--step", type=int, default=1)
ap.add_argument("--start", type=int, default=1, help="書き出し開始フレーム(シミュレーションは常に 1 から)")
ap.add_argument("--render", type=str, default=None)
ap.add_argument("--save", type=str, default=None)
ap.add_argument("--report", action="store_true")
ap.add_argument("--track", default=None, help="毎フレームの玉の位置を CSV に書き出す(効果音づくり用)")
# 調整用
ap.add_argument("--k", type=float, default=None)
ap.add_argument("--bend", type=float, default=None)
ap.add_argument("--press", type=float, default=None)
ap.add_argument("--fric", type=float, default=None)
ap.add_argument("--x0", type=float, default=None, help="落とす位置(盤の中心からの横ずれ)")
ap.add_argument("--rest", type=float, default=None, help="0% の跳ね返り係数")
ap.add_argument("--gate", type=float, default=None, help="ゲートの隙間")
ap.add_argument("--mass", type=float, default=None)
args = ap.parse_args(argv)
SOFT = max(0.0, min(100.0, args.soft)) / 100.0


def lerp(a, b, t):
    return a + (b - a) * t


def loglerp(a, b, t):
    return 10 ** lerp(math.log10(a), math.log10(b), t)


# ----------------------------------------------------------------------------
# 盤の寸法(盤の上の座標: x=横, y=斜面の上向き, z=盤面から手前向き)
# ----------------------------------------------------------------------------
TILT = math.radians(62)      # 盤の傾き(水平から)
W, H = 2.10, 3.30            # 盤の幅・高さ
BALL_R = 0.095
PIN_R, PIN_H = 0.032, 0.16
ROWS = 9
PIN_DX, PIN_DY = 0.30, 0.255
PIN_Y0 = 0.78                # 一番下のピン列の高さ
WALL_H = 0.20
# 下のじょうご:両側の金のレールが中央の「ゲート」に集まる。ゲートの隙間は玉の直径より狭い
GATE = args.gate if args.gate is not None else 0.13   # ゲートの隙間(玉の直径は 0.19)
POST_R = 0.055               # ゲートの柱の太さ
Y_GATE = 0.62                # ゲートの高さ
Y_RAIL = 1.30                # レールが壁に付く高さ
CH_W = 0.40                  # ゲートの下の「当たり部屋」の半幅
BOARD_Z0 = 0.55              # 盤の下端の高さ(ワールド)

# 盤座標 → ワールド座標
AX = Vector((1, 0, 0))
AY = Vector((0, math.cos(TILT), math.sin(TILT)))
AZ = Vector((0, -math.sin(TILT), math.cos(TILT)))
ORIGIN = Vector((0, -0.6, BOARD_Z0))
M_BOARD = Matrix((
    (AX.x, AY.x, AZ.x, ORIGIN.x),
    (AX.y, AY.y, AZ.y, ORIGIN.y),
    (AX.z, AY.z, AZ.z, ORIGIN.z),
    (0, 0, 0, 1),
))


def bw(x, y, z=0.0):
    """盤の座標 → ワールド座標"""
    return M_BOARD @ Vector((x, y, z))


bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.frame_start, scene.frame_end = 1, args.frames
scene.render.fps = 30


def link(o):
    scene.collection.objects.link(o)
    return o


def mesh_obj(name, bm, board=False):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    if board:
        me.transform(M_BOARD)
    return link(bpy.data.objects.new(name, me))


def box(bm, x0, x1, y0, y1, z0, z1):
    r = bmesh.ops.create_cube(bm, size=1.0)
    for v in r["verts"]:
        v.co = Vector(((x0 + x1) / 2 + v.co.x * (x1 - x0), (y0 + y1) / 2 + v.co.y * (y1 - y0),
                       (z0 + z1) / 2 + v.co.z * (z1 - z0)))


def cylinder(name, r, depth, loc, segs=96):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=segs, radius1=r, radius2=r, depth=depth)
    o = mesh_obj(name, bm)
    o.location = loc
    return o


def shade_smooth(o):
    for p in o.data.polygons:
        p.use_smooth = True


def bevel(o, w=0.01, seg=3):
    b = o.modifiers.new("Bevel", "BEVEL")
    b.width, b.segments = w, seg
    b.limit_method = "ANGLE"


# ----------------------------------------------------------------------------
# マテリアル(らせん滑り台と共通の作り)
# ----------------------------------------------------------------------------
def principled(name):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    return mat, mat.node_tree, mat.node_tree.nodes.get("Principled BSDF")


def marble(name, base, vein, vein_w=0.012, rough=0.18):
    mat, nt, b = principled(name)
    N, L = nt.nodes, nt.links
    tc = N.new("ShaderNodeTexCoord")

    def layer(scale, dist, width, off):
        mp = N.new("ShaderNodeMapping")
        mp.inputs["Location"].default_value = (off, off * 0.7, off * 0.3)
        mp.inputs["Rotation"].default_value = (0.3, 0.2, 0.6 + off)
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
        wv.inputs["Scale"].default_value = scale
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
    """SOFT に応じて 鉄 → 鋼 → 真鍮 → 金 → 液体の金"""
    keys = [
        (0.00, (0.035, 0.035, 0.038), 0.55),
        (0.25, (0.55, 0.56, 0.58), 0.22),
        (0.50, (0.80, 0.62, 0.33), 0.18),
        (0.75, (1.00, 0.72, 0.36), 0.10),
        (1.00, (1.00, 0.70, 0.30), 0.03),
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


M_BLACK = marble("BlackMarble", (0.010, 0.010, 0.011), (0.70, 0.68, 0.64))
M_WHITE = marble("WhiteMarble", (0.80, 0.78, 0.75), (0.20, 0.19, 0.19), 0.02, 0.15)
M_GOLD = metal("GoldBrushed", (1.0, 0.72, 0.36), 0.22)
M_GOLD_POL = metal("GoldPolished", (1.0, 0.74, 0.40), 0.08, coat=0.3)
M_BACK = principled("Backdrop")[0]
M_BACK.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.10, 0.078, 0.064, 1)
M_BACK.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = 0.9


def assign(o, *mats):
    o.data.materials.clear()
    for m in mats:
        o.data.materials.append(m)


# ----------------------------------------------------------------------------
# 背景(ホリゾント)
# ----------------------------------------------------------------------------
prof = [(y, 0.0) for y in [-14, -10, -6, -4, -3]]
for i in range(1, 25):
    a = (i / 24) * (math.pi / 2)
    prof.append((-3 + 3 * math.sin(a), 3 - 3 * math.cos(a)))
prof += [(0.0, 7.0), (0.0, 14.0)]
prof = [(y + 3.6, z) for y, z in prof]
bm = bmesh.new()
rows = [[bm.verts.new((x, y, z)) for y, z in prof] for x in (-14, 14)]
for i in range(len(prof) - 1):
    bm.faces.new((rows[0][i], rows[1][i], rows[1][i + 1], rows[0][i + 1]))
backdrop = mesh_obj("Backdrop", bm)
shade_smooth(backdrop)
assign(backdrop, M_BACK)

# ----------------------------------------------------------------------------
# 盤(黒大理石)と、それを支える台
# ----------------------------------------------------------------------------
bm = bmesh.new()
box(bm, -W / 2 - 0.08, W / 2 + 0.08, -0.08, H + 0.08, -0.10, 0.0)
board = mesh_obj("Board", bm, board=True)
assign(board, M_BLACK)
bevel(board, 0.012)

# 台座(盤の下端を受ける黒大理石のブロック)
bm = bmesh.new()
box(bm, -W / 2 - 0.25, W / 2 + 0.25, -1.1, 0.45, 0.0, BOARD_Z0 + 0.02)
plinth = mesh_obj("Plinth", bm)
assign(plinth, M_BLACK)
bevel(plinth, 0.015)

# 盤を後ろで支える金の支柱(見た目用)
for sx in (-1, 1):
    top = bw(sx * (W / 2 - 0.15), H * 0.82, -0.10)
    o = cylinder(f"Strut{sx}", 0.035, top.z, (top.x, top.y + 0.02, top.z / 2), 32)
    assign(o, M_GOLD)
    shade_smooth(o)

# ----------------------------------------------------------------------------
# 金の縁(左右・上・下)、じょうごのレール、ゲート、当たり部屋
# ----------------------------------------------------------------------------
PX = GATE / 2 + POST_R       # ゲートの柱の中心(x)


def rail_y(x):
    """じょうごのレールの高さ(|x| の関数)"""
    t = (abs(x) - PX) / (W / 2 - PX)
    return lerp(Y_GATE, Y_RAIL, max(0.0, min(1.0, t)))


def rail(bm, p, q, t=0.035, h=WALL_H):
    """p→q の線に沿った厚み t・高さ h の板"""
    d = (Vector(q) - Vector(p)).normalized()
    n = Vector((-d.y, d.x)) * (t / 2)
    pts = [Vector(p) + n, Vector(q) + n, Vector(q) - n, Vector(p) - n]
    vs = [bm.verts.new((v.x, v.y, z)) for z in (0, h) for v in pts]
    for f in ((0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)):
        bm.faces.new([vs[i] for i in f])


bm = bmesh.new()
box(bm, -W / 2 - 0.05, -W / 2, 0, H, 0, WALL_H)
box(bm, W / 2, W / 2 + 0.05, 0, H, 0, WALL_H)
box(bm, -W / 2 - 0.05, W / 2 + 0.05, H, H + 0.05, 0, WALL_H)
box(bm, -W / 2 - 0.05, W / 2 + 0.05, -0.05, 0.0, 0, WALL_H)
for sx in (-1, 1):
    rail(bm, (sx * W / 2, Y_RAIL), (sx * PX, Y_GATE))
    box(bm, sx * CH_W - 0.015, sx * CH_W + 0.015, 0, rail_y(CH_W) - 0.01, 0, WALL_H * 0.9)
walls = mesh_obj("Walls", bm, board=True)
assign(walls, M_GOLD_POL)
bevel(walls, 0.006, 2)

# ゲートの柱(丸い金の柱。上に玉の飾り)
bm = bmesh.new()
for sx in (-1, 1):
    r = bmesh.ops.create_cone(bm, cap_ends=True, segments=48, radius1=POST_R, radius2=POST_R, depth=WALL_H)
    for v in r["verts"]:
        v.co = Vector((v.co.x + sx * PX, v.co.y + Y_GATE, v.co.z + WALL_H / 2))
    r = bmesh.ops.create_uvsphere(bm, u_segments=32, v_segments=16, radius=POST_R * 1.25)
    for v in r["verts"]:
        v.co = Vector((v.co.x + sx * PX, v.co.y + Y_GATE, v.co.z + WALL_H))
posts = mesh_obj("GatePosts", bm, board=True)
shade_smooth(posts)
assign(posts, M_GOLD_POL)

# 当たり部屋の床は金、じょうごの外側は白大理石(盤に貼る薄い板)
bm = bmesh.new()
box(bm, -CH_W + 0.015, CH_W - 0.015, 0.0, rail_y(CH_W) - 0.02, 0.0, 0.006)
inlay = mesh_obj("Jackpot", bm, board=True)
assign(inlay, M_GOLD_POL)
# ----------------------------------------------------------------------------
# ピン(金の円柱。互い違いに並べる)
# ----------------------------------------------------------------------------
bm = bmesh.new()
PINS = []
for r in range(ROWS):
    y = PIN_Y0 + r * PIN_DY
    n = 6 if r % 2 == 0 else 5
    for i in range(n):
        x = (i - (n - 1) / 2) * PIN_DX
        if y < rail_y(x) + 0.30:  # レールに近すぎる/外側のピンは置かない
            continue
        PINS.append((x, y))
        res = bmesh.ops.create_cone(bm, cap_ends=True, segments=24, radius1=PIN_R, radius2=PIN_R,
                                    depth=PIN_H)
        for v in res["verts"]:
            v.co = Vector((v.co.x + x, v.co.y + y, v.co.z + PIN_H / 2))
        # 頭に小さな玉(高級感のある仕上げ)
        res = bmesh.ops.create_uvsphere(bm, u_segments=16, v_segments=8, radius=PIN_R * 1.35)
        for v in res["verts"]:
            v.co = Vector((v.co.x + x, v.co.y + y, v.co.z + PIN_H))
pins = mesh_obj("Pins", bm, board=True)
shade_smooth(pins)
assign(pins, M_GOLD_POL)

colliders = [board, walls, posts, pins, inlay, plinth, backdrop]
for o in colliders:
    o.modifiers.new("Collision", "COLLISION")
    o.collision.thickness_outer = 0.005
    o.collision.cloth_friction = args.fric if args.fric is not None else 0.3
    o.collision.use_culling = False

# ----------------------------------------------------------------------------
# 玉
# ----------------------------------------------------------------------------
bm = bmesh.new()
bmesh.ops.create_icosphere(bm, subdivisions=3, radius=BALL_R)
ball = mesh_obj("Ball", bm)
shade_smooth(ball)
assign(ball, mat_object(SOFT))
X0 = args.x0 if args.x0 is not None else 0.04
ball.location = bw(X0, H - 0.18, BALL_R + 0.02)

if SOFT <= 0.0:
    bpy.context.view_layer.objects.active = ball
    bpy.ops.rigidbody.world_add()
    rw = scene.rigidbody_world
    rw.point_cache.frame_end = args.frames
    rw.substeps_per_frame = 60
    rw.solver_iterations = 30
    bpy.ops.rigidbody.object_add()
    rb = ball.rigid_body
    rb.collision_shape = "SPHERE"
    rb.mass = 4.0
    rb.restitution = args.rest if args.rest is not None else 0.6
    rb.friction = 0.2
    rb.collision_margin = 0.0
    for o in colliders:
        bpy.context.view_layer.objects.active = o
        bpy.ops.rigidbody.object_add()
        o.rigid_body.type = "PASSIVE"
        o.rigid_body.collision_shape = "MESH"
        o.rigid_body.restitution = 0.6
        o.rigid_body.friction = 0.2
        o.rigid_body.collision_margin = 0.001
else:
    cl = ball.modifiers.new("Cloth", "CLOTH")
    s = cl.settings
    table = [  # (SOFT%, 硬さ k, 曲げ b, 圧力) — ゲート 0.13・質量 3 で検証済み
        (25, 12.0, 3.0, 4.0),   # 鋼: ゲートの上に乗ったまま動かない
        (50, 1.0, 0.05, 2.5),   # 真鍮: 半分まで食い込んで止まる
        (75, 0.9, 0.05, 1.6),   # 金: じわじわ約 2 秒かけて押し出され、ギリギリ抜ける(焦らし)
        (100, 0.1, 0.005, 1.0),  # 液体の金: ぬるっと一気に通り抜ける
    ]
    sp = SOFT * 100
    lo = max([t for t in table if t[0] <= sp] or [table[0]], key=lambda t: t[0])
    hi = min([t for t in table if t[0] >= sp] or [table[-1]], key=lambda t: t[0])
    tt = 0.0 if hi[0] == lo[0] else (sp - lo[0]) / (hi[0] - lo[0])
    k = args.k if args.k is not None else loglerp(lo[1], hi[1], tt)
    bend = args.bend if args.bend is not None else loglerp(lo[2], hi[2], tt)
    press = args.press if args.press is not None else lerp(lo[3], hi[3], tt)
    s.quality = 15
    s.mass = args.mass if args.mass is not None else 3.0
    s.air_damping = 0.5
    s.tension_stiffness = s.compression_stiffness = s.shear_stiffness = k
    s.bending_stiffness = bend
    s.tension_damping = s.compression_damping = s.shear_damping = 5
    s.use_pressure = True
    s.uniform_pressure_force = 0.0
    bmv = bmesh.new()
    bmv.from_mesh(ball.data)
    s.use_pressure_volume = True
    s.target_volume = bmv.calc_volume()
    bmv.free()
    s.pressure_factor = press
    s.use_internal_springs = True
    s.internal_spring_max_length = BALL_R * 2.2
    s.internal_tension_stiffness = k
    s.internal_compression_stiffness = k
    c = cl.collision_settings
    c.collision_quality = 6
    c.distance_min = 0.004
    c.use_self_collision = SOFT >= 0.7
    c.self_distance_min = 0.004
    cl.point_cache.frame_end = args.frames
    cs = ball.modifiers.new("Goo", "CORRECTIVE_SMOOTH")
    cs.rest_source = "ORCO"
    cs.factor = 0.8
    cs.iterations = int(lerp(1, 12, SOFT))
    sub = ball.modifiers.new("Subsurf", "SUBSURF")
    sub.levels = sub.render_levels = 1

# ----------------------------------------------------------------------------
# ライト / カメラ
# ----------------------------------------------------------------------------
CENTER = bw(0, H * 0.48, 0)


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


area("Key", 3.0, 1000, (-3.2, -3.4, 5.2), CENTER, (1.0, 0.92, 0.82), sy=1.8)
area("Rim", 1.2, 700, (3.0, 2.0, 4.2), CENTER, (0.85, 0.9, 1.0), sy=4.5)
area("Fill", 4.0, 150, (3.6, -4.2, 2.0), CENTER, (1.0, 0.96, 0.9))
area("Top", 2.4, 320, (0, -1.0, 6.8), CENTER, (1, 0.97, 0.92), sy=0.8)
area("Strip", 0.25, 220, (-2.2, 0.4, 3.0), CENTER, (1, 0.95, 0.88), sy=3.5)

world = bpy.data.worlds.new("World")
scene.world = world
world.use_nodes = True
world.node_tree.nodes["Background"].inputs["Color"].default_value = (0.05, 0.045, 0.04, 1)
world.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.6

cd = bpy.data.cameras.new("Cam")
cd.lens = 50
cd.sensor_fit = "VERTICAL"
cd.sensor_height = 36
cd.dof.use_dof = True
cd.dof.aperture_fstop = 9
cam = link(bpy.data.objects.new("Cam", cd))
cam.location = CENTER + AZ * 6.4 + Vector((0.9, 0, -0.9))
cam.rotation_euler = (CENTER + Vector((0, 0, -0.05)) - cam.location).to_track_quat("-Z", "Y").to_euler()
scene.camera = cam
focus = link(bpy.data.objects.new("Focus", None))
focus.location = CENTER
cd.dof.focus_object = focus

# ----------------------------------------------------------------------------
# レンダー設定
# ----------------------------------------------------------------------------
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
scene.cycles.samples = args.samples or 16
if args.res:
    rd.resolution_x, rd.resolution_y = (int(v) for v in args.res.split("x"))
rd.resolution_percentage = 100
scene.frame_step = args.step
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
rd.use_overwrite = False
rd.use_placeholder = True


# ----------------------------------------------------------------------------
# 実行
# ----------------------------------------------------------------------------
INV = M_BOARD.inverted()


def state():
    """玉の重心(盤の座標)"""
    dg = bpy.context.evaluated_depsgraph_get()
    ev = ball.evaluated_get(dg)
    if SOFT <= 0.0:
        c = ev.matrix_world.translation.copy()
    else:
        pts = [ev.matrix_world @ v.co for v in ev.data.vertices]
        c = sum(pts, Vector()) / len(pts)
    b = INV @ c
    slot = 1 if b.y < Y_GATE - BALL_R else 0   # 1 = ゲートを通り抜けた
    return b, slot, c


if args.report or args.track or args.render or args.still is not None or args.save:
    trk = open(args.track, "w") if args.track else None
    if trk:
        trk.write("frame,bx,by,bz,x,y,z,slot\n")
    for fr in range(1, args.frames + 1):
        scene.frame_set(fr)
        if trk or args.report:
            b, slot, c = state()
            if trk:
                trk.write(f"{fr},{b.x:.4f},{b.y:.4f},{b.z:.4f},{c.x:.4f},{c.y:.4f},{c.z:.4f},{slot}\n")
            if args.report and (fr % 10 == 0 or fr == 1):
                print(f"REPORT f={fr} x={b.x:.2f} y={b.y:.2f} z={b.z:.2f} in={slot}")
    if trk:
        trk.close()
scene.frame_start = max(1, args.start)
if args.save:
    bpy.ops.wm.save_as_mainfile(filepath=bpy.path.abspath(args.save))
if args.still is not None:
    scene.frame_set(args.still)
    rd.filepath = (args.render or "/tmp/pin_") + f"{args.still:04d}.png"
    bpy.ops.render.render(write_still=True)
elif args.render:
    rd.filepath = args.render
    bpy.ops.render.render(animation=True)
