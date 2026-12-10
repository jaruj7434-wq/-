"""逃走POV：3Dブロックアウト v2（動き・カメラワーク確認用）

v1からの変更：
- 障害物のない区間は「タップして早くして！」。ガイドバーはジャンプ・しゃがみの前後だけ表示。速度はほんの少し上がる（+13%）
- 走り出し直後に約3秒のタップ区間を追加
- 位置は速度を積分して計算（加速しても障害物とガイドのタイミングはずれない）
使い方: python3 blockout3d_v2.py <出力mp4> [確認したい秒 ...]
"""
import math, subprocess, sys, wave
import numpy as np
from PIL import Image, ImageDraw, ImageFont

# ---------------- 基本設定 ----------------
RW, RH = 540, 960
W, H, FPS = 1080, 1920, 30
FOV_H = math.radians(68)
F0 = (RW / 2) / math.tan(FOV_H / 2)
EYE = 1.6
SKY = np.array([150, 140, 165], float)
LIGHT = np.array([0.4, 0.8, -0.35]); LIGHT /= np.linalg.norm(LIGHT)
FAR = 130.0
SHOW_DEBUG = True           # Falseで本番用（カット名・秒数・注記を出さない）

BPM = 80; BEAT = 60 / BPM; PERIOD = BEAT * 2
SPEED, STAIR_SPEED = 6.0, 4.0
BOOST = 0.13                       # タップ中の加速（+13%）

RUN1 = 3.0                         # 走り出し
TAP1 = (RUN1 + 0.3, RUN1 + PERIOD * 2)                     # 3.3〜6.0 タップで加速
EV1 = [(RUN1 + PERIOD * 3.5, "duck"), (RUN1 + PERIOD * 5.0, "jump"),
       (RUN1 + PERIOD * 6.5, "duck"), (RUN1 + PERIOD * 7.0, "jump")]   # 8.25 10.5 12.75 13.5
T_FORK = EV1[-1][0] + 1.5          # 15.0 分かれ道で停止
T_LEFT = T_FORK + 3.5              # 18.5 左へ
TAPL = (T_LEFT + 0.5, T_LEFT + 2.3)
T_RIGHT_GAP = 2.0                  # 巻き戻しの長さ
YAW_L, YAW_R = math.radians(-55), math.radians(55)
DL = np.array([math.sin(YAW_L), 0, math.cos(YAW_L)])
DR = np.array([math.sin(YAW_R), 0, math.cos(YAW_R)])
def perp(d): return np.array([d[2], 0, -d[0]])


def ease(x): x = min(1, max(0, x)); return x * x * (3 - 2 * x)
def win_env(t, w, edge=0.3):
    """タップ区間の強さ（0〜1、前後0.3秒でなめらかに）"""
    if w is None or t < w[0] - edge or t > w[1] + edge: return 0.0
    return min(ease((t - w[0] + edge) / edge), ease((w[1] + edge - t) / edge))


def simulate(t0, t1, vfunc, s0=0.0, dt=1 / 240):
    ts = np.arange(t0, t1 + dt, dt); ss = np.zeros(len(ts)); s = s0
    for i, t in enumerate(ts):
        ss[i] = s; s += vfunc(t, s) * dt
    return ts, ss


# ---- 本道の速度 → 位置 ----
def v_main(t, s):
    if t < 2.2: return 0.0
    if t < RUN1: return 0.6
    v = 0.6 + (SPEED - 0.6) * ease((t - RUN1) / 0.4)
    v *= 1 + BOOST * win_env(t, TAP1)
    last = EV1[-1][0]
    if t > last: v *= max(0.0, 1 - (t - last) / (T_FORK - last))
    return v
MAIN_T, MAIN_S = simulate(0, T_FORK + 0.1, v_main)
def z_main(t): return float(np.interp(t, MAIN_T, MAIN_S))
STOP_Z = z_main(T_FORK)
P0 = np.array([0, 0, STOP_Z])
FORK = P0 + np.array([0, 0, 4.5])
OFF = 4.5

# ---------------- メッシュ ----------------
LAYERS = {0: [], 1: [], 2: [], 3: []}
def add_face(layer, pts, col):
    pts = [np.asarray(p, float) for p in pts]
    if len(pts) == 3: pts.append(pts[2])
    LAYERS[layer].append((np.array(pts), np.array(col, float)))

def box_faces(c, size, yaw=0.0):
    cx, cy, cz = c; sx, sy, sz = (s / 2 for s in size)
    ca, sa = math.cos(yaw), math.sin(yaw)
    def P(x, y, z): return (cx + x * ca + z * sa, cy + y, cz - x * sa + z * ca)
    v = [P(x, y, z) for x in (-sx, sx) for y in (-sy, sy) for z in (-sz, sz)]
    return [[v[i] for i in q] for q in [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]]

def box(layer, c, size, col, yaw=0.0):
    for q in box_faces(c, size, yaw): add_face(layer, q, col)

def cone(layer, base, r, h, col, n=6):
    bx, by, bz = base
    ring = [(bx + r * math.cos(2 * math.pi * i / n), by, bz + r * math.sin(2 * math.pi * i / n)) for i in range(n)]
    for i in range(n): add_face(layer, [ring[i], ring[(i + 1) % n], (bx, by + h, bz)], col)

def icosphere(r):
    t = (1 + 5 ** 0.5) / 2
    v = np.array([(-1, t, 0), (1, t, 0), (-1, -t, 0), (1, -t, 0), (0, -1, t), (0, 1, t), (0, -1, -t), (0, 1, -t),
                  (t, 0, -1), (t, 0, 1), (-t, 0, -1), (-t, 0, 1)], float)
    v = v / np.linalg.norm(v, axis=1)[:, None] * r
    f = [(0, 11, 5), (0, 5, 1), (0, 1, 7), (0, 7, 10), (0, 10, 11), (1, 5, 9), (5, 11, 4), (11, 10, 2), (10, 7, 6), (7, 1, 8),
         (3, 9, 4), (3, 4, 2), (3, 2, 6), (3, 6, 8), (3, 8, 9), (4, 9, 5), (2, 4, 11), (6, 2, 10), (8, 6, 7), (9, 8, 1)]
    return v, f
ICO_V, ICO_F = icosphere(1.0)
rng = np.random.default_rng(7)
ICO_C = [np.array([95, 90, 85]) + rng.integers(-18, 18) for _ in ICO_F]

def local(origin, d, s, lat=0.0, y=0.0): return origin + d * s + perp(d) * lat + np.array([0, y, 0])
def in_gap(p):
    rel = p - FORK; s = rel @ DL; lat = rel @ perp(DL)
    return 10 < s < 30 and abs(lat) < 25

add_face(0, [(-200, -40, -100), (200, -40, -100), (200, -40, 300), (-200, -40, 300)], (35, 35, 45))
for s in (10, 30):
    a = local(FORK, DL, s, -25); b = local(FORK, DL, s, 25)
    add_face(0, [a, b, b + [0, -40, 0], a + [0, -40, 0]], (90, 80, 70))
TS = 5.0
for x in np.arange(-80, 80, TS):
    for z in np.arange(-70, FORK[2] + 75, TS):
        if in_gap(np.array([x + TS / 2, 0, z + TS / 2])): continue
        g = 70 + int(((x + z) / TS) % 2) * 8
        add_face(1, [(x, 0, z), (x + TS, 0, z), (x + TS, 0, z + TS), (x, 0, z + TS)], (g - 15, g + 10, g - 25))

def ribbon(a, b, w, col):
    d = (b - a); d = d / np.linalg.norm(d); p = perp(d) * w / 2
    add_face(2, [a - p + [0, .02, 0], a + p + [0, .02, 0], b + p + [0, .02, 0], b - p + [0, .02, 0]], col)
PATH_COL = (120, 100, 75)
for z in np.arange(-40, FORK[2], 4): ribbon(np.array([0, 0, z]), np.array([0, 0, min(z + 4, FORK[2])]), 3.0, PATH_COL)
for s in range(0, 10, 2): ribbon(local(FORK, DL, s), local(FORK, DL, s + 2), 2.4, PATH_COL)
for s in range(30, 50, 4): ribbon(local(FORK, DL, s), local(FORK, DL, s + 4), 2.4, PATH_COL)

for i in range(90):
    z = rng.uniform(-60, FORK[2] - 4); side = rng.choice([-1, 1])
    cone(3, (side * rng.uniform(4, 30), 0, z), rng.uniform(1.2, 2.0), rng.uniform(7, 12), (30, 60, 40))
for t, kind in EV1:
    z = z_main(t)
    if kind == "duck":
        box(3, (0, 1.45, z), (9, 0.45, 0.45), (110, 70, 40))
        for k in (-3, 3): box(3, (k, 0.7, z), (0.3, 1.4, 0.3), (90, 60, 35))
    else:
        box(3, (0, 0.35, z), (1.6, 0.7, 0.9), (120, 115, 110))

def torii(c, d, sc=1.0, col=(200, 50, 40)):
    p = perp(d); yaw = math.atan2(d[0], d[2])
    for k in (-1.6, 1.6): box(3, c + p * k * sc + [0, 2.2 * sc, 0], (0.35 * sc, 4.4 * sc, 0.35 * sc), col, yaw=yaw)
    box(3, c + [0, 4.5 * sc, 0], (4.8 * sc, 0.35 * sc, 0.4 * sc), col, yaw=yaw)
    box(3, c + [0, 3.7 * sc, 0], (4.0 * sc, 0.2 * sc, 0.25 * sc), col, yaw=yaw)
torii(np.array([0, 0, STOP_Z - 6.5]), np.array([0, 0, 1.0]), 1.1)
box(3, FORK + [0, 0.8, 2.5], (0.2, 1.6, 0.2), (150, 120, 80))
box(3, FORK + [-0.5, 1.4, 2.5], (1.0, 0.3, 0.08), (220, 210, 190), yaw=0.3)
box(3, FORK + [0.5, 1.4, 2.5], (1.0, 0.3, 0.08), (220, 210, 190), yaw=-0.3)

PLANKS = [10 + i * 0.4 for i in range(50)]
for k in (-0.8, 0.8):
    for s in np.arange(10, 30, 2): box(3, local(FORK, DL, s, k, 1.0) + DL * 1.0, (0.05, 0.05, 2.0), (160, 140, 100), yaw=YAW_L)
for i in range(10):
    cone(3, local(FORK, DL, 35 + i * 2, rng.choice([-1, 1]) * rng.uniform(3, 12)), 1.5, 9, (30, 60, 40))

# ---- 左右ルートの速度 → 位置 ----
BREAK_S = OFF + 18.0
def v_left(t, s):
    return SPEED * ease((t - T_LEFT) / 0.6) * (1 + BOOST * win_env(t, TAPL))
LEFT_T, LEFT_S = simulate(T_LEFT, T_LEFT + 8, v_left)
T_BREAK = float(LEFT_T[np.argmax(LEFT_S >= BREAK_S)])
T_DEAD = T_BREAK + 1.1
T_REW = T_DEAD + 1.4
T_RIGHT = T_REW + T_RIGHT_GAP
RUN2 = T_RIGHT
TAPR = (RUN2 + 0.5, RUN2 + PERIOD * 1.5)
EV2 = [(RUN2 + PERIOD * 3.0, "jump"), (RUN2 + PERIOD * 4.5, "duck")]
# ---- 右ルートの終点：巨大な門 ----
GATE = 56.0                       # 分かれ道からの距離（門の位置）
GATE_W, GATE_H = 6.0, 9.0         # 開口部（岩の直径6mとほぼ同じ）
BTN_S, BTN_LAT = GATE + 6.5, 3.2  # 内側のボタン
S_IN = OFF + GATE + 3.0           # ここで走るのをやめる（門の内側）
def v_right(t, s):
    if s >= S_IN: return 0.0
    return SPEED * ease((t - T_RIGHT) / 0.6) * (1 + BOOST * win_env(t, TAPR) + BOOST * (t > EV2[-1][0] + 0.6))
RIGHT_T, RIGHT_S = simulate(T_RIGHT, T_RIGHT + 25, v_right)
T_IN = float(RIGHT_T[np.argmax(RIGHT_S >= S_IN - 1e-6)])
V_IN = SPEED * (1 + BOOST)
TAPS = (EV2[-1][0] + 0.6, T_IN - 0.5)            # 門まで：タップで加速
T_LOOKBTN = T_IN + 0.6                            # ボタンの方を向き終わる
T_PRESS = T_IN + 1.5                              # ボタンを押す
T_TURN = (T_PRESS + 0.35, T_PRESS + 1.25)         # 門の方へ振り返る
T_CLOSE0 = T_PRESS + 0.3                          # 扉が閉まり始める
T_CLOSE = T_CLOSE0 + 4.6                          # 扉が閉まり切る
T_IMPACT = T_CLOSE + 0.25                         # 岩が扉に激突
TAPC = (T_TURN[1] + 0.2, T_CLOSE - 0.4)          # 閉まるまで：タップで応援
T_SURV = T_IMPACT + 1.0
DUR = T_SURV + 4.0
def s_left(t): return float(np.interp(t, LEFT_T, LEFT_S))
def s_right(t): return float(np.interp(t, RIGHT_T, RIGHT_S))
TAP_WINDOWS = [TAP1, TAPL, TAPR, TAPS, TAPC]

for i in range(170):
    s = rng.uniform(4, GATE - 4); lat = rng.choice([-1, 1]) * rng.uniform(2.2, 14)
    box(3, local(FORK, DR, s, lat, 6.0), (0.18, 12, 0.18), (90, 150, 70), yaw=YAW_R)
for s in range(0, int(GATE + 14), 3): ribbon(local(FORK, DR, s), local(FORK, DR, s + 3), 2.4 if s < GATE else 7.0, PATH_COL if s < GATE else (130, 125, 115))
for t, kind in EV2:
    s = s_right(t) - OFF
    if kind == "duck": box(3, local(FORK, DR, s, 0, 1.45), (6, 0.35, 0.35), (100, 160, 80), yaw=YAW_R)
    else: box(3, local(FORK, DR, s, 0, 0.35), (1.6, 0.7, 0.9), (120, 115, 110), yaw=YAW_R)
# 門の壁（開口部の左右）と上部、屋根
WALL_COL, ROOF_COL = (120, 105, 95), (55, 50, 55)
for side in (-1, 1):
    lat_c = side * (GATE_W / 2 + 13.5)
    box(3, local(FORK, DR, GATE, lat_c, 6.0), (27, 12, 2.4), WALL_COL, yaw=YAW_R)
    box(3, local(FORK, DR, GATE, side * (GATE_W / 2 + 0.7), 6.5), (1.4, 13, 3.0), (140, 70, 50), yaw=YAW_R)   # 太い柱
box(3, local(FORK, DR, GATE, 0, (GATE_H + 12) / 2 + 0.5), (GATE_W, 12 - GATE_H + 1, 2.4), WALL_COL, yaw=YAW_R)
box(3, local(FORK, DR, GATE, 0, 13.0), (16, 1.0, 5.0), ROOF_COL, yaw=YAW_R)
box(3, local(FORK, DR, GATE, 0, 14.0), (12, 1.0, 3.5), ROOF_COL, yaw=YAW_R)
# 内側のボタン台
box(3, local(FORK, DR, BTN_S, BTN_LAT, 0.55), (0.9, 1.1, 0.9), (150, 150, 150), yaw=YAW_R)

STATIC = {}
for k, faces in LAYERS.items():
    V = np.array([f[0] for f in faces]); C = np.array([f[1] for f in faces])
    n = np.cross(V[:, 1] - V[:, 0], V[:, 2] - V[:, 0]); nn = np.linalg.norm(n, axis=1); nn[nn == 0] = 1
    STATIC[k] = (V, C, n / nn[:, None])

# ---------------- カメラ ----------------
class Path:
    def __init__(self, pts):
        self.p = [np.asarray(p, float) for p in pts]
        self.seg = [np.linalg.norm(b - a) for a, b in zip(self.p, self.p[1:])]
    def at(self, s):
        if s < 0:
            a, b = self.p[0], self.p[1]; return a + (b - a) / np.linalg.norm(b - a) * s
        for a, b, L in zip(self.p, self.p[1:], self.seg):
            if s <= L: return a + (b - a) * (s / L)
            s -= L
        a, b = self.p[-2], self.p[-1]; return b + (b - a) / np.linalg.norm(b - a) * s
    def yaw(self, s, look=4.0):
        d = self.at(s + look) - self.at(max(0, s - 0.5)); return math.atan2(d[0], d[2])
LEFT = Path([P0, FORK, FORK + DL * 60])
RIGHT = Path([P0, FORK, FORK + DR * 80])


def hop(t, events):
    dy, dp = 0.0, 0.0
    for et, kind in events:
        d = t - (et - 0.3)
        if 0 <= d <= 0.6:
            s = math.sin(math.pi * d / 0.6)
            if kind == "jump": dy += 1.0 * s; dp += math.radians(-6) * s
            else: dy -= 0.85 * s; dp += math.radians(-10) * s
    return dy, dp

def run_bob(t, amp=0.07, rate=2.6):
    return amp * abs(math.sin(math.pi * t * rate)), math.radians(1.6) * math.sin(math.pi * t * rate / 2)

def tap_env(t): return max(win_env(t, w) for w in TAP_WINDOWS)


def camera(t):
    if t < RUN1:
        pos = np.array([0, EYE + 0.03 * math.sin(t * 13), z_main(t)])
        yaw = math.pi * (1 - ease((t - 1.7) / 0.5))
        return pos, yaw, math.radians(4), math.radians(3) * math.sin(t * 9) * (t < 2.2), np.array([0, 3, -30 + 7 * t]), None
    if t < T_FORK:
        z = z_main(t)
        e = tap_env(t)
        by, roll = run_bob(t, (0.07 + 0.03 * e) * (1 if t < EV1[-1][0] + 0.5 else 0.4), 2.6 * (1 + BOOST * e))
        dy, dp = hop(t, EV1)
        return np.array([0, EYE + by + dy, z]), 0.0, dp, roll, np.array([0, 3, z - 14 - 2 * e]), None
    if t < T_LEFT:
        u = t - T_FORK; yaw = 0.0
        if 0.5 < u < 1.5: yaw = YAW_L * 0.7 * math.sin(math.pi * (u - 0.5))
        elif 1.6 < u < 2.6: yaw = YAW_R * 0.7 * math.sin(math.pi * (u - 1.6))
        return np.array([0, EYE + 0.04 * math.sin(t * 6), STOP_Z]), yaw, 0.0, 0.0, np.array([0, 3, STOP_Z - 16 + u]), None
    if t < T_REW: return camera_left(t)
    if t < T_RIGHT:
        k = (t - T_REW) / (T_RIGHT - T_REW)
        tl = T_DEAD - (T_DEAD - T_LEFT + 0.01) * ease(k)
        if tl <= T_LEFT + 0.02: return np.array([0, EYE, STOP_Z]), 0.0, 0.0, 0.0, None, None
        return camera_left(tl)
    return camera_right(t)


def camera_left(t):
    if t < T_BREAK:
        s = s_left(t); e = tap_env(t)
        by, roll = run_bob(t, 0.07 + 0.03 * e, 2.6 * (1 + BOOST * e))
        pitch = math.radians(-8) if s > OFF + 10 else 0.0
        return LEFT.at(s) + [0, EYE + by, 0], LEFT.yaw(s), pitch, roll, None, None
    tb = t - T_BREAK; sb = s_left(T_BREAK)
    pos = LEFT.at(sb + 2.0 * tb) + [0, EYE - 0.5 * 9.8 * tb * tb, 0]
    yaw = LEFT.yaw(sb) + math.radians(25) * tb
    return pos, yaw, math.radians(-8) - math.radians(70) * ease(tb / 0.8), math.radians(140) * ease(tb / 1.1), None, tb


def rock_lag(t):
    """タップで加速すると岩との差が開く"""
    return 13 + 17 * ease((t - TAPS[0]) / (TAPS[1] - TAPS[0]))

RS_IN = S_IN - rock_lag(T_IN)
RS_HIT = OFF + GATE - 1.2 - 3.0           # 扉の外側に当たる位置（岩の半径3m）
def rock_s_right(t):
    if t <= T_IN: return s_right(t) - rock_lag(t)
    if t <= T_IMPACT: return RS_IN + (RS_HIT - RS_IN) * (t - T_IN) / (T_IMPACT - T_IN)
    return RS_HIT - 0.6 * math.sin(min(1, (t - T_IMPACT) / 0.5) * math.pi / 2)   # 跳ね返って止まる

def door_angle(t):
    """扉の開き具合（90°=全開、0°=閉）"""
    if t <= T_CLOSE0: return math.radians(90)
    u = min(1.0, (t - T_CLOSE0) / (T_CLOSE - T_CLOSE0))
    return math.radians(90) * (1 - u ** 1.5)

BTN_POS = local(FORK, DR, BTN_S, BTN_LAT, 1.15)

def camera_right(t):
    e = tap_env(t)
    if t <= T_IN:
        s = s_right(t)
        by, roll = run_bob(t, 0.07 + 0.03 * e, 2.6 * (1 + BOOST * e))
        dy, dp = hop(t, EV2)
        pos = RIGHT.at(s) + [0, EYE + by + dy, 0]
        yaw = RIGHT.yaw(s, look=3.0); pitch = dp
    else:
        u = t - T_IN
        s = S_IN + V_IN * (u - u * u / 1.2) if u < 0.6 else S_IN + V_IN * 0.3
        s += 2.5 * ease((t - T_TURN[0]) / (T_TURN[1] - T_TURN[0]))          # 振り返りながら少し下がる
        s += 4.5 * ease((t - T_TURN[1]) / (T_CLOSE - T_TURN[1]))            # 扉を見ながらじりじり後ずさり
        pos = RIGHT.at(s) + [0, EYE, 0]
        # ボタンを押す瞬間に少し前へ
        push = math.sin(math.pi * min(1, max(0, (t - T_PRESS + 0.15) / 0.3)))
        dvec = BTN_POS - pos; yaw_b = math.atan2(dvec[0], dvec[2])
        pitch_b = math.atan2(dvec[1], math.hypot(dvec[0], dvec[2]))
        pos = pos + np.array([math.sin(yaw_b), 0, math.cos(yaw_b)]) * 0.35 * push
        k1 = ease((t - T_IN) / (T_LOOKBTN - T_IN)); k2 = ease((t - T_TURN[0]) / (T_TURN[1] - T_TURN[0]))
        yaw = YAW_R + (yaw_b - YAW_R) * k1
        yaw = yaw + ((YAW_R + math.pi) - yaw) * k2
        pitch = pitch_b * k1 * (1 - k2) + math.radians(4) * k2
        roll = 0.0
        # 扉が閉まる間、岩が近づくほど揺れる／激突で大きく揺れる
        near = max(0.0, min(1.0, (t - T_CLOSE0) / (T_IMPACT - T_CLOSE0)))
        amp = 0.015 + 0.05 * near ** 2
        if t > T_IMPACT: amp = 0.35 * math.exp(-(t - T_IMPACT) * 5) + 0.01
        pos = pos + np.array([math.sin(t * 43) * amp, math.sin(t * 51) * amp, math.sin(t * 37) * amp * 0.5])
        roll = math.radians(2.5) * math.sin(t * 47) * (amp / 0.35 if t > T_IMPACT else 0)
    rock = RIGHT.at(rock_s_right(t)) + [0, 3, 0]
    return pos, yaw, pitch, roll, rock, None


# ---------------- レンダラー ----------------
def to_view(P, pos, yaw, pitch, roll):
    v = P - pos
    cy, sy = math.cos(yaw), math.sin(yaw)
    x = v[..., 0] * cy - v[..., 2] * sy; z = v[..., 0] * sy + v[..., 2] * cy; y = v[..., 1]
    cp, sp = math.cos(pitch), math.sin(pitch)
    y2 = y * cp - z * sp; z2 = y * sp + z * cp
    cr, sr = math.cos(roll), math.sin(roll)
    return np.stack([x * cr - y2 * sr, x * sr + y2 * cr, z2], -1)

NEAR = 0.12
def clip_poly(poly):
    out = []
    for i in range(len(poly)):
        a, b = poly[i], poly[(i + 1) % len(poly)]
        ia, ib = a[2] >= NEAR, b[2] >= NEAR
        if ia: out.append(a)
        if ia != ib: out.append(a + (b - a) * ((NEAR - a[2]) / (b[2] - a[2])))
    return out

def shade(C, N, dist):
    b = 0.55 + 0.45 * np.clip(np.abs(N @ LIGHT), 0, 1)
    fog = np.clip(dist / FAR, 0, 1)[:, None] ** 1.3
    return C * b[:, None] * (1 - fog) + SKY * fog

def draw_layer(draw, V, C, N, cam, f):
    pos, yaw, pitch, roll = cam
    if len(V) == 0: return
    dist = np.linalg.norm(V.mean(1) - pos, axis=1)
    keep = dist < FAR + 10; V, C, N, dist = V[keep], C[keep], N[keep], dist[keep]
    VV = to_view(V, pos, yaw, pitch, roll)
    keep = VV[..., 2].max(1) > NEAR; VV, C, N, dist = VV[keep], C[keep], N[keep], dist[keep]
    cols = shade(C, N, dist)
    for i in np.argsort(-VV[..., 2].mean(1)):
        poly = VV[i]
        if poly[:, 2].min() < NEAR:
            poly = clip_poly(list(poly))
            if len(poly) < 3: continue
            poly = np.array(poly)
        sx = RW / 2 + f * poly[:, 0] / poly[:, 2]; sy = RH / 2 - f * poly[:, 1] / poly[:, 2]
        if sx.max() < 0 or sx.min() > RW or sy.max() < 0 or sy.min() > RH: continue
        draw.polygon(list(zip(sx, sy)), fill=tuple(int(c) for c in cols[i]))

SKY_IMG = Image.new("RGB", (RW, RH)); _d = ImageDraw.Draw(SKY_IMG)
for y in range(RH):
    k = y / RH; _d.line([(0, y), (RW, y)], fill=(int(90 + 110 * k), int(85 + 75 * k), int(120 + 50 * k)))

def dynamic_faces(t, rock, fall):
    V, C = [], []
    if rock is not None:
        a = t * 3.0; ca, sa = math.cos(a), math.sin(a)
        v = (ICO_V * 3.0) @ np.array([[1, 0, 0], [0, ca, -sa], [0, sa, ca]]).T + rock
        for f, c in zip(ICO_F, ICO_C): V.append([v[f[0]], v[f[1]], v[f[2]], v[f[2]]]); C.append(c)
    for s in PLANKS:
        y = 0.9; fs = s + OFF - BREAK_S
        if fall is not None and -1.6 < fs < 1.2: y -= 0.5 * 9.8 * max(0, fall - 0.05 * abs(fs)) ** 2
        c = local(FORK, DL, s, 0, y); p = perp(DL) * 0.75; d = DL * 0.15
        V.append([c - p - d, c + p - d, c + p + d, c - p + d]); C.append(np.array([150, 110, 70]))
    if t > T_RIGHT - 0.5:
        th = door_angle(t); pr = perp(DR)
        for side in (-1, 1):   # 左右の扉（内開き。ヒンジは開口部の端）
            hinge = local(FORK, DR, GATE + 1.35, side * GATE_W / 2)
            dvec = math.cos(th) * (-side * pr) + math.sin(th) * DR
            c = hinge + dvec * (GATE_W / 4) + [0, GATE_H / 2, 0]
            col = np.array([95, 60, 40]) if side < 0 else np.array([105, 66, 44])
            for q in box_faces(c, (0.45, GATE_H, GATE_W / 2), math.atan2(dvec[0], dvec[2])): V.append(q); C.append(col)
            for yy in (2.5, 6.5):   # 鉄の帯
                for q in box_faces(c + [0, yy - GATE_H / 2, 0], (0.55, 0.35, GATE_W / 2 - 0.1), math.atan2(dvec[0], dvec[2])):
                    V.append(q); C.append(np.array([60, 60, 65]))
        down = 0.12 * ease((t - T_PRESS + 0.05) / 0.1) if t > T_PRESS - 0.05 else 0.0
        bcol = np.array([255, 70, 60]) if t < T_PRESS else np.array([255, 160, 60])
        for q in box_faces(BTN_POS + [0, -down, 0], (0.6, 0.18, 0.6), YAW_R): V.append(q); C.append(bcol)
    V = np.array(V, float); C = np.array(C, float)
    n = np.cross(V[:, 1] - V[:, 0], V[:, 2] - V[:, 0]); nn = np.linalg.norm(n, axis=1); nn[nn == 0] = 1
    return V, C, n / nn[:, None]

def render3d(t):
    pos, yaw, pitch, roll, rock, fall = camera(t)
    if not (T_LEFT <= t <= T_RIGHT) and t < T_IN:
        pos = pos + np.array([math.sin(t * 37) * 0.02, math.sin(t * 41) * 0.02, 0])
    f = F0 * (1 - 0.09 * tap_env(t))            # タップ加速中は少し広角にしてスピード感
    img = SKY_IMG.copy(); d = ImageDraw.Draw(img)
    cam = (pos, yaw, pitch, roll)
    for k in (0, 1, 2): draw_layer(d, *STATIC[k], cam, f)
    V3, C3, N3 = STATIC[3]; DV, DC, DN = dynamic_faces(t, rock, fall)
    draw_layer(d, np.concatenate([V3, DV]), np.concatenate([C3, DC]), np.concatenate([N3, DN]), cam, f)
    return img

# ---------------- 2Dオーバーレイ ----------------
FONT = "/usr/share/fonts/opentype/noto/NotoSansCJK-Black.ttc"
_fc = {}
def font(sz):
    if sz not in _fc: _fc[sz] = ImageFont.truetype(FONT, sz, index=0)
    return _fc[sz]
def out(d, xy, text, sz, fill=(255, 255, 255), sw=8):
    d.text(xy, text, font=font(sz), fill=fill, stroke_width=sw, stroke_fill=(0, 0, 0), anchor="mm")

TX, TT, TB = 940, 760, 1360
def guide(d, t, run_start, events, alpha=1.0):
    A = lambda a: int(a * alpha)
    d.rounded_rectangle([TX - 46, TT - 70, TX + 46, TB + 70], 46, fill=(0, 0, 0, A(110)), outline=(255, 255, 255, A(160)), width=4)
    if alpha < 0.5: return
    out(d, (TX, TT - 125), "↑ジャンプ", 36, sw=5); out(d, (TX, TB + 125), "↓しゃがむ", 36, sw=5)
    for et, kind in events:
        if et - 1.2 <= t <= et + 0.15:
            y = TT if kind == "jump" else TB; pl = 0.5 + 0.5 * math.sin(t * 20)
            col = (255, 220, 0, int(120 + 120 * pl)) if kind == "jump" else (0, 220, 255, int(120 + 120 * pl))
            d.ellipse([TX - 62, y - 62, TX + 62, y + 62], outline=col, width=10)
    gy = TT + (1 - math.cos(2 * math.pi * (t - run_start) / PERIOD)) / 2 * (TB - TT)
    d.ellipse([TX - 52, gy - 52, TX + 52, gy + 52], fill=(255, 255, 255, 235), outline=(255, 90, 60, 255), width=8)
    out(d, (TX, gy), "指", 44, fill=(255, 90, 60), sw=3)
    for et, kind in events:
        if et - 0.25 <= t <= et + 0.35:
            txt, col = ("ジャンプ！", (255, 220, 0)) if kind == "jump" else ("しゃがめ！", (0, 220, 255))
            sc = 1 + 0.25 * max(0, 1 - (t - (et - 0.25)) / 0.2)
            out(d, (W // 2, 1080), txt, int(130 * sc), fill=col, sw=12)

def guide_alpha(t, events):
    a0, a1 = events[0][0] - 1.6, events[-1][0] + 0.5
    return min(ease((t - a0) / 0.25), ease((a1 - t) / 0.25)) if a0 - 0.25 < t < a1 + 0.25 else 0.0

def guide_layer(img, t, run_start, events):
    a = guide_alpha(t, events)
    if a <= 0: return
    layer = Image.new("RGBA", img.size, (0, 0, 0, 0))
    guide(ImageDraw.Draw(layer), t, run_start, events)
    mask = layer.getchannel("A").point(lambda v: int(v * a))
    img.paste(layer.convert("RGB"), (0, 0), mask)
    if t < events[0][0] - 0.35:
        out(ImageDraw.Draw(img, "RGBA"), (W // 2, 470), "指を丸に置いて上下に！", 64, fill=(255, 255, 255))

HEART_RNG = np.random.default_rng(3)
HEART_X = HEART_RNG.uniform(-300, 300, 200)
def tap_ui(d, t, w, title="タップして早くして！", y0=760, ty=1420, lines=True):
    e = win_env(t, w, 0.2)
    if e <= 0: return
    # スピード線
    r = np.random.default_rng(int(t * 30))
    for _ in range(int(26 * e) if lines else 0):
        ang = r.uniform(0, 2 * math.pi); r0 = r.uniform(620, 760); L = r.uniform(120, 320)
        cx, cy = W / 2, H / 2 - 100
        d.line([(cx + math.cos(ang) * r0, cy + math.sin(ang) * r0 * 1.6), (cx + math.cos(ang) * (r0 + L), cy + math.sin(ang) * (r0 + L) * 1.6)],
               fill=(255, 255, 255, int(120 * e)), width=5)
    out(d, (W // 2, y0), title, 100, fill=(255, 230, 0), sw=10)
    # タップ位置：拍ごとに波紋
    tx = W // 2
    ph = ((t - w[0]) % BEAT) / BEAT
    rr = 80 + 90 * ph
    d.ellipse([tx - rr, ty - rr, tx + rr, ty + rr], outline=(255, 255, 255, int(230 * (1 - ph) * e)), width=10)
    sz = 70 - 14 * min(1, ph * 4)
    d.ellipse([tx - sz, ty - sz, tx + sz, ty + sz], fill=(255, 255, 255, int(220 * e)))
    out(d, (tx, ty), "TAP", 44, fill=(255, 80, 120), sw=3)


def overlay(img, t):
    d = ImageDraw.Draw(img, "RGBA")
    cuts = [(0, "① 振り返ると岩"), (RUN1, "② 走り出し：タップで加速"), (TAP1[1], "③ しゃがむ・ジャンプ"), (T_FORK, "④ 分かれ道"),
            (T_LEFT, "⑤ 左ルート：吊り橋"), (T_REW, "⑥ 巻き戻し"), (T_RIGHT, "⑦ 右ルート：竹林"), (TAPS[0], "⑧ 門へ：タップで加速"),
            (T_IN, "⑨ 門の中のボタンを押す"), (T_TURN[0], "⑩ 扉が閉まる…岩が迫る"), (T_IMPACT, "⑪ ギリギリ閉まって生還")]
    name = [n for s, n in cuts if t >= s][-1]
    if SHOW_DEBUG:
        d.rounded_rectangle([30, 60, 30 + 26 * len(name) + 60, 130], 18, fill=(0, 0, 0, 150))
        d.text((60, 95), name, font=font(32), fill=(255, 255, 255), anchor="lm")
        d.text((W - 40, 95), f"{t:5.2f}s", font=font(30), fill=(255, 255, 255), anchor="rm")
    if t < RUN1:
        if t > 0.6: out(d, (W // 2, 620), "岩が来る！", 110, fill=(255, 70, 50), sw=10)
    elif t < T_FORK:
        out(d, (W // 2, 300), "岩から逃げろ！", 96, fill=(255, 60, 40))
        if win_env(t, TAP1, 0.2) > 0: tap_ui(d, t, TAP1)
        else:
            guide_layer(img, t, RUN1, EV1)
    elif t < T_LEFT:
        d.rectangle([0, 0, W, H], fill=(0, 0, 0, 60))
        out(d, (W // 2, 330), "どっちに逃げる？", 96); out(d, (W // 2, 440), "コメントで答えて！", 64, fill=(255, 230, 0))
        out(d, (200, 1250), "← 左", 96); out(d, (880, 1250), "右 →", 96)
        u = t - T_FORK - 0.5
        if 0 <= u < 3: out(d, (W // 2, 1550), str(3 - int(u)), 240, fill=(255, 80, 60), sw=14)
    elif t < T_REW:
        if t < T_BREAK: tap_ui(d, t, TAPL)
        if T_BREAK - 0.1 < t < T_BREAK + 0.5: out(d, (W // 2, 900), "バキッ！", 120, sw=12)
        if t >= T_DEAD:
            k = min(1, (t - T_DEAD) / 0.3)
            d.rectangle([0, 0, W, H], fill=(0, 0, 0, int(235 * k)))
            out(d, (W // 2, 900), "DEAD", 230, fill=(220, 20, 20), sw=6)
            out(d, (W // 2, 1100), "左は吊り橋の罠だった…", 56, sw=4)
    elif t < T_RIGHT:
        for y in range(0, H, 6): d.line([(0, y), (W, y)], fill=(0, 0, 0, 60))
        out(d, (W // 2, 330), "◀◀ 巻き戻し", 80); out(d, (W // 2, 1450), "もし右に行っていたら…", 72, fill=(255, 230, 0))
    else:
        if t < T_IN - 0.3:
            out(d, (W // 2, 300), "右だ！走れ！" if t < TAPS[0] else "門に飛び込め！", 96, fill=(80, 255, 120))
            if win_env(t, TAPR, 0.2) > 0: tap_ui(d, t, TAPR)
            elif win_env(t, TAPS, 0.2) > 0: tap_ui(d, t, TAPS)
            else:
                guide_layer(img, t, RUN2, EV2)
        elif t < T_TURN[0]:
            # ボタンを押す
            out(d, (W // 2, 300), "ボタンを押せ！", 110, fill=(255, 80, 60), sw=10)
            cx, cy = W // 2, H // 2 + 60
            if t < T_PRESS:
                ph = (t * 2.5) % 1
                rr = 90 + 80 * ph
                d.ellipse([cx - rr, cy - rr, cx + rr, cy + rr], outline=(255, 255, 255, int(255 * (1 - ph))), width=12)
                out(d, (cx, cy + 230), "TAP！", 80, fill=(255, 230, 0))
            else:
                out(d, (cx, cy - 180), "カチッ！", 110, fill=(255, 255, 255), sw=10)
        elif t < T_IMPACT:
            u = max(0.0, min(1.0, (t - T_CLOSE0) / (T_CLOSE - T_CLOSE0)))
            out(d, (W // 2, 290), "閉まれぇぇ…！", 104, fill=(255, 255, 255), sw=10)
            # 扉の閉まり具合バー
            bx0, bx1, by = 160, W - 160, 410
            d.rounded_rectangle([bx0, by - 22, bx1, by + 22], 22, fill=(0, 0, 0, 160), outline=(255, 255, 255, 200), width=4)
            d.rounded_rectangle([bx0 + 6, by - 16, bx0 + 6 + (bx1 - bx0 - 12) * (u ** 1.5), by + 16], 16, fill=(255, 200, 0, 240))
            d.text((W // 2, by + 60), f"扉 {int(100 * u ** 1.5)}%", font=font(40), fill=(255, 255, 255), anchor="mm", stroke_width=4, stroke_fill=(0, 0, 0))
            if win_env(t, TAPC, 0.2) > 0: tap_ui(d, t, TAPC, "タップして早く閉めて！", y0=1380, ty=1650, lines=False)
            if t > T_CLOSE - 0.05: out(d, (W // 2, 900), "ガシャン！", 130, fill=(255, 255, 255), sw=12)
        else:
            if t < T_IMPACT + 0.9:
                sc = 1 + 0.4 * max(0, 1 - (t - T_IMPACT) / 0.15)
                out(d, (W // 2, 850), "ドォォン！！", int(150 * sc), fill=(255, 90, 40), sw=14)
        if t > T_SURV:
            out(d, (W // 2, 1350), "SURVIVED", 180, fill=(255, 220, 0), sw=10)
            out(d, (W // 2, 1510), "ギリギリ間に合った！", 64)
        if t > DUR - 1.8:
            d.rectangle([0, 0, W, H], fill=(0, 0, 0, 170))
            out(d, (W // 2, 900), "次はどっち？", 120, sw=10)
            out(d, (W // 2, 1060), "フォローして次回も挑戦！", 56, fill=(255, 230, 0), sw=5)
    if SHOW_DEBUG: out(d, (W // 2, H - 90), "※ブロックアウト（動き確認用）。本番はリアル映像に差し替え", 28, fill=(230, 230, 230), sw=3)
    return img

def vhs(img, t):
    a = np.asarray(img).astype(np.int16); sh = int(10 + 8 * math.sin(t * 50))
    a[..., 0] = np.roll(a[..., 0], sh, axis=1); a[..., 2] = np.roll(a[..., 2], -sh, axis=1)
    noise = np.random.default_rng(int(t * 1000)).integers(-25, 25, a.shape[:2])[..., None]
    return Image.fromarray(np.clip(a * 0.9 + noise, 0, 255).astype(np.uint8))

# ---------------- 音 ----------------
def make_audio(path):
    sr = 44100; n = int(DUR * sr); a = np.zeros(n); r = np.random.default_rng(1)
    def add(t0, sig, g=1.0):
        i = int(t0 * sr); j = min(n, i + len(sig))
        if 0 <= i < n: a[i:j] += sig[: j - i] * g
    tt = lambda s: np.arange(int(s * sr)) / sr
    k = tt(0.25); kick = np.sin(2 * np.pi * (55 + 90 * np.exp(-k * 25)) * k) * np.exp(-k * 12)
    for st, en in ((0, T_FORK), (T_LEFT, T_BREAK), (T_RIGHT, T_IN)):
        b = st
        while b < en: add(b, kick, 0.7); b += BEAT
    for st, en, step in ((RUN1, T_FORK - 0.5, 0.38), (T_LEFT + 0.3, T_BREAK, 0.38), (T_RIGHT + 0.3, T_IN + 0.4, 0.38)):
        s = st
        while s < en:
            e = 1 + BOOST * max(win_env(s, w) for w in TAP_WINDOWS)
            q = tt(0.08); add(s, r.normal(0, 1, len(q)) * np.exp(-q * 60), 0.25); s += step / e
    for w in TAP_WINDOWS:       # タップ音（ポップ）とハート音
        b = w[0]
        while b < w[1]:
            p = tt(0.09); add(b, np.sin(2 * np.pi * 1400 * p) * np.exp(-p * 45), 0.3); b += BEAT / 2
        q = tt(w[1] - w[0]); add(w[0], r.normal(0, 1, len(q)) * np.minimum(1, q / 0.5) * 0.06)   # 風切り音
    rum = np.convolve(r.normal(0, 1, n), np.ones(400) / 400, mode="same") * 6
    tx = np.arange(n) / sr; env = np.clip(tx / 1.5, 0, 1)
    env[(tx > T_DEAD) & (tx < T_RIGHT)] = 0.2
    m = (tx > T_CLOSE0) & (tx <= T_IMPACT)                    # 岩が近づくほど地響きが大きく
    env[m] = 1 + 1.2 * ((tx[m] - T_CLOSE0) / (T_IMPACT - T_CLOSE0)) ** 2
    m = tx > T_IMPACT; env[m] = np.clip(1 - (tx[m] - T_IMPACT) / 0.4, 0, 1) * 0.3
    a += rum * env * 0.55
    # ボタン：カチッ
    q = tt(0.06); add(T_PRESS, np.sin(2 * np.pi * 2500 * q) * np.exp(-q * 80), 0.7)
    # 扉が閉まるゴゴゴ…（低いうなり）
    q = tt(T_CLOSE - T_CLOSE0)
    grind = np.convolve(r.normal(0, 1, len(q)), np.ones(120) / 120, mode="same") * 4 + 0.3 * np.sin(2 * np.pi * 38 * q)
    add(T_CLOSE0, grind * np.minimum(1, q / 0.4), 0.5)
    # 心臓の音（だんだん速く）
    hb = T_TURN[0]
    while hb < T_CLOSE:
        u = (hb - T_TURN[0]) / (T_CLOSE - T_TURN[0])
        for off in (0, 0.18):
            q = tt(0.15); add(hb + off, np.sin(2 * np.pi * 45 * q) * np.exp(-q * 22), 0.8)
        hb += 0.75 - 0.4 * u
    # 扉が閉まる：ガシャン／岩の激突：ドォン
    q = tt(0.5); add(T_CLOSE, (r.normal(0, 1, len(q)) * 0.6 + np.sin(2 * np.pi * 70 * q)) * np.exp(-q * 9), 1.0)
    q = tt(1.5); add(T_IMPACT, (np.sin(2 * np.pi * (30 + 40 * np.exp(-q * 6)) * q) * 1.6 + r.normal(0, 1, len(q)) * 0.5) * np.exp(-q * 2.5), 1.4)
    for et, kind in EV1 + EV2:
        w = tt(0.45); f = (300 + 900 * w / 0.45) if kind == "jump" else (900 - 700 * w / 0.45)
        add(et - 0.2, np.sin(2 * np.pi * np.cumsum(f) / sr) * np.exp(-w * 5), 0.35)
    for c in [0, 1, 2, T_FORK + 0.5, T_FORK + 1.5, T_FORK + 2.5]:
        q = tt(0.15); add(c, np.sin(2 * np.pi * 880 * q) * np.exp(-q * 20), 0.4)
    q = tt(0.3); add(T_BREAK - 0.05, r.normal(0, 1, len(q)) * np.exp(-q * 18), 0.9)
    q = tt(1.1); add(T_BREAK, np.sin(2 * np.pi * np.cumsum(700 - 500 * q / 1.1) / sr) * 0.3)
    q = tt(0.8); add(T_DEAD, np.sin(2 * np.pi * 50 * q) * np.exp(-q * 4), 0.9)
    q = tt(T_RIGHT - T_REW); add(T_REW, np.sin(2 * np.pi * np.cumsum(1200 - 800 * q / q[-1]) / sr) * 0.15 + r.normal(0, .08, len(q)))
    for i, fq in enumerate((660, 880, 1320)):
        q = tt(0.6); add(T_SURV + i * 0.12, np.sin(2 * np.pi * fq * q) * np.exp(-q * 4), 0.35)
    a = a / np.abs(a).max() * 0.85
    with wave.open(path, "wb") as wf:
        wf.setnchannels(1); wf.setsampwidth(2); wf.setframerate(sr); wf.writeframes((a * 32767).astype(np.int16).tobytes())

def frame(t):
    img = render3d(t).resize((W, H), Image.BILINEAR)
    if T_REW <= t < T_RIGHT: img = vhs(img, t)
    return overlay(img, t)

def main(outp, only=None):
    print(f"尺 {DUR:.2f}s / 分かれ道 {T_FORK:.2f} / 左 {T_LEFT:.2f} / 落下 {T_BREAK:.2f} / 右 {T_RIGHT:.2f} / 門 {T_IN:.2f} / ボタン {T_PRESS:.2f} / 閉 {T_CLOSE:.2f} / 激突 {T_IMPACT:.2f}")
    print("タップ区間:", [(round(a, 2), round(b, 2)) for a, b in TAP_WINDOWS], " 障害物:", [(round(t, 2), k) for t, k in EV1 + EV2])
    if only:
        for t in only: frame(t).resize((360, 640)).save(outp.replace(".mp4", f"_{t:05.2f}.png"))
        return
    wav = outp.replace(".mp4", ".wav"); make_audio(wav)
    cmd = ["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-", "-i", wav,
           "-c:v", "libx264", "-preset", "veryfast", "-crf", "22", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "192k", "-shortest", outp]
    p = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    for i in range(int(DUR * FPS)): p.stdin.write(frame(i / FPS).convert("RGB").tobytes())
    p.stdin.close(); p.wait()

if __name__ == "__main__":
    main(sys.argv[1], [float(x) for x in sys.argv[2:]] if len(sys.argv) > 2 else None)
