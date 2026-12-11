"""逃げろ 新シリーズ 第1話 v14（v13＋道中のアクション追加：藁ロール・用水路の板橋）：参考動画の「壮大感・颯爽と駆け抜ける感じ」に合わせた作り直し

v11 との違い（分析_参考動画vsV11.md の提案A）
- カメラは膝〜腰の高さ・主人公のすぐ後ろ（人物が画面の40〜50%）。密着 → 地面すれすれ → 横へ回り込み → 最後は空撮まで上昇
- あぜ道を細くして、両脇すれすれに背の高い稲・ススキ・電柱を並べる（画面の端がビュンビュン流れる）
- 巨大な案山子は右の田んぼを並走して、いつも画面の上半分に見える（叩きつけ → 分かれ道で右に回り込まれ → 左の踏切へ）
- 回避は3回（用水路を跳ぶ・叩きつけを左へよける・遮断機をくぐる）、尺は約22秒
- 夕焼けは琥珀色・明暗差を大きく（手前は暗いシルエット、地平線は明るく）
  python3 blockout_chase01_v14.py --clean|--preview <出力mp4> <開始秒> <終了秒>   （出力の秒）
  python3 blockout_chase01_v14.py --sheet <出力png> t1 t2 ...                     （出力の秒）
  python3 blockout_chase01_v14.py --summary
"""
import math, subprocess, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont
import blockout_ep12 as B
from blockout_ep12 import ease, win_env, simulate, first_reach, Path, box_faces, seg_faces, carve, perp, yaw_to, draw_layer, _n
import blockout_chase01 as C1                       # 主人公の走り・案山子の体・冒頭はv11のものを使う
from blockout_chase01 import runner_faces, scare_faces, head_point, rot, look, crows, hsh, STRIDE, SPEED, RUN1, T_FACE, T_WHIP, HIP, NECK

RW, RH = B.RW, B.RH
F0 = (RW / 2) / math.tan(math.radians(78) / 2)     # 超広角
B.FAR = 230.0
B.LIGHT = _n(np.array([-0.3, 0.5, -0.8]))           # 逆光（太陽は正面）：こちらを向いた面は暗い
HAZE = np.array([250, 158, 84], float)
SUN_DIR = _n(np.array([-0.12, 0.05, 1.0]))

# ---------------- タイムライン（物語の秒） ----------------
# 参考動画の障害物の見せ方：道の上・体の高さに置き、1秒以上前から見せる／カメラも同じ障害物を一緒にくぐる・突き抜ける
# ／上から落ちてくる・横から割り込む・すぐ横を大きな物がかすめる。2.5秒おきに種類を変える
T_ROLL = 2.8                        # 道の先から巨大な藁ロールが転がってくる → 左へよける（すぐ右を転がり抜ける）
T_RACK = 4.5                        # はざかけ（稲を干す竿）の下をくぐる：カメラも一緒にくぐり、垂れた稲束が画面をかすめる
T_POLE = 6.4                        # 巨大な案山子が電柱をなぎ倒す → 道をふさいで倒れてくる → 跳び越える
T_POLE_FALL = (T_POLE - 1.35, T_POLE - 0.75)
T_SLAM = 8.4                        # 道の右前に手が叩きつけられる → 左へよける（横から高い位置で見せる）
T_BRIDGE = 10.2                     # 用水路の板橋：踏む直前に崩れ落ちる → 跳び越える
T_GRASS = 11.9                      # ススキの藪を突き抜ける：穂が画面いっぱいを流れる
EV = [(T_ROLL, "left"), (T_POLE, "jump"), (T_SLAM + 0.2, "left"), (T_BRIDGE, "jump")]
PH_A = (1.3, 5.0)                   # 密着
PH_B = (5.0, 7.4)                   # 地面すれすれ（右に巨大な案山子が並走、電柱が倒れてくる）
PH_C = (7.4, 9.3)                   # 横へ回り込み、叩きつけを主人公と巨大な案山子と一緒に
T_FORK = 13.9
SLOW = (T_FORK - 0.6, T_FORK + 0.05)
SLOW_RATE = 0.25

def v_main(t, s):
    if t < RUN1: return 0.0
    return SPEED * ease((t - RUN1) / 0.7)
MA_T, MA_S = simulate(0, 30, v_main)
def z_run(t): return 0.0 if t < RUN1 else float(np.interp(t, MA_T, MA_S))
ZC = z_run(T_FORK)
ZF = ZC + 3.0                        # Y字路の中心
FORK = np.array([0, 0, ZF])
YL, YR = math.radians(-35), math.radians(35)
DL = np.array([math.sin(YL), 0, math.cos(YL)]); DR_ = np.array([math.sin(YR), 0, math.cos(YR)])
WL = perp(DL)                        # 左の道から見て右（線路の向き）
def CX(u, y=0.0, w=0.0): return FORK + DL * u + np.array([0, y, 0]) + WL * w
U_TRUCK, U_BAR, U_RAIL, U_END = 24.0, 56.0, 58.6, 65.0   # 左の道：軽トラが横から割り込む → 遮断機
_CV = [(1 - a) ** 2 * np.array([0, 0, ZC]) + 2 * (1 - a) * a * FORK + a * a * CX(6.0) for a in np.linspace(0, 1, 16)]
ROUTE = Path([np.array([0, 0, -80.0])] + _CV + [CX(U_TRUCK), CX(U_BAR), CX(U_END)])
S0 = 80.0                            # ROUTE上の z=0 の位置
def v_route(t, s):
    if t < RUN1 or s >= ROUTE.L: return 0.0
    v = SPEED * ease((t - RUN1) / 0.7)
    sf = s - S0 - ZC
    if sf > 8: v *= 1 - 0.15 * ease((sf - 8) / 8)
    if s > ROUTE.L - 2.4: v = min(v, max(0.3, (ROUTE.L - s) * 3.2))
    return v
RT_T, RT_S = simulate(0, 40, v_route, s0=S0)
def s_run(t): return float(np.interp(t, RT_T, RT_S))
T_TRUCK = first_reach(RT_T, RT_S, ROUTE.L - (U_END - U_TRUCK)) - 0.05   # 軽トラの荷台が道の真ん中を横切る
T_DUCK = first_reach(RT_T, RT_S, S0 + ZC + (ROUTE.L - S0 - ZC - (U_END - U_BAR)))
T_ARR = first_reach(RT_T, RT_S, ROUTE.L)
T_TURN = (T_ARR, T_ARR + 1.0)
T_TRAIN = (T_ARR + 0.35, T_ARR + 2.85)
T_HIT = T_TRAIN[0] + 0.45 * (T_TRAIN[1] - T_TRAIN[0])
T_SUCCESS = T_TRAIN[1] + 0.6
DUR = T_SUCCESS + 2.6                # 最後：空撮まで上昇
_TAU = np.arange(0, DUR + 1 / 600, 1 / 600)
_RATE = np.array([1 - (1 - SLOW_RATE) * win_env(x, SLOW, 0.12) for x in _TAU])
_TOUT = np.concatenate([[0.0], np.cumsum((1 / 600) / _RATE[:-1])])
DUR_OUT = float(_TOUT[-1])
def story(t_out): return float(np.interp(t_out, _TOUT, _TAU))
def out_time(tau): return float(np.interp(tau, _TAU, _TOUT))

# ---------------- 景色（動かない物） ----------------
LAYERS = {1: [], 2: [], 3: []}
def add_face(layer, pts, col):
    pts = [np.asarray(p, float) for p in pts]
    if len(pts) == 3: pts.append(pts[2])
    LAYERS[layer].append((np.array(pts), np.array(col, float)))
def box(layer, c, size, col, yaw=0.0):
    for q in box_faces(np.asarray(c, float), size, yaw): add_face(layer, q, col)
GOLD = np.array([196, 140, 52], float)
DIRT = np.array([120, 88, 58], float)
def on_road(p, pad):
    """あぜ道（主道・左の道・右の道）の上か"""
    x, z = p[0], p[2]
    if z < ZF and abs(x) < pad: return True
    for d in (DL, DR_):
        r = np.array([x, 0, z]) - FORK; u = r @ d; w = r @ perp(d)
        if -2 < u < 90 and abs(w) < pad: return True
    return False
# 田んぼ（区画ごとに色を変える）
for x in np.arange(-90, 90, 5.0):
    for z in np.arange(-60, ZF + 110, 5.0):
        h = hsh(math.floor(x / 15), math.floor(z / 15)); j = hsh(x, z)
        col = GOLD * (0.85 + 0.25 * h) + np.array([0, -10, -18]) * j
        add_face(1, [(x, 0, z), (x + 5, 0, z), (x + 5, 0, z + 5), (x, 0, z + 5)], col)
# あぜ道（細い土の道、幅1.1m）
def road_strip(p0, d, L, step=0.6, skip=lambda u: False):
    w = perp(d)
    for k in range(int(L / step)):
        if skip(k * step) or skip((k + 1) * step): continue
        for i, (a, b_) in enumerate(((-0.55, -0.2), (-0.2, 0.2), (0.2, 0.55))):
            c = DIRT * (0.75 + 0.45 * hsh(k * 1.7, i + p0[0])) * (0.82 if i != 1 else 1.0)
            q0 = p0 + d * (k * step); q1 = q0 + d * step
            add_face(2, [q0 + w * a + [0, 0.01, 0], q0 + w * b_ + [0, 0.01, 0], q1 + w * b_ + [0, 0.01, 0], q1 + w * a + [0, 0.01, 0]], c)
ZB = z_run(T_BRIDGE) + 0.35          # 用水路の中心
road_strip(np.array([0, 0, -60.0]), np.array([0, 0, 1.0]), ZF + 60, skip=lambda u: abs(u - 60 - ZB) < 1.15)
road_strip(FORK, DL, 60); road_strip(FORK, DR_, 60)
# 道の両脇すれすれの稲（背の高い株を密に）＝カメラの横をビュンビュン流れる
def rice_wall(p0, d, L, skip=lambda u: False):
    w = perp(d)
    for k in range(int(L / 0.42)):
        u = k * 0.42
        if skip(u): continue
        for sd in (-1, 1):
            j = hsh(u * 3.3 + p0[0], sd * 7 + p0[2])
            h = 0.62 + 0.4 * j; off = 0.66 + 0.14 * hsh(u, sd)
            base = p0 + d * u + w * sd * off
            col = GOLD * (0.62 + 0.42 * j) * np.array([1.0, 0.95 + 0.1 * hsh(u, 2), 0.9])
            add_face(3, [base - d * 0.2, base + d * 0.2, base + d * 0.25 + [0, h, 0] + w * sd * 0.08, base - d * 0.15 + [0, h, 0] + w * sd * 0.08], col)
            add_face(3, [base + [0, h - 0.25, 0] - d * 0.25, base + [0, h - 0.25, 0] + d * 0.3, base + [0, h + 0.1, 0] + d * 0.15 + w * sd * 0.2, base + [0, h + 0.1, 0] - d * 0.1 + w * sd * 0.2], col * 1.12)   # 穂（垂れた先）
            if hsh(u, sd * 3) > 0.9:                                   # ときどきススキ（さらに背が高い）
                tip = base + [0, 1.9 + 0.5 * j, 0] + w * sd * 0.3
                for q in seg_faces(base, tip, 0.05, 0.05, (150, 120, 80)): add_face(3, q[0], q[1])
                box(3, tip + [0, 0.15, 0], (0.16, 0.4, 0.16), (250, 228, 190))
rice_wall(np.array([0, 0, -60.0]), np.array([0, 0, 1.0]), ZF - 2 + 60, skip=lambda u: abs(u - 60 - ZB) < 1.3)
# 用水路：道を横切る水の流れ（コンクリートの縁）。板橋は動く物として描く
for x in np.arange(-60, 60, 2.0):
    add_face(2, [(x, 0.012, ZB - 1.0), (x + 2, 0.012, ZB - 1.0), (x + 2, 0.012, ZB + 1.0), (x, 0.012, ZB + 1.0)], (40, 52, 70) if abs(x) > 1 else (30, 40, 56))
    add_face(2, [(x, 0.016, ZB - 0.3 + 0.2 * hsh(x, 5)), (x + 2, 0.016, ZB - 0.3 + 0.2 * hsh(x, 5)), (x + 2, 0.016, ZB - 0.2 + 0.2 * hsh(x, 5)), (x, 0.016, ZB - 0.2 + 0.2 * hsh(x, 5))], (250, 170, 90))   # 夕日の照り返し
    for sd in (-1, 1): box(3, (x + 1, 0.06, ZB + sd * 1.06), (2.0, 0.14, 0.12), (150, 140, 128))
rice_wall(FORK + DL * 7, DL, 75, skip=lambda u: abs(u + 7 - U_BAR) < 1.2 or abs(u + 7 - U_RAIL) < 3.0 or abs(u + 7 - U_TRUCK) < 1.8)
rice_wall(FORK + DR_ * 3, DR_, 45)
# はざかけ：道をまたぐ竿に稲束がずらりと垂れ下がる（主人公もカメラも、その下をくぐる）
ZR = z_run(T_RACK) + 0.2
for sd in (-1, 1):
    for dz in (-0.25, 0.25): box(3, (sd * 1.6, 1.0, ZR + dz), (0.13, 2.0, 0.13), (96, 70, 46))
box(3, (0, 1.75, ZR), (4.6, 0.1, 0.1), (110, 82, 52))
for k in range(17):
    x = -2.1 + 0.26 * k; j = hsh(k, 11)
    box(3, (x, 1.47 - 0.05 * j, ZR + 0.05 * (k % 2)), (0.22, 0.5 + 0.1 * j, 0.3), GOLD * (0.9 + 0.25 * j))
    box(3, (x, 1.12 - 0.08 * j, ZR), (0.16, 0.2, 0.22), GOLD * (1.05 + 0.2 * j))
# ススキの藪：道をふさぐ背の高い藪（突き抜けると、穂が画面いっぱいを流れる）
ZG = z_run(T_GRASS)
for xi, x in enumerate(np.arange(-2.6, 2.7, 0.3)):
    for zi, z in enumerate(np.arange(ZG - 1.8, ZG + 1.8, 0.42)):
        j = hsh(x * 3 + 1, z); k2 = hsh(z * 2, x)
        b0 = np.array([x + 0.15 * k2, 0, z + 0.2 * j]); h = 1.9 + 0.8 * j
        tip = b0 + np.array([0.35 * (k2 - 0.5), h, 0.25 * (j - 0.5)])
        for q in seg_faces(b0, tip, 0.04, 0.04, (150, 124, 78)): add_face(3, q[0], q[1])
        for m in range(2):
            lf = b0 + np.array([0, 0.5 + 0.5 * m, 0])
            add_face(3, [lf, lf + np.array([0.5 * (k2 - 0.5) + 0.3, 0.5, 0.1]), lf + np.array([0.5 * (k2 - 0.5) + 0.35, 0.45, 0.15]), lf + np.array([0.04, 0, 0.05])], (120, 110, 60))
        box(3, tip + np.array([0, 0.18, 0]), (0.2, 0.5, 0.2), (252, 230, 188) if (xi + zi) % 3 else (236, 206, 160))
# 左の道を横切る農道（ここを軽トラが走ってくる）
for k in range(-30, 30):
    q0 = CX(U_TRUCK, 0.012, k * 0.8)
    add_face(2, [q0 - DL * 1.4, q0 + DL * 1.4, q0 + DL * 1.4 + WL * 0.8, q0 - DL * 1.4 + WL * 0.8], DIRT * (0.8 + 0.3 * hsh(k, 4)))
# 左側の電柱と電線（道のすぐ外：低いカメラの横を流れる）
POLES = list(np.arange(-50, ZF - 4, 22.0))
for z in POLES:
    box(3, (-1.9, 4.5, z), (0.26, 9.0, 0.26), (52, 44, 42)); box(3, (-1.9, 8.4, z), (1.5, 0.12, 0.12), (46, 40, 40))
for a, b_ in zip(POLES, POLES[1:]):
    for dx in (-0.6, 0.6):
        for k in range(4):
            u0, u1 = k / 4, (k + 1) / 4
            y0 = 8.45 - 0.6 * math.sin(math.pi * u0); y1 = 8.45 - 0.6 * math.sin(math.pi * u1)
            for q in seg_faces([-1.9 + dx, y0, a + (b_ - a) * u0], [-1.9 + dx, y1, a + (b_ - a) * u1], 0.035, 0.035, (30, 26, 30)): add_face(3, q[0], q[1])
# 遠くの農家と屋敷林（シルエット）
for (x, z, s) in [(-40, 40, 1.0), (-60, 110, 1.3), (55, 70, 1.1), (-30, ZF + 60, 1.2), (70, ZF + 30, 1.0), (-70, -20, 1.0), (60, -30, 1.0)]:
    box(3, (x, 2.0 * s, z), (7 * s, 4 * s, 5 * s), (120, 96, 84)); box(3, (x, 4.6 * s, z), (8 * s, 1.4 * s, 6 * s), (44, 40, 48))
    for k in range(3): box(3, (x + (k - 1) * 4 * s, 4.5 * s, z + 5 * s), (3 * s, 9 * s, 3 * s), (34, 46, 32))
# 右の道：鳥居と鎮守の森（巨大な案山子がその横に立つ）
TOR = FORK + DR_ * 16
def at_r(u, w, y=0.0): return FORK + DR_ * u + perp(DR_) * w + np.array([0, y, 0])
for sd in (-1, 1): box(3, at_r(16, sd * 1.8, 2.2), (0.42, 4.4, 0.42), (196, 44, 30), YR)
box(3, at_r(16, 0, 4.55), (5.0, 0.4, 0.5), (36, 26, 26), YR); box(3, at_r(16, 0, 3.9), (4.0, 0.28, 0.32), (196, 44, 30), YR)
for (u, w) in [(24, -4), (24, 4), (27, -2), (27, 3), (30, 0), (22, 7), (22, -7)]:
    box(3, at_r(u, w, 7), (1.0, 14, 1.0), (52, 36, 28), YR); box(3, at_r(u, w, 14), (5.0, 7, 5.0), (26, 42, 30), YR)
# 踏切と線路（左の道と直角）
def at_c(u, w, y=0.0): return CX(u, y, w)
for k in range(-45, 45):
    add_face(3, [at_c(U_RAIL - 1.7, k * 2.0, 0.14), at_c(U_RAIL + 1.7, k * 2.0, 0.14), at_c(U_RAIL + 1.7, k * 2.0 + 2, 0.14), at_c(U_RAIL - 1.7, k * 2.0 + 2, 0.14)], (96, 90, 84))
    for m in range(2): box(3, at_c(U_RAIL, k * 2.0 + 0.5 + m, 0.18), (2.2, 0.06, 0.22), (64, 50, 40), YL)
for sd in (-1, 1):
    a, b_ = at_c(U_RAIL + sd * 0.72, -90, 0.24), at_c(U_RAIL + sd * 0.72, 90, 0.24)
    for q in seg_faces(a, b_, 0.08, 0.1, (180, 180, 186)): add_face(3, q[0], q[1])
for u in (U_BAR, 2 * U_RAIL - U_BAR):
    for sd in (-1, 1):
        box(3, at_c(u, sd * 1.5, 1.5), (0.18, 3.0, 0.18), (230, 230, 225), YL)
        box(3, at_c(u, sd * 1.5, 3.1), (0.9, 0.5, 0.2), (30, 30, 30), YL)
        box(3, at_c(u, sd * 1.5, 3.6), (0.7, 0.4, 0.3), (240, 210, 60), YL)
def build_static():
    out = {}
    for k, faces in LAYERS.items():
        V = np.array([f[0] for f in faces]); C = np.array([f[1] for f in faces])
        n = np.cross(V[:, 1] - V[:, 0], V[:, 2] - V[:, 0]); nn = np.linalg.norm(n, axis=1); nn[nn == 0] = 1
        out[k] = (V, C, n / nn[:, None])
    return out
STATIC = build_static()

# ---------------- 主人公 ----------------
def runner_state(t):
    """位置・向き・しゃがみ・跳び・首の向き"""
    s = min(s_run(t), ROUTE.L); rp = ROUTE.at(s); ryaw = ROUTE.yaw(s)
    lat, droll, _ = carve(t, EV + [(T_TRUCK + 0.15, "right")])
    leap = 0.0
    for tj in (T_POLE, T_BRIDGE):
        u = (t - (tj - 0.4)) / 0.8
        if 0 <= u <= 1: leap = max(leap, math.sin(math.pi * u))
    crouch = max(math.sin(math.pi * min(1, max(0, (t - (td - 0.42)) / 0.8))) for td in (T_RACK, T_DUCK))
    fw = np.array([math.sin(ryaw), 0, math.cos(ryaw)])
    rp = rp + perp(fw) * lat * 0.5 + np.array([0, 1.05 * leap, 0])
    head = 0.0
    if SLOW[0] - 0.1 <= t < T_FORK + 0.4:          # 走ったままスロー：右（鳥居と巨大な案山子）→ 左（踏切）を見る
        head = math.radians(55) * win_env(t, (SLOW[0] + 0.02, SLOW[0] + 0.26), 0.08) - math.radians(50) * win_env(t, (SLOW[0] + 0.36, SLOW[1] + 0.25), 0.08)
    return rp, ryaw, crouch, leap, head, droll, s
def runner_now(t):
    rp, ryaw, crouch, leap, head, _, s = runner_state(t)
    moving = t < T_ARR
    kt = ease((t - T_TURN[0]) / (T_TURN[1] - T_TURN[0]))
    stopk = 1 - ease((t - (T_ARR - 0.5)) / 0.5)
    if BLOB:
        return runner_blob(rp, ryaw + math.pi * kt, max(crouch, 0.55 * leap), (0.35 + 0.2 * crouch) * stopk + 0.05)
    return runner_faces(rp, ryaw + math.pi * kt, t, phase=(s - S0) / STRIDE, run=stopk if (moving or stopk > 0) else 0.0,
                        crouch=max(crouch, 0.55 * leap), head_yaw=head, lean=(0.5 + 0.2 * crouch) * stopk + 0.05)
import os
BLOB = os.environ.get("V12_BLOB") == "1" or os.environ.get("BLOB") == "1"            # 参照用：手足を描かない（走り方はAIにまかせる。位置・大きさ・跳ぶ／しゃがむだけ伝える）
def runner_blob(rp, yaw, crouch, lean):
    out = []
    fw = np.array([math.sin(yaw), 0, math.cos(yaw)]); up = np.array([0, 1.0, 0])
    h = 1.0 - 0.38 * crouch; ln = lean + 0.6 * crouch
    ub = up * math.cos(ln) + fw * math.sin(ln)
    hip = rp + up * 0.9 * h
    for q in box_faces(rp + up * 0.45 * h, (0.34, 0.9 * h, 0.3), yaw): out.append((q, np.array((44, 46, 66), float), 0.0))      # 下半身（黒いズボン、脚は分けない）
    tc = hip + ub * 0.3
    for q in box_faces(tc, (0.44, 0.6, 0.26), yaw, ln): out.append((q, np.array((238, 236, 230), float), 0.01))                # 白いシャツ（腕は描かない）
    hd = tc + ub * 0.45
    for q in box_faces(hd, (0.22, 0.26, 0.24), yaw, ln): out.append((q, np.array((26, 22, 22), float), 0.02))                 # 後ろ頭（黒髪）
    return out

# ---------------- 巨大な案山子（右の田んぼを並走） ----------------
# 主人公から見た位置（右へ lat m、前へ ahead m）
G_T = [1.3, 2.4, 3.6, 4.4, 5.0, 5.8, 7.2, 7.8, 8.4, 9.2, 10.0, 10.6, 12.0, 13.0, SLOW[1]]
G_LAT = [0.5, 6.0, 11.0, 10.0, 10.0, 12.0, 12.0, 11.0, 10.0, 12.0, 10.0, 12.0, 13.0, 13.0, 12.0]
G_AH = [-9.0, -3.0, 8.0, 12.0, 13.0, 12.0, 13.0, 12.0, 10.0, 12.0, 8.0, 13.0, 14.0, 13.0, 12.0]
def giant_state(t):
    """（足もとの位置, 向き, 体の動き, 右手の位置）"""
    if t <= SLOW[1] + 0.05:
        z = z_run(t); lat = float(np.interp(t, G_T, G_LAT)); ah = float(np.interp(t, G_T, G_AH))
        base = np.array([lat + 1.5 * math.sin(t * 0.8), 0, z + ah])
        gyaw = 0.0 - 0.12 * win_env(t, (T_SLAM - 0.6, T_SLAM + 0.5), 0.3)
        rp = np.array([0, 0, z])
        hy = max(-1.2, min(0.2, yaw_to(base, rp) - gyaw)) * (0.6 + 0.4 * win_env(t, (5.0, 10.5), 0.5))
        bend = 0.22 + 0.5 * win_env(t, (T_SLAM - 0.5, T_SLAM + 0.5), 0.25)
        hand = None
        pw = win_env(t, (T_POLE_FALL[0] - 0.55, T_POLE_FALL[0] + 0.35), 0.3)   # 電柱の上をつかんで、道の方へなぎ倒す
        if pw > 0:
            top = pole_top(t) + np.array([1.2, 0.6, 0])
            rest = base + np.array([-6.0, 13.0, 1.0])
            hand = rest + (top - rest) * pw
            bend = max(bend, 0.22 + 0.35 * pw)
        if abs(t - T_SLAM) < 1.0:
            hz = z_run(T_SLAM) + 7.0
            if t < T_SLAM: u = ease((t - (T_SLAM - 0.5)) / 0.5); hand = np.array([6.0 - 5.0 * u, 16.0 - 14.9 * u, hz - 2.0 + 2.0 * u])
            else: u = ease((t - (T_SLAM + 0.4)) / 0.6); hand = np.array([1.0 + 5.0 * u, 1.1 + 13.5 * u, hz])
        return base, gyaw, dict(walk=(z + ah) / 6.4, bend=bend, head_yaw=hy), hand
    # 分かれ道のあと：右の道の鳥居の横から、左の道を追って線路へ
    b0, _, _, _ = giant_state(SLOW[1] + 0.05)
    p1 = at_c(U_RAIL - 13.0, 0.0, 0.0) + WL * 8.0
    p2 = at_c(U_RAIL - 1.5, 0.0, 0.0) + WL * 2.5
    u1 = ease((t - SLOW[1]) / (T_ARR - SLOW[1]))
    u2 = ease((t - T_ARR) / (T_HIT - T_ARR))
    base = b0 + (p1 - b0) * u1 + (p2 - p1) * u2
    gyaw = YL + 0.3 * (1 - u1)
    e = ease((t - T_ARR) / 1.2)
    hand = at_c(U_RAIL + 2.5 * e, 9.0 - 4.0 * e, 0.0) if e > 0 else None
    return base, gyaw, dict(walk=(base @ DL) / 6.4, bend=0.3 + 0.55 * e, head_yaw=0.0), hand

SAND = None
def sand_particles():
    global SAND
    if SAND is not None: return SAND
    rng = np.random.default_rng(7)
    b, y, kw, hand = giant_state(T_HIT)
    faces = scare_faces(b, y, T_HIT, hand_r=hand, **kw)
    P, Cc = [], []
    for q, c, _ in faces:
        q = np.array(q, float); a = np.linalg.norm(np.cross(q[1] - q[0], q[3] - q[0]))
        n = int(min(90, max(1, a / 0.2)))
        u = rng.random((n, 1)); v = rng.random((n, 1))
        P.append((1 - u) * (1 - v) * q[0] + u * (1 - v) * q[1] + u * v * q[2] + (1 - u) * v * q[3]); Cc.append(np.repeat(np.array(c, float)[None], n, 0))
    P = np.concatenate(P); Cc = np.concatenate(Cc)
    lu = (P - FORK) @ DL
    dx = np.maximum(0, np.abs(lu - U_RAIL) - 1.6); dy = np.maximum(0, P[:, 1] - 4.0)
    hit = (dx == 0) & (dy == 0)
    delay = np.where(hit, 0.0, 0.05 + np.hypot(dx, dy) / 14.0) + rng.random(len(P)) * 0.12
    along = -WL                                                   # 電車の進む向き
    vh = np.where(hit[:, None], along[None] * (20 + rng.random(len(P))[:, None] * 10), along[None] * (4 + rng.random(len(P))[:, None] * 5))
    vh = vh + np.stack([rng.normal(0, 1.2, len(P)), 0.8 + rng.random(len(P)) * 2.5, rng.normal(0, 1.2, len(P))], 1)
    life = 1.4 + rng.random(len(P)) * 1.1
    Cc = Cc * 0.6 + np.array([236, 196, 130]) * 0.4
    SAND = (P, vh, delay, life, Cc, rng.random(len(P)) * 6.28)
    return SAND
def sand_faces(t, viewer):
    if t < T_HIT: return []
    P, V, D, Lf, Cc, ph = sand_particles()
    tau = np.maximum(0.0, t - T_HIT - D); k = 1.3
    pos = P + V * ((1 - np.exp(-k * tau)) / k)[:, None] + np.stack([0.25 * np.sin(ph + tau * 3), 0.6 * tau - 0.2 * tau ** 2, 0.25 * np.cos(ph + tau * 2.5)], 1) * (tau > 0)[:, None]
    size = 0.6 * (1 - np.clip(tau / Lf, 0, 1)) ** 0.8
    keep = size > 0.02
    pos, size, col = pos[keep], size[keep], Cc[keep] * (1 + 0.3 * np.clip(tau[keep] / Lf[keep], 0, 1))[:, None]
    d = viewer - pos; d /= np.linalg.norm(d, axis=1)[:, None] + 1e-9
    r = np.cross(np.array([0, 1.0, 0]), d); r /= np.linalg.norm(r, axis=1)[:, None] + 1e-9
    uu = np.cross(d, r); hs = (size / 2)[:, None]
    return [([c - a - b_, c + a - b_, c + a + b_, c - a + b_], np.minimum(255, cl), 0.3) for c, a, b_, cl in zip(pos, r * hs, uu * hs, col)]

ZP = z_run(T_POLE) + 0.25
PB = np.array([2.5, 0, ZP])
def pole_ang(t):
    u = min(1.0, max(0.0, (t - T_POLE_FALL[0]) / (T_POLE_FALL[1] - T_POLE_FALL[0])))
    return (math.pi / 2 - 0.03) * u * u                            # だんだん速く倒れる
def pole_top(t):
    a = pole_ang(t); return PB + np.array([-math.sin(a), math.cos(a), 0]) * 9.5
def pole_faces(t):
    a = pole_ang(t); d = np.array([-math.sin(a), math.cos(a), 0]); side = np.array([math.cos(a), math.sin(a), 0])
    out = [(q, c, 0.0) for q, c, _ in seg_faces(PB + np.array([0, 0.15, 0]) * (a > 1.4), PB + d * 9.5 + np.array([0, 0.15, 0]) * (a > 1.4), 0.3, 0.3, (60, 50, 46))]
    cb = PB + d * 8.7
    out += [(q, c, 0.02) for q, c, _ in seg_faces(cb - np.array([0, 0, 0.8]), cb + np.array([0, 0, 0.8]), 0.13, 0.13, (52, 44, 42))]
    if a < 1.3:                                                     # まだ立っている間の電線（左右の電柱へ）
        for dz in (-30, 30): out += [(q, c, 0.0) for q, c, _ in seg_faces(cb + side * 0.0, np.array([2.5, 8.2, ZP + dz]), 0.03, 0.03, (30, 26, 30))]
    return out
RR, RWD = 1.15, 1.4                                            # 藁ロール（半径・幅）
def roll_faces(t):
    """道の先から転がってくる藁ロール：T_ROLLで主人公の右を通過"""
    if not (T_ROLL - 2.0 < t < T_ROLL + 0.8): return []
    z = z_run(T_ROLL) - 6.5 * (t - T_ROLL); k_ = max(0.0, T_ROLL - t) / 2.0; x = 0.78 + 16.0 * k_   # 右前の田んぼから斜めに道へ転がり込む
    ang = -6.5 * (t - T_ROLL) / RR; out = []
    n = 12
    rim = lambda k, xx: np.array([xx, RR + 0.02 * math.sin(t * 23) * (k % 2), z]) + np.array([0, math.cos(ang + 2 * math.pi * k / n), math.sin(ang + 2 * math.pi * k / n)]) * RR
    for k in range(n):
        a0, a1 = rim(k, x - RWD / 2), rim(k + 1, x - RWD / 2); b0, b1 = rim(k, x + RWD / 2), rim(k + 1, x + RWD / 2)
        out.append(([a0, a1, b1, b0], np.array((214, 170, 92) if k % 2 else (186, 140, 70), float), 0.0))
    for xx, sgn in ((x - RWD / 2, -1), (x + RWD / 2, 1)):            # 側面のうず巻き（回転が見える）
        c = np.array([xx + sgn * 0.01, RR, z])
        for k in range(n):
            col = (232, 196, 120) if k % 3 else (150, 110, 56)
            out.append(([c, rim(k, xx + sgn * 0.01), rim(k + 1, xx + sgn * 0.01), c], np.array(col, float), 0.02))
    return out
def bridge_faces(t):
    """用水路の板橋：主人公が踏む直前にまん中から割れて水へ落ちる"""
    u = ease((t - (T_BRIDGE - 0.42)) / 0.4); out = []
    for sd in (-1, 1):
        a = math.radians(55) * u                                    # 岸を支点に下へ折れる
        hinge = np.array([0, 0.12, ZB + sd * 1.02])
        d = np.array([0, -math.sin(a), -sd * math.cos(a)])
        c = hinge + d * 0.51 + np.array([0, -0.5 * u * u, 0])
        for k in range(3):
            cx = -0.36 + 0.36 * k
            out += [(q, np.array((196, 150, 98) if k != 1 else (172, 128, 82), float), 0.03) for q in box_faces(c + np.array([cx, 0, 0]), (0.32, 0.08, 1.02), 0.0, -sd * a)]
    return out
TRUCK_YAW = math.atan2(-WL[0], -WL[2])
def truck_faces(t):
    if not (T_TRUCK - 1.4 < t < T_TRUCK + 1.2): return []
    w = -1.7 - 11.0 * (t - T_TRUCK)                               # 右の農道から飛び出して、道を横切る
    c = at_c(U_TRUCK, w, 0.0); out = []
    fw = -WL; rt = perp(fw)
    def BX(off, size, col): out.extend((q, np.array(col, float), 0.0) for q in box_faces(c + fw * off[2] + rt * off[0] + np.array([0, off[1], 0]), size, TRUCK_YAW))
    BX((0, 0.78, 1.0), (1.45, 1.1, 1.3), (230, 230, 224)); BX((0, 1.12, 1.25), (1.35, 0.5, 0.9), (110, 130, 150))
    BX((0, 0.62, -0.85), (1.45, 0.45, 2.3), (214, 214, 208))
    for k in range(3): BX((0, 0.98, -0.4 - 0.6 * k), (1.0, 0.4, 0.5), (210, 168, 72))
    for sd in (-1, 1):
        for dz in (-1.4, 0.95): BX((sd * 0.64, 0.26, dz), (0.22, 0.52, 0.52), (28, 28, 30))
    return out
def train_faces(t):
    out = []
    if not (T_TRAIN[0] - 0.3 <= t < T_TRAIN[1] + 0.3): return out
    u = (t - T_TRAIN[0]) / (T_TRAIN[1] - T_TRAIN[0])
    wh = 45 - 110 * u                                           # 先頭（線路の +w 側から -w 側へ）
    for k in range(4):
        wc = wh + 8.2 + 16.6 * k
        out += [(q, np.array((228, 226, 216), float), 0.0) for q in box_faces(at_c(U_RAIL, wc, 2.0), (2.9, 3.4, 16.0), YL + math.pi / 2)]
        out += [(q, np.array((40, 110, 90), float), 0.02) for q in box_faces(at_c(U_RAIL, wc, 0.95), (2.95, 0.35, 16.0), YL + math.pi / 2)]
        for m in range(6): out += [(q, np.array((255, 214, 150), float), 0.04) for q in box_faces(at_c(U_RAIL, wc - 6.2 + 2.5 * m, 2.5), (2.96, 0.9, 1.6), YL + math.pi / 2)]
    return out
def barrier_faces(t):
    out = []
    a = math.radians(80) * (1 - ease((t - (T_FORK + 0.6)) / 0.9)) if t >= T_FORK else math.radians(80)
    for u, sg in ((U_BAR, 1), (2 * U_RAIL - U_BAR, -1)):
        piv = at_c(u, -1.5 * sg, 1.0)
        aa = a if sg > 0 else math.radians(80)
        dd = WL * sg * math.cos(aa) + np.array([0, math.sin(aa), 0])
        for k in range(6):
            out += [(q, np.array((230, 40, 40) if k % 2 else (240, 238, 230), float), 0.05) for q, _, _ in seg_faces(piv + dd * 0.5 * k, piv + dd * 0.5 * (k + 1), 0.09, 0.09, (0, 0, 0))]
    blink = int(t * 4) % 2 if t >= T_FORK else -1
    for u in (U_BAR, 2 * U_RAIL - U_BAR):
        for sd in (-1, 1):
            for e in (-1, 1):
                on = blink == (0 if e < 0 else 1)
                out += [(q, np.array((255, 60, 40) if on else (60, 20, 20), float), 0.1) for q in box_faces(at_c(u, sd * 1.62, 3.1) + DL * e * 0.28 * 0, (0.22, 0.22, 0.05), YL)]
    return out

# ---------------- カメラ ----------------
def cam_behind(rp, ryaw, back, height, side=0.0, pitch_deg=8.0, yaw_off=0.0):
    fw = np.array([math.sin(ryaw), 0, math.cos(ryaw)])
    pos = rp * np.array([1, 0, 1]) - fw * back + perp(fw) * side + np.array([0, height, 0])
    return pos, ryaw + yaw_off, math.radians(pitch_deg)
def camera(t):
    if t < T_WHIP[1]:                                           # 冒頭はv11と同じ（顔が目の前へ → 振り戻る）
        pos, yaw, pitch, roll, figs = C1.intro(t)
        return pos, yaw, pitch, roll, [f for f in figs if True]
    rp, ryaw, crouch, leap, head, droll, s = runner_state(t)
    figs = runner_now(t)
    rpc = rp - np.array([carve(t, EV)[0] * 0.5 * 0.6, 0, 0]) if t < T_FORK else rp
    gb, gy, gkw, ghand = giant_state(t) if t < T_HIT else (None, None, None, None)
    if t < T_FORK + 0.2:
        a = max(win_env(t, PH_A, 0.6) if t < PH_A[1] else 0.0, win_env(t, (PH_C[1], SLOW[0] - 0.3), 0.6))   # 密着（最初と、藪を突き抜けるところ）
        b = win_env(t, PH_B, 0.6)
        c = win_env(t, PH_C, 0.6)
        f = ease((t - SLOW[0] + 0.5) / 0.6)
        # 密着：腰の高さ・1.3m後ろ、少し見上げる
        # 頭の少し上・左寄りから見下ろし気味に：主人公の頭ごしに道の先の障害物が1秒以上前から見える（参考動画と同じ）
        p, y, pt = cam_behind(rpc, 0.0, 1.55 + 0.2 * leap, 1.9 - 0.35 * crouch + 0.3 * leap, side=-0.32, pitch_deg=-9, yaw_off=math.radians(2))
        # すれすれ：膝より下・少し左から、右の巨大な案山子を入れる
        pb, yb, ptb = cam_behind(rpc, 0.0, 1.7 + 0.3 * leap, 0.95 + 0.6 * leap, side=-0.3, pitch_deg=7, yaw_off=math.radians(12))
        # 回り込み：左後ろ斜め・上へ。主人公と巨大な案山子を同じ画面に
        ch = ease((t - PH_C[0]) / (PH_C[1] - PH_C[0]))
        pc = rp * np.array([1, 0, 1]) + np.array([-1.5 - 0.7 * ch, 1.45 + 1.3 * ch, -2.3 + 0.4 * ch])
        tgt = rp + np.array([3.2, 2.0 + 2.6 * ch, 9.0])
        yc, ptc = look(pc, tgt)
        # 分かれ道：後ろへ戻り、Y字を見せる（少し高く）
        pf, yf, ptf = cam_behind(rp, 0.0, 2.4, 1.5, pitch_deg=2)
        w = np.array([max(1e-3, a if (t < PH_B[0] or t > PH_C[1] - 0.6) else 0.0), b, c, f])
        if t < PH_A[0] + 0.6: w[0] = 1.0
        if f > 0: w = w * (1 - f); w[3] = f
        w = w / w.sum()
        pos = w[0] * p + w[1] * pb + w[2] * pc + w[3] * pf
        yaw = w[0] * y + w[1] * yb + w[2] * yc + w[3] * (yf + 0.45 * head)
        pitch = w[0] * pt + w[1] * ptb + w[2] * ptc + w[3] * ptf
        roll = droll * 0.4 + math.radians(2.5) * math.sin(math.pi * ch) * c
        for ti in (T_SLAM, T_POLE_FALL[1], T_BRIDGE - 0.42):                       # 叩きつけ・電柱が倒れた衝撃
            if ti <= t < ti + 0.35:
                sh = 0.12 * (1 - (t - ti) / 0.35); pos = pos + np.array([math.sin(t * 70) * sh, math.sin(t * 57) * sh, 0])
    elif t < T_TURN[0]:
        bk = ease((t - (T_FORK + 0.2)) / 1.0)
        p1, y1, pt1 = cam_behind(rp, ryaw, 2.4, 1.5, pitch_deg=2)
        p2, y2, pt2 = cam_behind(rp, ryaw, 1.55, 1.9 - 0.35 * crouch, side=-0.32, pitch_deg=-9)
        pos = p1 + (p2 - p1) * bk; yaw = y1 + (y2 - y1) * bk; pitch = pt1 + (pt2 - pt1) * bk; roll = 0.0
    else:
        kt = ease((t - T_TURN[0]) / (T_TURN[1] - T_TURN[0]))   # カメラも主人公と一緒に回り、いつも背中の真後ろ
        yr = ryaw + math.pi * kt
        fwr = np.array([math.sin(yr), 0, math.cos(yr)])
        pos = rp - fwr * (1.5 + 0.6 * math.sin(math.pi * kt)) + np.array([0, 0.8 + 1.4 * math.sin(math.pi * kt), 0])
        yaw, pitch = look(pos, rp + fwr * 7.0 + np.array([0, 1.2 + 0.6 * kt, 0]))
        wd = ease((t - (T_TURN[1] - 0.4)) / 1.1)                # 引いて少し上がり、線路の向こうの巨大な案山子と電車
        if wd > 0:
            p2 = rp - fwr * 6.5 + np.array([0, 2.6, 0])
            pos = pos + (p2 - pos) * wd
            y2, pt2 = look(pos, rp + fwr * 12.0 + np.array([0, 7.2, 0]))
            yaw, pitch = yaw + (y2 - yaw) * wd, pitch + (pt2 - pitch) * wd
        cr = ease((t - (T_SUCCESS - 0.5)) / 2.8)                # 最後：一気に空撮まで上昇 → 黄金の田園と夕日
        if cr > 0:
            pe = rp - DL * 13.0 + np.array([0, 21.0, 0])          # 線路の上空から、主人公・踏切・夕日へ続く道を見下ろす
            pos = pos + (pe - pos) * cr
            t1 = rp + fwr * 12.0 + np.array([0, 7.2, 0]); t2 = rp + DL * 40.0 + np.array([0, -6.0, 0])
            yaw, pitch = look(pos, t1 + (t2 - t1) * cr)              # 見る先を線路 → 主人公 → 夕日へ続く道へ動かす（いつも主人公が画面に入る）
        roll = 0.0
    if gb is not None:
        figs = figs + scare_faces(gb, gy, t, hand_r=ghand, **gkw) + crows(t, gb + np.array([0, 20, 0]), n=18, spread=22)
    figs = figs + sand_faces(t, pos) if t >= T_HIT else figs
    return pos, yaw, pitch, roll, figs

# ---------------- レンダラー ----------------
def sky(pos, yaw, pitch, roll, f):
    ys, xs = np.mgrid[0:RH, 0:RW].astype(np.float32)
    sx = (xs - RW / 2) / f; sy = -(ys - RH / 2) / f
    cr, sr = math.cos(-roll), math.sin(-roll)
    vx = sx * cr - sy * sr; vy = sx * sr + sy * cr; vz = np.ones_like(vx)
    cp, sp = math.cos(pitch), math.sin(pitch)
    wy = vy * cp + vz * sp; wz = -vy * sp + vz * cp
    ca, sa = math.cos(yaw), math.sin(yaw)
    wx = vx * ca + wz * sa; wz2 = -vx * sa + wz * ca
    n = np.sqrt(wx * wx + wy * wy + wz2 * wz2); wx, wy, wz2 = wx / n, wy / n, wz2 / n
    el = np.clip(wy, -0.2, 1.0)
    k = np.clip(el / 0.6, 0, 1)[..., None] ** 0.55
    lo = np.array([255, 196, 110], np.float32); mid = np.array([240, 120, 50], np.float32); hi = np.array([30, 40, 78], np.float32)   # 琥珀 → オレンジ → 深い藍
    col = np.where(k < 0.3, lo + (mid - lo) * (k / 0.3), mid + (hi - mid) * ((k - 0.3) / 0.7))
    sd = wx * SUN_DIR[0] + wy * SUN_DIR[1] + wz2 * SUN_DIR[2]
    glow = np.clip(sd, 0, 1) ** 30 * 1.0 + np.clip(sd, 0, 1) ** 5 * 0.35
    col = col + glow[..., None] * np.array([255, 214, 150], np.float32)
    col = np.where((sd > 0.9992)[..., None], np.array([255, 252, 230], np.float32), col)
    cl = 0.5 + 0.5 * np.sin(wx * 7 + wz2 * 3) * np.sin(wz2 * 6 - wx * 2 + wy * 24)       # 立体的な夕焼け雲
    cmask = (np.clip(cl - 0.5, 0, 1) * 2.6 * (wy > 0.05) * (wy < 0.6))[..., None]
    rim = glow[..., None] * 260
    col = col * (1 - cmask * 0.65) + cmask * 0.65 * (np.array([90, 60, 70], np.float32) + rim + np.array([120, 50, 10], np.float32) * (1 - k))
    return Image.fromarray(np.clip(col, 0, 255).astype(np.uint8))
MOUNT = [(a, 22 + 16 * hsh(a, 1) + 9 * math.sin(a * 3)) for a in np.linspace(-math.pi, math.pi, 97)]
def mountains(d, cam, f):
    pos, yaw, pitch, roll = cam
    pts = np.array([pos * np.array([1, 0, 1]) + np.array([math.sin(a) * 480, h * (1.6 if math.cos(a) > 0.5 else 2.8), math.cos(a) * 480]) for a, h in MOUNT])
    V = B.to_view(pts, pos, yaw, pitch, roll); base = B.to_view(pts * np.array([1, 0, 1]) - np.array([0, 30, 0]), pos, yaw, pitch, roll)
    for i in range(len(pts) - 1):
        qv = [V[i], V[i + 1], base[i + 1], base[i]]
        if min(q[2] for q in qv) < 1: continue
        poly = [(RW / 2 + f * q[0] / q[2], RH / 2 - f * q[1] / q[2]) for q in qv]
        if max(p[0] for p in poly) < 0 or min(p[0] for p in poly) > RW: continue
        d.polygon(poly, fill=(120, 70, 74))
_YY, _XX = np.mgrid[0:RH, 0:RW].astype(np.float32)
_VIG = (1 - 0.55 * (((_XX - RW / 2) / (RW * 0.72)) ** 2 + ((_YY - RH / 2) / (RH * 0.68)) ** 2))[..., None].clip(0.3, 1)
def lens(img, pos, yaw, pitch, roll, f):
    a = np.asarray(img).astype(np.float32)
    V = B.to_view((pos + SUN_DIR * 1000)[None], pos, yaw, pitch, roll)[0]
    if V[2] > 0:
        sx = RW / 2 + f * V[0] / V[2]; sy = RH / 2 - f * V[1] / V[2]
        r2 = (_XX - sx) ** 2 + (_YY - sy) ** 2
        bloom = np.exp(-r2 / (2 * 40.0 ** 2)) * 0.7 + np.exp(-r2 / (2 * 200.0 ** 2)) * 0.2
        streak = np.exp(-((_YY - sy) ** 2) / (2 * 2.5 ** 2)) * np.exp(-np.abs(_XX - sx) / 240.0) * 0.5
        a = a + (bloom + streak)[..., None] * np.array([255, 190, 110], np.float32)
    a = a * _VIG
    a = 255 * (np.clip(a / 255, 0, 1) ** 1.25)                 # 暗部を沈めて明暗差を大きく
    return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))

CAM_TAB = None
def _sig(t): return 0.03 + (0.25 - 0.03) * ease((t - 1.3) / 0.8)
def camera_smooth(t):
    global CAM_TAB
    if CAM_TAB is None:
        ts = np.arange(-1.0, DUR_OUT + 1.0, 1 / 60)
        raw = [camera(story(min(max(x, 0.0), DUR_OUT)))[:4] for x in ts]
        P = np.array([r[0] for r in raw]); A = np.unwrap(np.array([[r[1], r[2], r[3]] for r in raw]), axis=0)
        CAM_TAB = (ts, P, A)
    ts, P, A = CAM_TAB
    sg = _sig(t); m = (ts > t - 3 * sg) & (ts < t + 3 * sg)
    w = np.exp(-0.5 * ((ts[m] - t) / sg) ** 2); w /= w.sum()
    pos = (P[m] * w[:, None]).sum(0); yaw, pitch, roll = (A[m] * w[:, None]).sum(0)
    return pos, float(yaw), float(pitch), float(roll), camera(story(t))[4]
def render3d(t_out):
    pos, yaw, pitch, roll, figs = camera_smooth(t_out)
    t = story(t_out)
    figs = figs + train_faces(t) + barrier_faces(t) + pole_faces(t) + truck_faces(t) + roll_faces(t) + bridge_faces(t)
    f = F0
    img = sky(pos, yaw, pitch, roll, f)
    d = ImageDraw.Draw(img); cam = (pos, yaw, pitch, roll)
    mountains(d, cam, f)
    for L in (1, 2):
        V, C, N = STATIC[L]; draw_layer(d, V, C, N, cam, f, HAZE)
    V3, C3, N3 = STATIC[3]; B3 = np.zeros(len(V3))
    if figs:
        MV = np.array([np.array(e[0], float) for e in figs]); MC = np.array([e[1] for e in figs], float) * 0.7
        MB = np.array([e[2] if len(e) > 2 else 0.0 for e in figs])
        n = np.cross(MV[:, 1] - MV[:, 0], MV[:, 2] - MV[:, 0]); nn = np.linalg.norm(n, axis=1); nn[nn == 0] = 1
        V3, C3, N3, B3 = np.concatenate([V3, MV]), np.concatenate([C3, MC]), np.concatenate([N3, n / nn[:, None]]), np.concatenate([B3, MB])
    draw_layer(d, V3, C3, N3, cam, f, HAZE, B3)
    return lens(img, pos, yaw, pitch, roll, f)

CAPS = [(0.0, T_FACE + 0.1, "巨大な案山子の顔が目の前へ"),
        (T_WHIP[0], T_ROLL - 1.0, "振り戻る → もう全力疾走"),
        (T_ROLL - 1.0, T_ROLL + 0.4, "藁ロールが転がってくる！左へ"),
        (T_RACK - 1.0, T_RACK + 0.3, "はざかけ：しゃがんでくぐれ"),
        (T_RACK + 0.3, T_POLE - 0.5, "案山子が電柱をなぎ倒す！"),
        (T_POLE - 0.5, T_POLE + 0.4, "倒れた電柱：跳べ"),
        (T_POLE + 0.4, T_SLAM - 0.4, "すれすれ：右に案山子が並走"),
        (T_SLAM - 0.4, T_SLAM + 0.8, "手が叩きつけ → 左へよけろ"),
        (T_BRIDGE - 1.0, T_BRIDGE + 0.4, "板橋が崩れる！跳べ"),
        (T_GRASS - 1.0, T_GRASS + 0.5, "ススキの藪を突き抜けろ"),
        (SLOW[0], SLOW[1] + 0.1, "スロー：右を見る → 左の道へ"),
        (T_TRUCK - 1.0, T_TRUCK + 0.4, "軽トラが横から！右へよけろ"),
        (T_DUCK - 1.0, T_DUCK + 0.3, "遮断機をくぐれ"),
        (T_TURN[0], T_TRAIN[1], "振り返る → 電車が激突"),
        (T_TRAIN[1], DUR, "砂になって消える → 空撮")]
FONT = "/usr/share/fonts/opentype/ipafont-gothic/ipag.ttf"
def caption(img, t, t_out=None):
    d = ImageDraw.Draw(img); fnt = ImageFont.truetype(FONT, 28); sm = ImageFont.truetype(FONT, 22)
    for a, b_, s in CAPS:
        if a <= t < b_:
            w = d.textlength(s, font=fnt)
            d.rectangle([RW / 2 - w / 2 - 8, RH - 126, RW / 2 + w / 2 + 8, RH - 88], fill=(0, 0, 0))
            d.text((RW / 2 - w / 2, RH - 121), s, font=fnt, fill=(255, 255, 255))
    d.text((12, 12), f"{(t if t_out is None else t_out):5.2f}s", font=sm, fill=(255, 255, 0), stroke_width=2, stroke_fill=(0, 0, 0))
    return img
def summary():
    return (f"尺 {DUR_OUT:.2f}s（物語 {DUR:.2f}s） 【出力の秒】藁ロール {out_time(T_ROLL):.2f} はざかけ {out_time(T_RACK):.2f} 電柱 {out_time(T_POLE):.2f} 叩きつけ {out_time(T_SLAM):.2f} 板橋 {out_time(T_BRIDGE):.2f} 藪 {out_time(T_GRASS):.2f} 軽トラ {out_time(T_TRUCK):.2f}"
            f" スロー {out_time(SLOW[0]):.2f}-{out_time(SLOW[1]):.2f} 曲がる {out_time(T_FORK):.2f} 遮断機 {out_time(T_DUCK):.2f} 着く {out_time(T_ARR):.2f}"
            f" 電車 {out_time(T_TRAIN[0]):.2f}-{out_time(T_TRAIN[1]):.2f} 激突 {out_time(T_HIT):.2f} 成功 {out_time(T_SUCCESS):.2f}")

if __name__ == "__main__" and len(sys.argv) > 1:
    if sys.argv[1] in ("--clean", "--preview"):
        out, t0, t1 = sys.argv[2], float(sys.argv[3]), float(sys.argv[4])
        p = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", "720x1280", "-r", "30", "-i", "-",
                              "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-pix_fmt", "yuv420p", out], stdin=subprocess.PIPE)
        for i in range(int(round((t1 - t0) * 30))):
            t = t0 + i / 30
            im = Image.fromarray(np.mean([np.asarray(render3d(t + k / 30 * 0.5 / 3), np.float32) for k in range(3)], axis=0).astype(np.uint8))
            if sys.argv[1] == "--preview": im = caption(im, story(t), t)
            p.stdin.write(im.resize((720, 1280), Image.BILINEAR).tobytes())
        p.stdin.close(); p.wait()
    elif sys.argv[1] == "--sheet":
        out = sys.argv[2]; ts = [float(x) for x in sys.argv[3:]]
        ims = [render3d(t).resize((270, 480)) for t in ts]
        cols = 6; rows = (len(ims) + cols - 1) // cols
        sheet = Image.new("RGB", (270 * cols, 500 * rows), (0, 0, 0)); dd = ImageDraw.Draw(sheet)
        for i, (im, t) in enumerate(zip(ims, ts)):
            sheet.paste(im, ((i % cols) * 270, (i // cols) * 500)); dd.text(((i % cols) * 270 + 5, (i // cols) * 500 + 482), f"{t:.2f}", fill=(255, 255, 0))
        sheet.save(out)
    elif sys.argv[1] == "--summary":
        print(summary())
