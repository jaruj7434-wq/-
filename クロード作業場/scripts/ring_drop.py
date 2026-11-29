"""
金のリングくぐり — Blender シーン生成スクリプト(企画 #04)

縦に並んだ金のリングへ、上から玉を落とす。下のリングほど穴が小さい。
SOFT が上がるほど玉が 鉄 → 鋼 → 真鍮 → 金 → 液体の金 に変わり、
くぐり抜けられるリングの数が 1 つずつ増えていく。
  0%  : 1 つ目のリングで「ガチン」と止まる
  25% : 1 つ目を「むにゅっ」と抜け、2 つ目で止まる
  50% : 2 つ抜けて、3 つ目で止まる
  75% : 3 つ抜けて、最後の一番小さいリングの穴にはまり、じわじわ垂れ下がる(焦らし)
  100%: 全部ちゅるんと抜けて、下の金の器へ

使い方:
  blender -b -P ring_drop.py -- --soft 50 --report
  blender -b -P ring_drop.py -- --soft 50 --res 270x480 --samples 6 --render prev/s50/f_
"""
import os
import sys
import math
import argparse

import bpy
import bmesh
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lux_common as lux  # noqa: E402

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else sys.argv[1:]
ap = argparse.ArgumentParser()
ap.add_argument("--soft", type=float, default=50)
ap.add_argument("--frames", type=int, default=180)
ap.add_argument("--res", type=str, default=None)
ap.add_argument("--samples", type=int, default=16)
ap.add_argument("--still", type=int, default=None)
ap.add_argument("--step", type=int, default=1)
ap.add_argument("--start", type=int, default=1, help="書き出し開始フレーム(シミュレーションは常に 1 から)")
ap.add_argument("--render", type=str, default=None)
ap.add_argument("--save", type=str, default=None)
ap.add_argument("--report", action="store_true")
ap.add_argument("--track", default=None, help="毎フレームの玉の位置を CSV に書き出す(効果音づくり用)")
# 調整用
ap.add_argument("--holes", type=str, default=None, help="各リングの穴の半径(上から、カンマ区切り)")
ap.add_argument("--k", type=float, default=None)
ap.add_argument("--bend", type=float, default=None)
ap.add_argument("--press", type=float, default=None)
ap.add_argument("--mass", type=float, default=None)
ap.add_argument("--fric", type=float, default=None)
ap.add_argument("--x0", type=float, default=None)
ap.add_argument("--y0", type=float, default=None)
ap.add_argument("--z0", type=float, default=None)
ap.add_argument("--rest", type=float, default=None)
args = ap.parse_args(argv)
SOFT = max(0.0, min(100.0, args.soft)) / 100.0
lerp, loglerp = lux.lerp, lux.loglerp

# ----------------------------------------------------------------------------
# 寸法
# ----------------------------------------------------------------------------
BALL_R = 0.15
HOLES = [float(v) for v in args.holes.split(",")] if args.holes else [0.125, 0.105, 0.088, 0.072]
TUBE = 0.045                                  # リングの太さ(半径)
RING_Z = [3.00, 2.38, 1.76, 1.14]             # リングの高さ(上から)
START_Z = 3.55
PILLAR = Vector((-0.66, 0.34))                # 柱の位置(リングに重ならないよう斜め後ろ)
CUP_R, CUP_H, CUP_Z = 0.32, 0.20, 0.12

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.frame_start, scene.frame_end = 1, args.frames
scene.render.fps = 30
M = lux.standard_materials()

backdrop = lux.backdrop(M["back"], y_off=3.4)

# 台座(丸い黒大理石)
base = lux.cylinder("Base", 0.95, 0.12, (0, 0.15, 0.06), 128)
lux.assign(base, M["black"])
lux.shade_smooth(base)
lux.bevel(base, 0.015)

# 後ろの柱(黒大理石)+ 金の帽子
pillar = lux.cylinder("Pillar", 0.11, 3.45, (PILLAR.x, PILLAR.y, 0.12 + 3.45 / 2), 96)
lux.assign(pillar, M["black"])
lux.shade_smooth(pillar)
cap = lux.cylinder("PillarCap", 0.13, 0.05, (PILLAR.x, PILLAR.y, 0.12 + 3.45 + 0.025), 96)
lux.assign(cap, M["gold_pol"])
lux.shade_smooth(cap)


# ----------------------------------------------------------------------------
# 金のリング(トーラス)と、柱につなぐ腕
# ----------------------------------------------------------------------------
def torus(bm, R, r, z, nu=96, nv=24):
    rows = []
    for i in range(nu):
        a = 2 * math.pi * i / nu
        row = []
        for j in range(nv):
            b = 2 * math.pi * j / nv
            row.append(bm.verts.new(((R + r * math.cos(b)) * math.cos(a), (R + r * math.cos(b)) * math.sin(a),
                                     z + r * math.sin(b))))
        rows.append(row)
    for i in range(nu):
        for j in range(nv):
            i2, j2 = (i + 1) % nu, (j + 1) % nv
            bm.faces.new((rows[i][j], rows[i2][j], rows[i2][j2], rows[i][j2]))


bm = bmesh.new()
for hole, z in zip(HOLES, RING_Z):
    torus(bm, hole + TUBE, TUBE, z)
rings = lux.mesh_obj("Rings", bm)
lux.shade_smooth(rings)
lux.assign(rings, M["gold_pol"])

bm = bmesh.new()
d = PILLAR.normalized()
for hole, z in zip(HOLES, RING_Z):
    p0 = d * (hole + TUBE * 1.6)
    p1 = PILLAR - d * 0.08
    ln = (p1 - p0).length
    r = bmesh.ops.create_cone(bm, cap_ends=True, segments=24, radius1=0.022, radius2=0.022, depth=ln)
    ang = math.atan2(d.y, d.x)
    for v in r["verts"]:
        u = v.co.z + ln / 2          # 腕の長さ方向
        q = p0 + d * u + Vector((-d.y, d.x)) * v.co.x
        v.co = Vector((q.x, q.y, z + v.co.y))
arms = lux.mesh_obj("Arms", bm)
lux.shade_smooth(arms)
lux.assign(arms, M["gold"])

# ゴールの金の器
cup = lux.cylinder("Cup", CUP_R, CUP_H, (0, 0, CUP_Z + CUP_H / 2), 128)
inner = lux.cylinder("CupIn", CUP_R - 0.03, CUP_H, (0, 0, CUP_Z + CUP_H / 2 + 0.03), 128)
m = cup.modifiers.new("b", "BOOLEAN")
m.operation, m.solver, m.object = "DIFFERENCE", "EXACT", inner
dg = bpy.context.evaluated_depsgraph_get()
me = bpy.data.meshes.new_from_object(cup.evaluated_get(dg))
cup.modifiers.clear()
cup.data = me
bpy.data.objects.remove(inner)
lux.assign(cup, M["gold_pol"])
lux.shade_smooth(cup)
lux.bevel(cup, 0.008)

# 段階ごとの柔らかさ(シミュレーションで検証済み)
TABLE = {  # SOFT%: (硬さ k, 曲げ b, 圧力, 質量, 摩擦)
    25: (0.4, 0.02, 2.0, 3.0, 0.2),       # 鋼: 1 つ目を抜け、2 つ目で止まる
    50: (0.15, 0.0075, 1.6, 3.0, 0.2),    # 真鍮: 2 つ抜けて、3 つ目にはまる
    75: (0.01, 0.0005, 1.0, 3.0, 0.2),    # 金: 3 つ抜け、最後のリングの穴にはまってじわじわ垂れる(焦らし)
    100: (0.01, 0.0005, 1.0, 6.0, 0.05),  # 液体の金: 全部ちゅるんと抜けて器へ
}
lvl = min(TABLE, key=lambda v: abs(v - SOFT * 100))
colliders = [rings, arms, cup, base, pillar, backdrop]
lux.add_collision(colliders, friction=args.fric if args.fric is not None else TABLE[lvl][4])

# ----------------------------------------------------------------------------
# 玉
# ----------------------------------------------------------------------------
bm = bmesh.new()
bmesh.ops.create_icosphere(bm, subdivisions=4, radius=BALL_R)
ball = lux.mesh_obj("Ball", bm)
lux.shade_smooth(ball)
lux.assign(ball, lux.mat_object(SOFT))
# 0% は画面の外の高い所から落として「ガチン」と強く当てる。
# 75% はリングの真ん中に落として、最後のリングの穴にはまったまま垂れ下がるようにする
x0, y0, z0 = (0.0, 0.0, START_Z) if SOFT * 100 == 75 else (0.006, -0.004, 5.2 if SOFT <= 0 else START_Z)
ball.location = (args.x0 if args.x0 is not None else x0,
                 args.y0 if args.y0 is not None else y0,
                 args.z0 if args.z0 is not None else z0)

if SOFT <= 0.0:
    lux.make_rigid(ball, colliders, args.frames, mass=4.0,
                   restitution=args.rest if args.rest is not None else 0.55, friction=0.3)
else:
    k, bend, press, mass, _ = TABLE[lvl]
    k = args.k if args.k is not None else k
    bend = args.bend if args.bend is not None else bend
    press = args.press if args.press is not None else press
    mass = args.mass if args.mass is not None else mass
    lux.make_soft(ball, SOFT, args.frames, k, bend, press, mass, spring_len=BALL_R * 2.2)

# ----------------------------------------------------------------------------
# ライト / カメラ
# ----------------------------------------------------------------------------
C = Vector((0, 0, 1.95))
lux.area("Key", 3.0, 1100, (-3.4, -3.0, 5.2), C, (1.0, 0.92, 0.82), sy=1.8)
lux.area("Rim", 1.2, 900, (2.8, 2.6, 4.0), C, (0.85, 0.9, 1.0), sy=4.5)
lux.area("Fill", 4.0, 160, (3.8, -3.8, 2.2), C, (1.0, 0.96, 0.9))
lux.area("Top", 2.0, 420, (0, -0.4, 6.6), C, (1, 0.97, 0.92), sy=0.6)
lux.area("Strip", 0.25, 260, (-1.9, 1.4, 3.2), C, (1, 0.95, 0.88), sy=3.8)
lux.world()
lux.camera((0.55, -4.9, 4.15), (0.0, 0.05, 1.78), lens=46, fstop=8, focus=(0, 0, 2.0))
rd = lux.render_setup(args.res, args.samples, args.step)


# ----------------------------------------------------------------------------
# 実行
# ----------------------------------------------------------------------------
def state():
    dg = bpy.context.evaluated_depsgraph_get()
    ev = ball.evaluated_get(dg)
    if SOFT <= 0.0:
        c = ev.matrix_world.translation.copy()
        zmin = c.z - BALL_R
    else:
        pts = [ev.matrix_world @ v.co for v in ev.data.vertices]
        c = sum(pts, Vector()) / len(pts)
        zmin = min(p.z for p in pts)
    passed = sum(1 for z in RING_Z if c.z < z - BALL_R * 0.6)
    in_cup = int(c.z < CUP_Z + CUP_H + 0.05 and Vector((c.x, c.y)).length < CUP_R)
    return c, zmin, passed, in_cup


if args.report or args.track or args.render or args.still is not None or args.save:
    trk = open(args.track, "w") if args.track else None
    if trk:
        trk.write("frame,x,y,z,zmin,passed,in_cup\n")
    for fr in range(1, args.frames + 1):
        scene.frame_set(fr)
        if trk or args.report:
            c, zmin, passed, inc = state()
            if trk:
                trk.write(f"{fr},{c.x:.4f},{c.y:.4f},{c.z:.4f},{zmin:.4f},{passed},{inc}\n")
            if args.report and (fr % 10 == 0 or fr == 1):
                print(f"REPORT f={fr} z={c.z:.2f} zmin={zmin:.2f} passed={passed} cup={inc}")
    if trk:
        trk.close()
scene.frame_start = max(1, args.start)
if args.save:
    bpy.ops.wm.save_as_mainfile(filepath=bpy.path.abspath(args.save))
if args.still is not None:
    scene.frame_set(args.still)
    rd.filepath = (args.render or "/tmp/ring_") + f"{args.still:04d}.png"
    bpy.ops.render.render(write_still=True)
elif args.render:
    rd.filepath = args.render
    bpy.ops.render.render(animation=True)
