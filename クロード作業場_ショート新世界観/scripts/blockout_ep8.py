"""逃走POV 第8話：廃校の体育館×口裂け女 ブロックアウト

正解は左。障害物は基本1.8秒おき、廊下で「一気に来るぞ」の連続シーン、連打で振りほどく。
右は放送室：スピーカーから「わたし、きれい？」→ 振り向くと裂けた口 → DEAD。
左はロッカーに隠れて長押し（息を止める）→ 階段を駆け上がり、屋上の扉を連打でこじ開け → 「ポマード」3回タップで撃退。
  python3 blockout_ep8.py --clean <出力mp4> <開始秒> <終了秒>
  python3 blockout_ep8.py --sheet <出力png> t1 t2 ...
  python3 blockout_ep8.py --summary
"""
import math, subprocess, sys
import numpy as np
from PIL import Image, ImageDraw

RW, RH = 540, 960
F0 = (RW / 2) / math.tan(math.radians(70) / 2)
EYE = 1.6
FOG = np.array([10, 12, 16], float)
LIGHT = np.array([0.2, 0.95, -0.2]); LIGHT /= np.linalg.norm(LIGHT)
FAR = 45.0
BPM = 80; BEAT = 60 / BPM
SPEED = 7.5; BOOST = 0.13
HW = 1.7                          # 廊下の半分の幅
CEIL = 2.9
GW, GH = 9.0, 8.0                 # 体育館の半分の幅・高さ

def ease(x): x = min(1, max(0, x)); return x * x * (3 - 2 * x)
def win_env(t, w, edge=0.3):
    if w is None or t < w[0] - edge or t > w[1] + edge: return 0.0
    return min(ease((t - w[0] + edge) / edge), ease((w[1] + edge - t) / edge))
def simulate(t0, t1, vfunc, dt=1 / 240, s0=0.0):
    ts = np.arange(t0, t1 + dt, dt); ss = np.zeros(len(ts)); s = s0
    for i, t in enumerate(ts): ss[i] = s; s += vfunc(t, s) * dt
    return ts, ss
def first_reach(ts, ss, target): return float(ts[np.argmax(ss >= target - 0.03)])

# ---------------- タイムライン ----------------
RUN1 = 2.6
T_MASK = (0.8, 1.4)               # マスクを外す
TAP1 = (2.9, 4.3)
EV1A = [(5.3, "jump"), (7.1, "duck"), (8.9, "left"), (10.7, "jump")]
EV1A_KIND = ["vault", "net", "cart_r", "desk"]
GLANCE = (11.6, 12.4)            # 振り返ると、はさみを開いてすぐ後ろに
RUSH_T = 12.8
EV1B = [(13.7, "jump"), (14.4, "duck"), (15.1, "right"), (15.8, "jump")]
EV1B_KIND = ["chairs", "locker", "desk_l", "bucket"]
EV1 = EV1A + EV1B
EV1_KIND = EV1A_KIND + EV1B_KIND
T_GRAB = 17.0                    # 肩をつかまれ、はさみが顔の前で開く（スロー＋連打）
T_BREAK = 17.9                   # 振りほどく
HOLDRUN = (18.4, 21.4)            # 「左画面を長押し！」押している間だけ加速
HOLD_BOOST = 0.4
T_FORK = HOLDRUN[1] + 1.7
T_WRONG = T_FORK + 3.5           # 右（ハズレ）へ

def v_main(t, s):
    if t < 2.0: return 0.0
    if t < RUN1: return 0.8
    v = 0.8 + (SPEED - 0.8) * ease((t - RUN1) / 0.35)
    v *= 1 + BOOST * win_env(t, TAP1) + HOLD_BOOST * win_env(t, HOLDRUN, 0.5)
    v *= 1 - 0.15 * win_env(t, GLANCE, 0.2) - 0.3 * win_env(t, (T_GRAB - 0.3, T_BREAK - 0.1), 0.2)
    v *= 1 + 0.3 * win_env(t, (T_BREAK, T_BREAK + 0.6), 0.2)
    if t > HOLDRUN[1]: v *= max(0.0, 1 - (t - HOLDRUN[1]) / (T_FORK - HOLDRUN[1]))
    return v
MAIN_T, MAIN_S = simulate(0, T_FORK + 0.1, v_main)
def z_main(t): return float(np.interp(t, MAIN_T, MAIN_S))
STOP_Z = z_main(T_FORK)
Z_GYM = z_main(8.0)               # 体育館の出口（ここから廊下）
OFF = 1.0
P0 = np.array([0, 0, STOP_Z]); FORK = P0 + np.array([0, 0, OFF]); FZ = FORK[2]
DL, DR = np.array([-1.0, 0, 0]), np.array([1.0, 0, 0])
YAW_L, YAW_R = -math.pi / 2, math.pi / 2
def perp(d): return np.array([d[2], 0, -d[0]])
def local(d, s, lat=0.0, y=0.0): return FORK + d * s + perp(d) * lat + np.array([0, y, 0])

# 右（ハズレ）：放送室
BR = 8.0                                         # 分かれ道から放送室の入口まで
S_STOPW = OFF + BR + 3.2
def v_wrong(t, s):
    if s >= S_STOPW: return 0.0
    v = SPEED * ease((t - T_WRONG) / 0.5)
    if s > OFF + BR - 1: v = min(v, 2.5)
    if s > S_STOPW - 1.2: v = min(v, max(0.6, (S_STOPW - s) * 2.0))
    return v
WR_T, WR_S = simulate(T_WRONG, T_WRONG + 10, v_wrong)
def s_wrong(t): return float(np.interp(t, WR_T, WR_S))
T_ARRW = first_reach(WR_T, WR_S, S_STOPW)
T_DCLOSE = (T_ARRW + 0.1, T_ARRW + 0.6)         # 振り返って扉を閉める
T_SPK = T_DCLOSE[1] + 0.5                        # スピーカーから「わたし、きれい？」
T_LOOKS = (T_SPK - 0.2, T_SPK + 1.2)            # スピーカーを見上げる
T_TURNW = (T_LOOKS[1] + 0.7, T_LOOKS[1] + 1.05)  # 背後の気配に振り向く（速く）
T_ERUPT = T_TURNW[1] - 0.08                      # 裂けた口が目の前に（ジャンプスケア）
T_LUNGE = T_TURNW[1] + 0.3
LUNGE_DUR = 0.15
T_DEAD = T_LUNGE + 0.25
T_REW = T_DEAD + 1.3
T_CORRECT = T_REW + 2.0

# 左（正解）：ロッカーに隠れる → 階段 → 屋上の扉 → 屋上
S_LOCK = OFF + 13.0                              # ロッカーの前
S_ST0, S_ST1 = S_LOCK + 31.0, S_LOCK + 42.0      # 階段（ここで 4.2m 上がる）
ST_H = 4.2
S_RDOOR = S_ST1 + 2.5                             # 屋上の扉
S_STOPC = S_RDOOR + 4.0
EV2 = [(T_CORRECT + 2.0, "duck")]                # ロッカーの前に1つ
EV2_KIND = ["light"]
def _v_run(t, s, t0):
    return SPEED * ease((t - t0) / 0.45)
T1, S1 = simulate(T_CORRECT, T_CORRECT + 6, lambda t, s: 0.0 if s >= S_LOCK else min(_v_run(t, s, T_CORRECT), max(0.8, (S_LOCK - s) * 3.0)))
T_ARRL = first_reach(T1, S1, S_LOCK)
T_INL = (T_ARRL, T_ARRL + 0.6)                   # ロッカーに入って扉を閉める
HOLD = (T_INL[1] + 0.1, T_INL[1] + 2.6)         # 「右画面を長押し！」息を止めろ
T_PASSK = (HOLD[0] + 0.5, HOLD[1] - 0.2)        # 女がすき間の向こうを通り過ぎる
T_OUTL = (HOLD[1] + 0.1, HOLD[1] + 0.6)         # ロッカーから出る
HURDLES = [T_OUTL[1] + 1.3 + 0.7 * k for k in range(5)]   # 連続ジャンプ（ハードル5台）
EV2 += [(h, "jump") for h in HURDLES]
EV2_KIND += ["hurdle"] * 5
def v_after(t, s):
    if s >= S_RDOOR - 0.8: return 0.0
    v = SPEED * ease((t - T_OUTL[1]) / 0.45)
    if S_ST0 <= s < S_ST1: v = min(v, 4.6)       # 階段は少し遅く
    if s > S_RDOOR - 3.0: v = min(v, max(0.6, (S_RDOOR - 0.8 - s) * 2.5))
    return v
T2, S2 = simulate(T_OUTL[1], T_OUTL[1] + 18, v_after, s0=S_LOCK)
T_ARRD = first_reach(T2, S2, S_RDOOR - 0.8)
TAPD = (T_ARRD + 0.15, T_ARRD + 1.6)             # 「連打で、こじ開けろ！」
T_DOPEN = TAPD[1]
CR_T = np.concatenate([T1[T1 < T_OUTL[1]], T2])
CR_S = np.concatenate([S1[T1 < T_OUTL[1]], S2])
def s_correct(t): return float(np.interp(t, CR_T, CR_S))
# 結末（失敗）：扉がバンッと開いた瞬間、裂けた口の女が顔に飛び出してくる → 後ろへ転げ落ちて暗転
T_ARRC = T_DOPEN
T_HEADUP = T_DOPEN - 1.0                          # 最初から口は裂けている（マスクなし）
T_LUNGEF = T_DOPEN + 0.04                         # 扉が開いた瞬間に飛び出してくる
LUNGEF_DUR = 0.18
T_FALL = T_LUNGEF + LUNGEF_DUR + 0.45             # 顔が目の前で止まる → 後ろへ倒れる
T_FAIL = T_FALL + 0.6                             # 暗転 → 「逃走失敗。」
T_SURV = T_FAIL
DUR = T_FAIL + 4.0
TAP_WINDOWS = [TAP1, HOLDRUN]

# ---------------- メッシュ ----------------
LAYERS = {1: [], 3: []}
def add_face(layer, pts, col):
    pts = [np.asarray(p, float) for p in pts]
    if len(pts) == 3: pts.append(pts[2])
    LAYERS[layer].append((np.array(pts), np.array(col, float)))
def box_faces(c, size, yaw=0.0, pitch=0.0):
    cx, cy, cz = c; sx, sy, sz = (s / 2 for s in size); ca, sa = math.cos(yaw), math.sin(yaw)
    cp, sp = math.cos(pitch), math.sin(pitch)
    def P(x, y, z):
        y, z = y * cp - z * sp, y * sp + z * cp
        return (cx + x * ca + z * sa, cy + y, cz - x * sa + z * ca)
    v = [P(x, y, z) for x in (-sx, sx) for y in (-sy, sy) for z in (-sz, sz)]
    return [[v[i] for i in q] for q in [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]]
def box(layer, c, size, col, yaw=0.0):
    for q in box_faces(c, size, yaw): add_face(layer, q, col)
def aabb(layer, x0, x1, y0, y1, z0, z1, col, seg=3.0):
    if x1 - x0 > seg * 1.5:
        for a in np.arange(x0, x1, seg): aabb(layer, a, min(x1, a + seg), y0, y1, z0, z1, col, seg)
        return
    if z1 - z0 > seg * 1.5:
        for a in np.arange(z0, z1, seg): aabb(layer, x0, x1, y0, y1, a, min(z1, a + seg), col, seg)
        return
    if y1 - y0 > seg * 1.5:
        for a in np.arange(y0, y1, seg): aabb(layer, x0, x1, a, min(y1, a + seg), z0, z1, col, seg)
        return
    box(layer, ((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), (x1 - x0, y1 - y0, z1 - z0), col)

WOOD, LINE = (120, 92, 60), (200, 190, 150)
FLOOR, WALL, CEILC, LAMP = (105, 108, 100), (150, 150, 138), (110, 112, 106), (235, 245, 240)
def tile(x, z, col, s=1.0, y=0.0):
    g = 1 if (int(math.floor(x / s)) + int(math.floor(z / s))) % 2 else 0
    add_face(1, [(x, y, z), (x + s, y, z), (x + s, y, z + s), (x, y, z + s)], tuple(c + 6 * g for c in col))
# 体育館：木の床・ライン・バスケットゴール・ステージ・窓
for x in np.arange(-GW, GW, 2.0):
    for z in np.arange(-18, Z_GYM, 2.0): tile(x, z, WOOD, 2.0)
for z in (-6.0, 8.0): box(3, (0, 0.01, z), (2 * GW - 1, 0.01, 0.08), LINE)
box(3, (0, 0.01, 1.0), (0.08, 0.01, 30), LINE)
aabb(3, -GW - 0.3, -GW, 0, GH, -18, Z_GYM, (120, 115, 100)); aabb(3, GW, GW + 0.3, 0, GH, -18, Z_GYM, (120, 115, 100))
aabb(3, -GW, GW, GH, GH + 0.2, -18, Z_GYM, (60, 60, 64))
aabb(3, -GW, -HW, 0, GH, Z_GYM, Z_GYM + 0.3, (120, 115, 100)); aabb(3, HW, GW, 0, GH, Z_GYM, Z_GYM + 0.3, (120, 115, 100))
aabb(3, -HW, HW, CEIL, GH, Z_GYM, Z_GYM + 0.3, (120, 115, 100))
aabb(3, -GW, GW, 0, 1.2, -18.3, -18, (90, 60, 50)); aabb(3, -GW, GW, 1.2, GH, -18.3, -18, (70, 40, 45))   # ステージと幕
for z in np.arange(-15, Z_GYM - 2, 5.0):
    for sd in (-1, 1): box(3, (sd * (GW - 0.05), 5.5, z), (0.05, 2.0, 3.0), (40, 50, 70))           # 高い窓（夜）
for x in (-4.5, 0.0, 4.5):
    for z in np.arange(-14, Z_GYM, 7.0): box(3, (x, GH - 0.3, z), (1.2, 0.2, 1.2), LAMP)
for zz in (-14.0,):
    box(3, (0, 3.05, zz), (1.8, 1.05, 0.05), (220, 220, 215)); box(3, (0, 2.75, zz + 0.4), (0.45, 0.05, 0.45), (230, 90, 40))   # ゴール
# 廊下（体育館の先〜分かれ道）
for x in np.arange(-HW, HW, 1.0):
    for z in np.arange(Z_GYM, FZ - HW, 1.0): tile(x, z, FLOOR)
aabb(3, -HW - 0.2, -HW, 0, CEIL, Z_GYM, FZ - HW, WALL); aabb(3, HW, HW + 0.2, 0, CEIL, Z_GYM, FZ - HW, WALL)
aabb(3, -HW, HW, CEIL, CEIL + 0.1, Z_GYM, FZ - HW, CEILC)
for z in np.arange(Z_GYM + 2, FZ - HW, 3.5): box(3, (0, CEIL - 0.03, z), (0.4, 0.04, 1.2), LAMP)
for z in np.arange(Z_GYM + 3, FZ - HW - 2, 6.0):
    for sd in (-1, 1):
        box(3, (sd * (HW - 0.03), 1.0, z), (0.04, 2.0, 1.0), (110, 90, 70))                   # 教室の引き戸
        box(3, (sd * (HW - 0.04), 1.5, z + 2.0), (0.02, 1.0, 1.8), (35, 45, 60))              # 窓
        box(3, (sd * (HW - 0.05), 2.45, z), (0.02, 0.2, 0.6), (210, 210, 200))                # 教室の札
# 横の廊下（分かれ道）
XL_END = FORK[0] - S_STOPC - 2
for x in np.arange(XL_END, FORK[0] + OFF + BR + 6, 1.0):
    for z in np.arange(FZ - HW, FZ + HW, 1.0): tile(x, z, FLOOR)
aabb(3, XL_END, FORK[0] + OFF + BR, 0, CEIL, FZ + HW, FZ + HW + 0.2, WALL)
aabb(3, XL_END, -HW, 0, CEIL, FZ - HW - 0.2, FZ - HW, WALL); aabb(3, HW, FORK[0] + OFF + BR, 0, CEIL, FZ - HW - 0.2, FZ - HW, WALL)
aabb(3, FORK[0] + OFF + BR - 20, FORK[0] + OFF + BR, CEIL, CEIL + 0.1, FZ - HW, FZ + HW, CEILC)
for x in np.arange(-HW - 12, FORK[0] + OFF + BR - 1, 3.5): box(3, (x, CEIL - 0.03, FZ), (1.2, 0.04, 0.4), LAMP)
X_ST = FORK[0] - (S_ST0 - OFF)
aabb(3, X_ST, FORK[0] + OFF + BR - 20, CEIL, CEIL + 0.1, FZ - HW, FZ + HW, CEILC)
for x in np.arange(X_ST + 1, -HW - 12, 3.5): box(3, (x, CEIL - 0.03, FZ), (1.2, 0.04, 0.4), LAMP)
# 放送室（右）
XB = FORK[0] + OFF + BR                          # 入口
aabb(3, XB, XB + 0.15, 0, CEIL, FZ - HW - 2, FZ - 0.6, (120, 110, 100)); aabb(3, XB, XB + 0.15, 0, CEIL, FZ + 0.6, FZ + HW + 2, (120, 110, 100))
aabb(3, XB, XB + 0.15, 2.2, CEIL, FZ - 0.6, FZ + 0.6, (120, 110, 100))
box(3, (XB - 0.05, 2.5, FZ + 1.0), (0.04, 0.25, 0.8), (230, 60, 60))                     # 「放送室」の赤いランプ
aabb(3, XB + 6, XB + 6.2, 0, CEIL, FZ - HW - 2, FZ + HW + 2, (110, 100, 95))
aabb(3, XB, XB + 6, 0, CEIL, FZ - HW - 2.2, FZ - HW - 2, (110, 100, 95)); aabb(3, XB, XB + 6, 0, CEIL, FZ + HW + 2, FZ + HW + 2.2, (110, 100, 95))
aabb(3, XB, XB + 6, CEIL, CEIL + 0.1, FZ - HW - 2, FZ + HW + 2, (80, 78, 74))
box(3, (XB + 5.3, 0.45, FZ), (1.2, 0.9, 3.0), (60, 60, 66))                              # 放送卓
for k in range(8): box(3, (XB + 5.0, 0.93, FZ - 1.2 + 0.35 * k), (0.15, 0.04, 0.15), (240, 200, 80) if k % 3 else (90, 255, 120))
box(3, (XB + 5.9, CEIL - 0.4, FZ + 2.6), (0.35, 0.45, 0.45), (150, 140, 120))           # スピーカー（隅の天井）
SPEAKER = np.array([XB + 5.9, CEIL - 0.4, FZ + 2.6])
# 左の廊下：ロッカー・階段・屋上の扉
def lp(s, lat=0.0, y=0.0): return local(DL, s - OFF, lat, y)   # s は経路上の距離
def stair_y(s): return ST_H * min(1, max(0, (s - S_ST0) / (S_ST1 - S_ST0)))
for s0 in np.arange(S_ST0 - 0.5, S_RDOOR + 0.3, 0.5):                  # 階段の段
    y = stair_y(s0 + 0.25)
    if S_ST0 <= s0 < S_ST1: box(3, lp(s0 + 0.25, 0, y - 0.1), (2 * HW, 0.2, 0.5), (130, 130, 125), YAW_L)
    else: box(3, lp(s0 + 0.25, 0, y - 0.1), (2 * HW, 0.2, 0.5), (115, 118, 110), YAW_L)
for s0 in np.arange(S_ST0, S_RDOOR, 1.0):
    y = stair_y(s0 + 0.5)
    for sd in (-1, 1): box(3, lp(s0 + 0.5, sd * HW, y + 1.4), (0.2, 2.8, 1.0), WALL, YAW_L)
    box(3, lp(s0 + 0.5, 0, y + CEIL), (2 * HW, 0.1, 1.0), CEILC, YAW_L)
    box(3, lp(s0 + 0.5, HW - 0.15, y + 0.9), (0.06, 0.06, 1.0), (160, 150, 120), YAW_L)     # 手すり
LOCKER_LAT = -(HW - 0.35)                                               # ロッカーは左側の壁
for s0 in np.arange(S_LOCK - 3, S_LOCK + 3.5, 0.6):
    if abs(s0 - S_LOCK) < 0.1: continue                                  # 自分が入るロッカー
    box(3, lp(s0, LOCKER_LAT - 0.1, 0.95), (0.5, 1.9, 0.58), (90, 110, 125), YAW_L)
    for k in range(4): box(3, lp(s0, LOCKER_LAT + 0.16, 1.5 + 0.06 * k), (0.02, 0.02, 0.4), (40, 50, 60), YAW_L)
for la0, la1 in ((-8, -0.6), (0.6, 8)): box(3, lp(S_RDOOR + 0.15, (la0 + la1) / 2, ST_H + 1.5), (la1 - la0, 3.0, 0.2), (105, 108, 104), YAW_L)
box(3, lp(S_RDOOR + 0.15, 0, ST_H + 2.65), (1.2, 0.7, 0.2), (105, 108, 104), YAW_L)
box(3, lp(S_RDOOR - 0.2, 0, ST_H + 2.5), (0.7, 0.25, 0.04), (60, 230, 110), YAW_L)      # 非常口の誘導灯
# 屋上
for s0 in np.arange(S_RDOOR + 0.2, S_RDOOR + 16, 2.0):
    for la in np.arange(-8, 8, 2.0):
        p = lp(s0, la, ST_H)
        add_face(1, [p + [0, 0.01, 0], p + [-2, 0.01, 0], p + [-2, 0.01, 2], p + [0, 0.01, 2]], (88, 90, 94))
for la in np.arange(-8, 8.1, 0.5): box(3, lp(S_RDOOR + 12, la, ST_H + 1.0), (0.05, 2.0, 0.05), (70, 80, 75), YAW_L)   # フェンス
box(3, lp(S_RDOOR + 12, 0, ST_H + 2.0), (16, 0.06, 0.06), (70, 80, 75), YAW_L)
aabb(3, -100, 100, -1, -0.99, -100, -99, (0, 0, 0))
# 障害物
def ob(kind, c, yaw):
    fw = np.array([math.sin(yaw), 0, math.cos(yaw)]); rt = perp(fw)
    if kind == "vault":     # 跳び箱
        for k in range(5): box(3, c + [0, 0.12 + 0.2 * k, 0], (1.6 - 0.05 * k, 0.2, 1.0), (175, 140, 95) if k < 4 else (230, 225, 215), yaw)
    elif kind == "net":     # たるんだバレーボールのネット
        box(3, c + [0, 1.5, 0], (2 * GW - 1, 0.7, 0.04), (30, 30, 34), yaw)
        box(3, c + [0, 1.85, 0], (2 * GW - 1, 0.06, 0.05), (230, 230, 230), yaw)
        for sd in (-1, 1): box(3, c + rt * sd * (GW - 0.6) + [0, 1.2, 0], (0.12, 2.4, 0.12), (150, 150, 160), yaw)
    elif kind in ("cart_r", "desk_l"):   # ボールかご／机（cart_r＝右寄り → 左へよける）
        sgn = 1 if kind == "cart_r" else -1
        if kind == "cart_r":
            box(3, c + rt * sgn * 0.6 + [0, 0.55, 0], (1.0, 1.0, 1.0), (60, 60, 70), yaw)
            for k in range(4): box(3, c + rt * (sgn * 0.6 + 0.25 * (k % 2) - 0.12) + [0, 0.9 + 0.12 * (k // 2), 0.2 * (k % 2)], (0.24, 0.24, 0.24), (210, 110, 40), yaw)
        else:
            box(3, c + rt * sgn * 0.6 + [0, 0.7, 0], (1.1, 0.06, 0.7), (160, 120, 80), yaw)
            box(3, c + rt * sgn * 0.6 + [0, 0.35, 0], (1.0, 0.7, 0.6), (90, 90, 95), yaw)
    elif kind == "desk":    # 倒れた机
        box(3, c + [0, 0.35, 0], (2 * HW - 0.3, 0.7, 0.6), (150, 115, 75), yaw)
    elif kind == "chairs":  # 積み重なったいす
        for k in range(4): box(3, c + rt * (-1.1 + 0.75 * k) + [0, 0.35, 0.1 * (k % 2)], (0.5, 0.7, 0.5), (110, 85, 60), yaw + 0.4 * k)
    elif kind == "locker":  # 開いて倒れかかったロッカーの扉
        box(3, c + [0, 1.5, 0], (2 * HW, 0.5, 0.06), (90, 110, 125), yaw)
    elif kind == "bucket":  # 倒れたバケツとモップ
        box(3, c + [0, 0.25, 0], (2 * HW - 0.4, 0.06, 0.06), (200, 190, 150), yaw)
        box(3, c + rt * 0.5 + [0, 0.25, 0], (0.45, 0.5, 0.45), (60, 110, 200), yaw)
        box(3, c + rt * -0.7 + [0, 0.2, 0], (0.6, 0.4, 0.4), (220, 220, 210), yaw)
    elif kind == "hurdle":  # 体育のハードル
        box(3, c + [0, 0.8, 0], (2 * HW - 0.6, 0.12, 0.04), (235, 235, 230), yaw)
        for sd in (-1, 1):
            box(3, c + rt * sd * (HW - 0.35) + [0, 0.4, 0], (0.05, 0.8, 0.05), (200, 60, 50), yaw)
            box(3, c + rt * sd * (HW - 0.35) + [0, 0.02, -0.25], (0.05, 0.04, 0.6), (200, 60, 50), yaw)
    elif kind == "light":   # 落ちてぶら下がった蛍光灯
        box(3, c + [0, 1.55, 0], (2 * HW, 0.12, 0.25), (210, 215, 210), yaw)
        for sd in (-1, 1): box(3, c + rt * sd * 1.2 + [0, 2.2, 0], (0.02, 1.2, 0.02), (30, 30, 30), yaw)
for (t, k), nm in zip(EV1, EV1_KIND): ob(nm, np.array([0, 0, z_main(t)]), 0.0)
for (t, k), nm in zip(EV2, EV2_KIND): ob(nm, lp(s_correct(t)), YAW_L)

def build_static():
    out = {}
    for k, faces in LAYERS.items():
        if not faces: continue
        V = np.array([f[0] for f in faces]); C = np.array([f[1] for f in faces])
        n = np.cross(V[:, 1] - V[:, 0], V[:, 2] - V[:, 0]); nn = np.linalg.norm(n, axis=1); nn[nn == 0] = 1
        out[k] = (V, C, n / nn[:, None])
    return out
STATIC = build_static()

# ---------------- 口裂け女 ----------------
COAT, HAIR, SKIN = (170, 145, 110), (12, 10, 12), (220, 205, 195)
def woman_faces(pos, yaw, t, phase=0.0, run=True, reach=0.0, mask=1.0, scissor=0.0, tilt=0.0, hb=0.0, dark=1.0):
    out = []
    fw = np.array([math.sin(yaw), 0, math.cos(yaw)]); rt = perp(fw)
    def B_(c, size, col, bias=0.0):
        out.extend((q, np.array(col, float) * dark, bias) for q in box_faces(np.array(c, float), size, yaw))
    sw = math.sin(phase * 2 * math.pi) if run else 0.0
    for sd in (-1, 1):
        B_(pos + rt * sd * 0.12 + fw * sd * 0.28 * sw + [0, 0.35, 0], (0.12, 0.7, 0.14), (40, 35, 32))
        B_(pos + rt * sd * 0.12 + fw * (sd * 0.28 * sw + 0.05) + [0, 0.05, 0], (0.13, 0.1, 0.26), (30, 20, 20))     # 赤黒いヒール
    B_(pos + [0, 1.0, 0], (0.5, 0.9, 0.34), COAT)                                         # トレンチコート（長い）
    B_(pos + [0, 1.5, 0], (0.46, 0.35, 0.3), COAT)
    B_(pos + [0, 1.08, 0.0] + fw * 0.17, (0.08, 0.6, 0.02), (130, 105, 80), 0.1)          # ベルト・合わせ目
    head = pos + [0, 1.83, 0] + rt * 0.06 * tilt
    B_(head, (0.22, 0.27, 0.24), SKIN, hb)
    B_(head + [0, 0.1, -0.03], (0.26, 0.12, 0.28), HAIR, hb)
    B_(head - fw * 0.08 + [0, -0.25, 0], (0.3, 0.7, 0.12), HAIR, hb)                    # 腰まで届く長い黒髪
    for sd in (-1, 1): B_(head + rt * sd * 0.13 + [0, -0.15, 0.02], (0.04, 0.45, 0.16), HAIR, hb + 0.2)
    f = head + fw * 0.125
    for sd in (-1, 1): B_(f + rt * sd * 0.05 + [0, 0.04, 0], (0.05, 0.025, 0.01), (10, 8, 10), hb + 0.6)
    if mask > 0.5:
        B_(f + [0, -0.06, 0.01] + fw * 0.0, (0.2, 0.12, 0.02), (235, 235, 232), hb + 0.6)   # 白いマスク
    else:
        B_(f + [0, -0.07, 0], (0.22, 0.03 + 0.05 * (1 - mask), 0.01), (140, 10, 20), hb + 0.6)      # 耳まで裂けた口
        B_(f + [0, -0.065, 0.002], (0.18, 0.012, 0.01), (230, 225, 205), hb + 0.65)
        for sd in (-1, 1): B_(f + rt * sd * 0.1 + [0, -0.04, 0], (0.04, 0.05, 0.01), (120, 10, 20), hb + 0.6)
    for sd in (-1, 1):                                                                     # 腕
        sh = pos + rt * sd * 0.28 + [0, 1.6, 0]
        ang = math.radians(-70 + 130 * reach) + 0.5 * sw * sd * (1 - reach)
        d = fw * math.sin(ang) + np.array([0, -math.cos(ang), 0]); d /= np.linalg.norm(d)
        B_(sh + d * 0.33, (0.1, 0.1, 0.66) if reach > 0.5 else (0.1, 0.66, 0.1), COAT)
        hand = sh + d * 0.7
        B_(hand, (0.08, 0.1, 0.08), SKIN)
        if sd > 0:                                                                          # 大きな裁ちばさみ
            op = 0.35 * (0.5 + 0.5 * math.sin(t * 14)) if scissor > 0 else 0.1
            for bl in (-1, 1):
                tip = hand + d * 0.35 + rt * bl * op * 0.25
                B_((hand + tip) / 2 + [0, 0, 0], (0.03, 0.03, 0.4) if reach > 0.5 else (0.03, 0.4, 0.03), (205, 210, 220), 0.3)
    return out

# ---------------- パス・カメラ ----------------
class Path:
    def __init__(self, pts):
        self.p = [np.asarray(p, float) for p in pts]; self.seg = [np.linalg.norm(b - a) for a, b in zip(self.p, self.p[1:])]
    def at(self, s):
        if s < 0: a, b = self.p[0], self.p[1]; return a + (b - a) / np.linalg.norm(b - a) * s
        for a, b, L in zip(self.p, self.p[1:], self.seg):
            if s <= L: return a + (b - a) * (s / L)
            s -= L
        a, b = self.p[-2], self.p[-1]; return b + (b - a) / np.linalg.norm(b - a) * s
    def yaw(self, s, look=2.0):
        d = self.at(s + look) - self.at(max(0, s - 0.5)); return math.atan2(d[0], d[2])

def run_bob(t, amp=0.08, rate=3.0):
    return amp * abs(math.sin(math.pi * t * rate)), math.radians(2.0) * math.sin(math.pi * t * rate / 2)
def hop(t, events):
    dy, dp = 0.0, 0.0
    for et, kind in events:
        d = t - (et - 0.25)
        if kind in ("jump", "duck") and 0 <= d <= 0.5:
            s = math.sin(math.pi * d / 0.5)
            if kind == "jump": dy += 0.9 * s; dp += math.radians(-7) * s
            else: dy -= 0.85 * s; dp += math.radians(-10) * s
    return dy, dp
def carve(t, events):
    lat, roll, dyaw = 0.0, 0.0, 0.0
    for et, kind in events:
        if kind in ("left", "right"):
            sgn = -1 if kind == "left" else 1
            w = 1.0 if et < 13 or et > 30 else 0.7      # 連続シーンは素早く
            u = (t - (et - w / 2)) / w
            if 0 <= u <= 1:
                lat += sgn * 1.5 * math.sin(math.pi * u) ** 2
                roll += -sgn * math.radians(9) * math.sin(2 * math.pi * u)
                dyaw += sgn * math.radians(15) * math.sin(2 * math.pi * u)
    return lat, roll, dyaw
def tap_env(t): return max(win_env(t, w) for w in TAP_WINDOWS)
WRONG = Path([P0, FORK, FORK + DR * 40])
LEFTP = Path([P0, FORK, FORK + DL * 80])
def lp_y(s): return stair_y(s) if s > OFF else 0.0

LAG_K = ([2.6, 4.5, 11.0, 11.7, 12.6, 13.2, 16.2, 16.8, T_GRAB, T_BREAK, T_BREAK + 0.8, HOLDRUN[1]], [2.8, 6.0, 6.5, 2.2, 4.0, 5.0, 4.5, 2.0, 0.75, 0.9, 5.0, 12.0])
def woman_main(t, z):
    lag = float(np.interp(t, *LAG_K))
    return np.array([0.25 * math.sin(t * 1.7), 0, z - lag]), 0.0, dict(phase=t * 1.8, mask=0.0, reach=float(np.clip((3.0 - lag) / 1.8, 0, 1)), scissor=1.0, tilt=0.4 * math.sin(t * 2))

def camera(t):
    if t < RUN1:   # 振り返ると、体育館の奥にマスクの女。マスクを外すと口が裂けていて、はさみを鳴らして迫る
        z = z_main(t); pos = np.array([0, EYE + 0.02 * math.sin(t * 11), z])
        k = ease((t - 2.15) / 0.4)
        yaw = math.pi * (1 - k)
        u = ease((t - 1.45) / 0.7) ** 1.3
        wz = -9.0 + (z - 0.9 - -9.0) * u
        mask = 1.0 if t < T_MASK[1] - 0.1 else 0.0
        hp = np.array([0, 1.83, wz]); v = hp - pos
        pitch = math.atan2(v[1], math.hypot(v[0], v[2])) * (1 - k)
        sh = 0.05 * ease((t - 1.7) / 0.3) * (1 - k)
        pos = pos + np.array([math.sin(t * 61) * sh, math.sin(t * 53) * sh, 0])
        reach = 0.6 if T_MASK[0] < t < T_MASK[1] else ease((t - 1.7) / 0.3)
        return pos, yaw, pitch, 0.0, [("faces", woman_faces(np.array([0, 0, wz]), 0.0, t, phase=t * 2.4, run=t > 1.45, reach=reach, mask=mask, scissor=float(t > 1.5), tilt=0.5 * (t < 1.45)))]
    if t < T_FORK:
        z = z_main(t); e = tap_env(t)
        by, roll = run_bob(t, 0.08 + 0.03 * e, 3.0 * (1 + BOOST * e)); dy, dp = hop(t, EV1)
        lat, droll, dyaw = carve(t, EV1); roll += droll
        yaw = dyaw
        if GLANCE[0] <= t <= GLANCE[1]:
            u = (t - GLANCE[0]) / (GLANCE[1] - GLANCE[0])
            k = ease(u / 0.3) if u < 0.6 else 1 - ease((u - 0.6) / 0.4)
            yaw = math.radians(165) * k; dp += math.radians(10) * k
        if T_GRAB - 0.35 <= t <= T_BREAK + 0.15:        # 肩をつかまれ、振り返ると裂けた口とはさみ
            k = ease((t - (T_GRAB - 0.35)) / 0.3) * (1 - ease((t - T_BREAK) / 0.15))
            yaw = math.radians(176) * k; dp += math.radians(6) * k
        pos = np.array([lat, EYE + by + dy, z])
        wp, wy, wk = woman_main(t, z)
        return pos, yaw, dp, roll, [("faces", woman_faces(wp, wy, t, hb=0.3 if T_GRAB - 0.4 < t < T_BREAK else 0.0, **wk))]
    if t < T_WRONG:
        u = t - T_FORK; yaw = 0.0
        if 0.5 < u < 1.5: yaw = -1.4 * math.sin(math.pi * (u - 0.5))
        elif 1.6 < u < 2.6: yaw = 1.4 * math.sin(math.pi * (u - 1.6))
        return np.array([0, EYE + 0.04 * math.sin(t * 7), STOP_Z]), yaw, 0.0, 0.0, []
    if t < T_REW: return camera_wrong(t)
    if t < T_CORRECT:
        k = (t - T_REW) / (T_CORRECT - T_REW)
        tl = T_DEAD - (T_DEAD - T_WRONG + 0.01) * ease(k)
        if tl <= T_WRONG + 0.02: return np.array([0, EYE, STOP_Z]), 0.0, 0.0, 0.0, []
        return camera_wrong(tl)
    return camera_correct(t)

def camera_wrong(t):
    s = s_wrong(t); moving = t < T_ARRW
    by, roll = run_bob(t, 0.08 if s < OFF + BR - 1 else 0.03, 3.0 if s < OFF + BR - 1 else 1.6)
    pos = WRONG.at(s) + [0, EYE + by, 0]
    yaw = WRONG.yaw(s); pitch = 0.0
    kd = math.sin(math.pi * min(1, max(0, (t - T_DCLOSE[0]) / (T_DCLOSE[1] - T_DCLOSE[0]))))
    yaw += math.pi * 0.95 * kd                                       # 振り返って扉を閉める
    v = SPEAKER - pos
    ks = math.sin(math.pi * min(1, max(0, (t - T_LOOKS[0]) / (T_LOOKS[1] - T_LOOKS[0]))))
    sy = math.atan2(v[0], v[2]); spt = math.atan2(v[1], math.hypot(v[0], v[2]))
    dyaw = (sy - yaw + math.pi) % (2 * math.pi) - math.pi
    yaw += dyaw * ks; pitch += spt * ks
    kt = ease((t - T_TURNW[0]) / (T_TURNW[1] - T_TURNW[0]))
    yaw += math.pi * kt
    figs = []
    door_k = ease((t - T_DCLOSE[0] - 0.1) / 0.3)
    figs.append(("faces", [(q, np.array((120, 100, 80), float), 0.0) for q in box_faces(np.array([XB + 0.05, 1.1, FZ - 0.6 + 0.6 * door_k]), (0.06, 2.2, 1.2 * door_k + 0.01))]))
    if t > T_TURNW[0] + 0.1:                                         # 背後に女（マスクなし）
        lunge = min(1.0, max(0.0, (t - (T_LUNGE - LUNGE_DUR)) / LUNGE_DUR))
        fw = np.array([math.sin(YAW_R), 0, math.cos(YAW_R)])
        wp = pos - fw * (1.0 - 0.55 * lunge) + np.array([0, -EYE - 0.25, 0])
        figs.append(("faces", woman_faces(wp, YAW_R, t, run=False, reach=1.0, mask=0.0, scissor=1.0, tilt=0.5, hb=0.5)))
    if t > T_ERUPT:
        sh = 0.07 * ease((t - T_ERUPT) / 0.2); pos = pos + np.array([math.sin(t * 83) * sh, math.sin(t * 71) * sh, 0])
    return pos, yaw, pitch, roll if moving else 0.0, figs

def camera_correct(t):
    e = tap_env(t); s = s_correct(t)
    moving = not (T_ARRL - 0.05 < t < T_OUTL[1] or T_ARRD - 0.05 < t < T_DOPEN or t > T_ARRC)
    by, roll = run_bob(t, 0.08 if moving else 0.008, 3.0); dy, dp = hop(t, EV2)
    pos = LEFTP.at(s) + [0, EYE + by + dy + lp_y(s), 0]
    yaw = LEFTP.yaw(s); pitch = dp + (math.radians(12) if S_ST0 - 1 < s < S_ST1 else 0.0)
    figs = []
    # ロッカーに入る → すき間から外を見る → 出る
    kin = ease((t - T_INL[0]) / (T_INL[1] - T_INL[0])) * (1 - ease((t - T_OUTL[0]) / (T_OUTL[1] - T_OUTL[0])))
    if kin > 0:
        pos = pos + perp(DL) * (LOCKER_LAT * kin)
        yaw += math.pi / 2 * kin                                  # ロッカーの中から廊下の方を向く
        if T_INL[1] - 0.1 < t < T_OUTL[0] + 0.1:                     # すき間（スリット）越しの視界
            fw = np.array([math.sin(yaw), 0, math.cos(yaw)]); rt = perp(fw)
            sl = []
            for k in range(-6, 7):
                if k % 2 == 0: continue
                c = pos + fw * 0.25 + np.array([0, 0.03 * k, 0])
                sl += [(q, np.array((28, 34, 40), float), 2.0) for q in box_faces(c, (1.2, 0.028, 0.01), yaw)]
            for yy in (0.25, -0.25):
                c = pos + fw * 0.26 + np.array([0, yy, 0])
                sl += [(q, np.array((50, 62, 72), float), 2.0) for q in box_faces(c, (1.2, 0.3, 0.01), yaw)]
            figs.append(("faces", sl))
    if T_PASSK[0] - 0.4 < t < T_PASSK[1] + 0.4:                   # 女がすき間の向こうをゆっくり通り過ぎる
        u = (t - T_PASSK[0]) / (T_PASSK[1] - T_PASSK[0])
        ws = S_LOCK - 3.0 + 6.0 * u
        stop = 0.35 < u < 0.6                                       # 一瞬、目の前で立ち止まる
        if stop: ws = S_LOCK - 3.0 + 6.0 * 0.35
        wp = lp(ws, 0.6, 0.0)
        figs.append(("faces", woman_faces(wp, YAW_L + (math.pi / 2 * 0.8 if stop else 0.0), t, phase=t * 0.9, run=not stop, mask=0.0, scissor=1.0, tilt=0.6 * stop)))
    # 屋上の扉：連打でこじ開ける
    dk = ease((t - T_DOPEN) / 0.14)
    if t > T_CORRECT + 3:
        hinge = lp(S_RDOOR, -0.6, ST_H + 1.15)
        ang = math.radians(115) * dk
        c = hinge + DL * math.sin(ang) * 0.6 + perp(DL) * math.cos(ang) * 0.6
        figs.append(("faces", [(q, np.array((125, 130, 125), float), 0.2) for q in box_faces(c, (1.2, 2.3, 0.08), YAW_L - ang)]))
    if TAPD[0] - 0.2 < t < T_DOPEN + 0.2:                          # 扉を押す両手（ガタガタ）
        fw = np.array([math.sin(yaw), 0, math.cos(yaw)])
        jit = 0.03 * math.sin(t * 50)
        for sd in (-1, 1): figs.append(("faces", [(q, np.array((225, 200, 180), float), 0.4) for q in box_faces(pos + fw * (0.45 + jit) + perp(fw) * sd * 0.25 + [0, -0.3, 0], (0.12, 0.16, 0.08), yaw)]))
    # 結末：扉の向こうに女が立っている
    if t > T_DOPEN + 0.03:
        base = lp(S_RDOOR + 0.6, 0.1, ST_H)
        u = ease((t - T_LUNGEF) / LUNGEF_DUR)
        fwc = np.array([math.sin(yaw), 0, math.cos(yaw)])
        target = pos + fwc * 0.42 - np.array([0, 1.83, 0])
        wp = base + (target - base) * u
        up = t > T_HEADUP
        f = woman_faces(wp, YAW_R, t, run=False, reach=u, mask=0.0 if up else 1.0, scissor=1.0 if up else 0.0,
                        tilt=(0.7 * math.sin(t * 40) * 0.3 + 0.7) if up else -0.9, hb=0.5)
        figs.append(("faces", f))
        if up:                                                   # 見た瞬間のゆれ
            sh = 0.05 * ease((t - T_HEADUP) / 0.1)
            pos = pos + np.array([math.sin(t * 83) * sh, math.sin(t * 71) * sh, 0])
        kf = ease((t - T_FALL) / 0.6)                              # 後ろへ倒れて階段を転げ落ちる
        if kf > 0:
            pos = pos - fwc * 1.6 * kf - np.array([0, 1.2 * kf, 0])
            pitch += math.radians(70) * kf; roll = math.radians(35) * kf; moving = True
    return pos, yaw, pitch, roll if moving else 0.0, figs

# ---------------- レンダラー ----------------
def to_view(P, pos, yaw, pitch, roll):
    v = P - pos; cy, sy = math.cos(yaw), math.sin(yaw)
    x = v[..., 0] * cy - v[..., 2] * sy; z = v[..., 0] * sy + v[..., 2] * cy; y = v[..., 1]
    cp, sp = math.cos(pitch), math.sin(pitch); y2 = y * cp - z * sp; z2 = y * sp + z * cp
    cr, sr = math.cos(roll), math.sin(roll)
    return np.stack([x * cr - y2 * sr, x * sr + y2 * cr, z2], -1)
NEAR = 0.05
def clip_poly(poly):
    out = []
    for i in range(len(poly)):
        a, b = poly[i], poly[(i + 1) % len(poly)]; ia, ib = a[2] >= NEAR, b[2] >= NEAR
        if ia: out.append(a)
        if ia != ib: out.append(a + (b - a) * ((NEAR - a[2]) / (b[2] - a[2])))
    return out
def shade(C, N, dist, fog_col):
    b = 0.5 + 0.5 * np.clip(np.abs(N @ LIGHT), 0, 1)
    fog = np.clip(dist / FAR, 0, 1)[:, None] ** 1.1
    glow = (C.max(1) > 225)[:, None]
    col = C * b[:, None] * (1 - fog) + fog_col * fog
    return np.where(glow, C * (1 - fog * 0.5) + fog_col * fog * 0.5, col)
def draw_layer(draw, V, C, N, cam, f, fog_col, B=None):
    pos, yaw, pitch, roll = cam
    if len(V) == 0: return
    if B is None: B = np.zeros(len(V))
    dist = np.linalg.norm(V.mean(1) - pos, axis=1); keep = dist < FAR + 20
    V, C, N, dist, B = V[keep], C[keep], N[keep], dist[keep], B[keep]
    VV = to_view(V, pos, yaw, pitch, roll); keep = VV[..., 2].max(1) > NEAR
    VV, C, N, dist, B = VV[keep], C[keep], N[keep], dist[keep], B[keep]
    cols = shade(C, N, dist, fog_col)
    for i in np.argsort(-(VV[..., 2].mean(1) - B)):
        poly = VV[i]
        if poly[:, 2].min() < NEAR:
            poly = clip_poly(list(poly))
            if len(poly) < 3: continue
            poly = np.array(poly)
        sx = RW / 2 + f * poly[:, 0] / poly[:, 2]; sy = RH / 2 - f * poly[:, 1] / poly[:, 2]
        if sx.max() < 0 or sx.min() > RW or sy.max() < 0 or sy.min() > RH: continue
        draw.polygon(list(zip(sx, sy)), fill=tuple(int(max(0, min(255, c))) for c in cols[i]))

def flicker(t):
    r = np.random.default_rng(int(t * 12))
    return 0.55 if r.uniform() < 0.1 else 1.0

def render3d(t):
    pos, yaw, pitch, roll, figs = camera(t)
    if t < T_FORK or (T_CORRECT <= t < T_ARRC and not (T_INL[0] < t < T_OUTL[1])):
        pos = pos + np.array([math.sin(t * 37) * 0.015, math.sin(t * 41) * 0.015, 0])
    f = F0 * (1 - 0.09 * tap_env(t))
    roof = t >= T_CORRECT and t > T_DOPEN - 0.05
    power = flicker(t) * (0.6 if (T_INL[1] < t < T_OUTL[0] and t >= T_CORRECT) else 1.0)
    fog_col = FOG if not roof else np.array([24, 30, 48])
    img = Image.new("RGB", (RW, RH), (0, 0, 0)); d0 = ImageDraw.Draw(img)
    for y in range(RH):
        k = y / RH
        c = (int(20 + 18 * k), int(26 + 18 * k), int(48 + 30 * k)) if roof else (int(fog_col[0]), int(fog_col[1]), int(fog_col[2]))
        d0.line([(0, y), (RW, y)], fill=c)
    if roof:                                            # 月
        mx, my = RW * 0.7, RH * 0.18
        d0.ellipse([mx - 26, my - 26, mx + 26, my + 26], fill=(235, 235, 220))
    d = ImageDraw.Draw(img); cam = (pos, yaw, pitch, roll)
    draw_layer(d, STATIC[1][0], STATIC[1][1] * power, STATIC[1][2], cam, f, fog_col)
    V3, C3, N3 = STATIC[3]; C3 = C3 * power
    mf = [q for fg in figs for q in fg[1]]
    B3 = np.zeros(len(V3))
    if mf:
        MV = np.array([np.array(e[0], float) for e in mf]); MC = np.array([e[1] for e in mf], float) * (0.6 + 0.4 * power)
        MB = np.array([e[2] if len(e) > 2 else 0.0 for e in mf])
        B3 = np.concatenate([B3, MB])
        n = np.cross(MV[:, 1] - MV[:, 0], MV[:, 2] - MV[:, 0]); nn = np.linalg.norm(n, axis=1); nn[nn == 0] = 1
        V3, C3, N3 = np.concatenate([V3, MV]), np.concatenate([C3, MC]), np.concatenate([N3, n / nn[:, None]])
    draw_layer(d, V3, C3, N3, cam, f, fog_col, B3)
    return img

def summary():
    return (f"尺 {DUR:.2f}s / 体育館→廊下 {Z_GYM:.1f}m / 振り返る {GLANCE[0]:.2f} / 一気に {RUSH_T:.2f} / つかまれる {T_GRAB:.2f} 振りほどく {T_BREAK:.2f}"
            f" / 分かれ道 {T_FORK:.2f} / 右へ {T_WRONG:.2f} / 放送室 {T_ARRW:.2f} スピーカー {T_SPK:.2f} 振り向く {T_TURNW[0]:.2f} 顔 {T_ERUPT:.2f} / DEAD {T_DEAD:.2f}"
            f" / 巻き戻し {T_REW:.2f} / 左へ {T_CORRECT:.2f} / ロッカー {T_ARRL:.2f} 長押し {HOLD[0]:.2f}-{HOLD[1]:.2f} / 屋上の扉 {T_ARRD:.2f} 連打 {TAPD[0]:.2f}-{TAPD[1]:.2f}"
            f" / 長押し加速 {HOLDRUN[0]:.2f}-{HOLDRUN[1]:.2f} / ハードル {', '.join(f'{h:.2f}' for h in HURDLES)} / 扉が開く {T_DOPEN:.2f} / 顔を上げる {T_HEADUP:.2f} / 飛びかかる {T_LUNGEF:.2f} / 暗転 {T_FAIL:.2f}")

def vhs(img, t):
    a = np.asarray(img).astype(np.int16); sh = int(10 + 8 * math.sin(t * 50))
    a[..., 0] = np.roll(a[..., 0], sh, axis=1); a[..., 2] = np.roll(a[..., 2], -sh, axis=1)
    noise = np.random.default_rng(int(t * 1000)).integers(-25, 25, a.shape[:2])[..., None]
    return Image.fromarray(np.clip(a * 0.9 + noise, 0, 255).astype(np.uint8))

if __name__ == "__main__" and len(sys.argv) > 1:
    if sys.argv[1] == "--clean":
        out, t0, t1 = sys.argv[2], float(sys.argv[3]), float(sys.argv[4])
        p = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", "720x1280", "-r", "30", "-i", "-",
                              "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-pix_fmt", "yuv420p", out], stdin=subprocess.PIPE)
        for i in range(int(round((t1 - t0) * 30))): p.stdin.write(render3d(t0 + i / 30).resize((720, 1280), Image.BILINEAR).tobytes())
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
