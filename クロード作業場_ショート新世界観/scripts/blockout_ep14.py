"""逃走POV 第14話：廃遊園地×着ぐるみ ブロックアウト

夜の廃遊園地。止まっていたメリーゴーランドが突然光って回り出し、木馬に座った着ぐるみが首だけこちらへ回す → 飛び降りて一気に目の前へ。
屋台の通りを逃げる（ポップコーンの屋台・倒れた看板・旗の飾り）→ 鏡の迷路で「動くな！」→ 走り抜ける → 肩をつかまれて「スマホを振れ！」
分かれ道（最初の道でそのまま成功）：← 観覧車 ／ 出口ゲート → → ゲートの鎖の下をくぐって外へ → 振り返ると着ぐるみが手を振り、自分で頭を外す……中は空っぽ。
  python3 blockout_ep14.py --clean <出力mp4> <開始秒> <終了秒>
  python3 blockout_ep14.py --sheet <出力png> t1 t2 ...
  python3 blockout_ep14.py --summary
"""
import math, subprocess, sys
import numpy as np
from PIL import Image, ImageDraw
import blockout_ep12 as B
from blockout_ep12 import ease, win_env, simulate, first_reach, Path, box_faces, seg_faces, run_bob, hop, carve, perp, yaw_to, draw_layer, _n

RW, RH = B.RW, B.RH
F0 = B.F0
EYE = 1.6
SPEED = 6.0

# ---------------- タイムライン ----------------
Z_CAR = -7.5; R_CAR = 3.6                # メリーゴーランド（中心 z、半径）
T_LIGHT = 0.35                           # 突然光って回り出す
T_HEAD = (0.9, 1.45)                     # 木馬の上の着ぐるみが、首だけこちらへ回す
T_JUMP = (1.55, 1.9)                     # 飛び降りる
T_FACE = 2.75                            # 一気に目の前へ
T_BACK = (2.8, 3.15)
RUN1 = 3.2
EV1 = [(5.0, "right"), (6.8, "jump"), (8.6, "duck")]
EV1_KIND = ["popcorn", "sign", "bunting"]
T_MAZE = 9.8                             # 鏡の迷路に入る
FREEZE = (11.1, 12.5)                    # 「動くな！」
T_REAL = 12.0                            # 1体だけ首をかしげる……本物
RESUME = 12.6
TILT = (13.6, 15.9)                      # 傾いた家（びっくりハウス）：床ごと斜めになった部屋を斜めのまま走る
TILT_R = (13.6, 14.7)                    # 「スマホを右に傾けろ！」（右下がりの床）
TILT_L = (14.8, 15.9)                    # 「今度は左！」（左下がりの床）
SLOPE = math.radians(24)
HOLD_R = (16.4, 19.0)                    # 「右画面を長押し！」全力で走れ（ジェットコースターの下）
GLANCE = (16.55, 17.25)                  # 振り返ると、着ぐるみが前のめりでスピードを上げてくる「スピードを上げてきた！」
REACH = (17.7, 18.35)                    # 横から手袋の手がのびてくる「つかまれる！」→ さらに加速して振り切る
T_COASTER = (18.0, 18.9)                 # 頭の上をジェットコースターが走り抜ける
T_GRAB = 19.8                            # 肩をつかまれる → スロー＋「スマホを振れ！」
T_BREAK = 20.8
T_FORK = 23.2
T_GO = T_FORK + 3.0                      # 出口ゲートへ

def v_main(t, s):
    if t < RUN1: return 0.0
    v = SPEED * ease((t - RUN1) / 0.45)
    if FREEZE[0] - 0.8 < t < RESUME: v *= max(0.0, 1 - (t - (FREEZE[0] - 0.8)) / 0.8)    # 鏡の部屋の真ん中で止まる
    if t >= RESUME: v = SPEED * (0.4 + 0.6 * ease((t - RESUME) / 0.5))
    v *= 1 - 0.35 * win_env(t, TILT, 0.3)
    v *= 1 + 0.75 * win_env(t, HOLD_R, 0.35)
    v *= 1 - 0.85 * win_env(t, (T_GRAB - 0.1, T_BREAK - 0.1), 0.2)
    v *= 1 + 0.3 * win_env(t, (T_BREAK, T_BREAK + 0.6), 0.2)
    if t > T_FORK - 1.4: v *= max(0.0, 1 - (t - (T_FORK - 1.4)) / 1.4)
    return v
MA_T, MA_S = simulate(0, T_FORK + 0.01, v_main)
def z_run(t): return float(np.interp(t, MA_T, MA_S))
ZM0 = z_run(T_MAZE)                      # 鏡の迷路の入口
ZMF = z_run(FREEZE[0])                   # 止まる場所
ZM1 = ZMF + 3.6                          # 出口
STOP_Z = z_run(T_FORK)
ZF = STOP_Z
XG, ZG = 3.2, ZF + 6.0                   # 出口ゲート
P0 = np.array([0, 0, ZF])
RIGHT = Path([P0, np.array([1.6, 0, ZF + 2.5]), np.array([XG, 0, ZG - 1.2]), np.array([XG, 0, ZG + 0.3]), np.array([XG, 0, ZG + 2.6])])
S_GATE = Path(RIGHT.p[:4]).L - 0.3
def v_right(t, s):
    if s >= RIGHT.L: return 0.0
    v = SPEED * ease((t - T_GO) / 0.4)
    if s > RIGHT.L - 1.5: v = min(v, max(0.5, (RIGHT.L - s) * 2.2))
    return v
CR_T, CR_S = simulate(T_GO, T_GO + 10, v_right)
def s_right(t): return float(np.interp(t, CR_T, CR_S))
T_DUCKG = first_reach(CR_T, CR_S, S_GATE)          # 鎖の下をくぐる
EVC = [(T_DUCKG, "duck")]
T_ARR = first_reach(CR_T, CR_S, RIGHT.L)
T_TURNB = (T_ARR + 0.05, T_ARR + 0.6)              # 振り返る
T_WAVE = (T_TURNB[1] + 0.1, T_TURNB[1] + 1.4)      # ゲートの向こうで、ゆっくり手を振る
T_HEADOFF = (T_WAVE[1] + 0.2, T_WAVE[1] + 1.1)     # 自分で頭を外す……中は空っぽ
T_SUCCESS = T_HEADOFF[1] + 0.6
DUR = T_SUCCESS + 5.5
TAP_WINDOWS = []

# ---------------- メッシュ ----------------
LAYERS = {1: [], 3: []}
def add_face(layer, pts, col):
    pts = [np.asarray(p, float) for p in pts]
    if len(pts) == 3: pts.append(pts[2])
    LAYERS[layer].append((np.array(pts), np.array(col, float)))
def box(layer, c, size, col, yaw=0.0):
    for q in box_faces(c, size, yaw): add_face(layer, q, col)
def aabb(layer, x0, x1, y0, y1, z0, z1, col, seg=1.5):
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
def tile(x, z, col, s=1.0, y=0.0):
    g = 1 if (int(math.floor(x / s)) + int(math.floor(z / s))) % 2 else 0
    add_face(1, [(x, y, z), (x + s, y, z), (x + s, y, z + s), (x, y, z + s)], tuple(c + 6 * g for c in col))
GLOW = (250, 236, 190)
LIGHTS = [(255, 90, 90), (255, 210, 80), (110, 220, 255), (150, 255, 140), (255, 140, 230)]

# 地面（ひび割れた舗装）
for x in np.arange(-16, 16, 2.0):
    for z in np.arange(-14, ZG + 14, 2.0): tile(x, z, (62, 60, 64), 2.0)
# メリーゴーランド（光は動的に描く）
box(3, (0, 0.15, Z_CAR), (2 * R_CAR, 0.3, 2 * R_CAR), (90, 70, 80))
box(3, (0, 1.6, Z_CAR), (0.5, 3.2, 0.5), (200, 170, 90))
for k in range(10):
    a = 2 * math.pi * k / 10
    box(3, (R_CAR * 0.97 * math.sin(a), 3.4, Z_CAR + R_CAR * 0.97 * math.cos(a)), (2.3, 0.5, 0.2), (170, 60, 80), a)
for k in range(8):
    a = 2 * math.pi * k / 8
    box(3, (R_CAR * 0.5 * math.sin(a) * 2.2, 3.85 - 0.25, Z_CAR + R_CAR * 0.5 * math.cos(a) * 2.2), (0.6, 0.2, 2.4), (200, 120, 140), a)
box(3, (0, 3.95, Z_CAR), (1.2, 0.5, 1.2), (220, 190, 110))
# 屋台の通り（左右に屋台、上に電飾の線）
for z in np.arange(1.5, ZM0 - 2, 4.0):
    for sd in (-1, 1):
        x = sd * 4.0
        box(3, (x, 1.1, z + 1.5), (2.0, 2.2, 3.0), (110, 90, 80))
        for k in range(5): box(3, (x - sd * 1.05, 2.45, z + 0.3 + 0.6 * k), (0.25, 0.3, 0.6), [(200, 50, 50), (230, 230, 220)][k % 2])
        box(3, (x - sd * 1.02, 1.3, z + 1.5), (0.05, 0.9, 2.4), (25, 20, 22))
for z in np.arange(2.0, ZM0 - 1, 3.0):
    for k in range(9):
        x = -3.0 + 0.75 * k; y = 3.4 - 0.35 * math.sin(math.pi * k / 8)
        box(3, (x, y, z), (0.08, 0.08, 0.08), (120, 110, 90))
# 鏡の迷路（建物）
MZW = 2.6
aabb(3, -6, -MZW, 0, 3.6, ZM0, ZM0 + 0.3, (120, 70, 140)); aabb(3, MZW, 6, 0, 3.6, ZM0, ZM0 + 0.3, (120, 70, 140))
aabb(3, -MZW, MZW, 2.6, 3.6, ZM0, ZM0 + 0.3, (120, 70, 140))
box(3, (0, 3.9, ZM0 - 0.05), (5.0, 0.7, 0.1), (230, 200, 90))                           # 看板（文字なし）
for sd in (-1, 1):                                                                       # 鏡の壁（青白い）
    for z in np.arange(ZM0 + 0.3, ZM1, 0.9): box(3, (sd * MZW, 1.4, z + 0.45), (0.05, 2.6, 0.86), (150, 170, 190))
    for z in np.arange(ZM0 + 0.3, ZM1, 0.9): box(3, (sd * (MZW - 0.03), 1.4, z), (0.06, 2.8, 0.06), (60, 60, 70))
for k, (x, z) in enumerate([(-1.2, ZMF + 1.6), (1.2, ZMF + 1.6), (-1.3, ZMF - 1.4), (1.3, ZMF - 1.4)]):   # 鏡の仕切り
    box(3, (x, 1.4, z), (1.0, 2.6, 0.05), (150, 170, 190), 0.5 * (-1) ** k)
aabb(1, -MZW, MZW, 2.8, 2.9, ZM0, ZM1, (40, 30, 50), seg=2.0)
for z in np.arange(ZM0 + 0.8, ZM1, 1.6): box(3, (0, 2.75, z), (0.3, 0.05, 0.3), (200, 150, 255))
aabb(3, -6, -1.0, 0, 3.6, ZM1, ZM1 + 0.3, (120, 70, 140)); aabb(3, 1.0, 6, 0, 3.6, ZM1, ZM1 + 0.3, (120, 70, 140))
aabb(3, -1.0, 1.0, 2.4, 3.6, ZM1, ZM1 + 0.3, (120, 70, 140))
# 傾いた家（床ごと斜めの部屋：前半は右下がり、後半は左下がり）
ZB0, ZB1 = z_run(TILT[0] - 0.35), z_run(TILT[1] + 0.25)
ZBM = z_run((TILT_R[1] + TILT_L[0]) / 2)
def slope_at(z): return -SLOPE if z < ZBM else SLOPE        # 床の傾き（右下がり＝マイナス）
def tilted(x, y, z):
    a = slope_at(z); return (x * math.cos(a) - y * math.sin(a), x * math.sin(a) + y * math.cos(a), z)
HW = 2.2
for z0, z1 in ((ZB0, ZBM), (ZBM, ZB1)):
    zc = (z0 + z1) / 2
    for z in np.arange(z0, z1, 1.0):
        for x in np.arange(-HW, HW, 1.1):
            col = (150, 60, 70) if (int(x / 1.1 + 10) + int(z)) % 2 else (230, 220, 200)          # 白と赤の市松の床
            add_face(1, [tilted(x, 0, z), tilted(x + 1.1, 0, z), tilted(x + 1.1, 0, min(z + 1, z1)), tilted(x, 0, min(z + 1, z1))], col)
        for sd in (-1, 1):
            add_face(3, [tilted(sd * HW, 0, z), tilted(sd * HW, 0, min(z + 1, z1)), tilted(sd * HW, 3.0, min(z + 1, z1)), tilted(sd * HW, 3.0, z)], (90, 120, 110) if sd < 0 else (120, 90, 120))
        add_face(1, [tilted(-HW, 3.0, z), tilted(HW, 3.0, z), tilted(HW, 3.0, min(z + 1, z1)), tilted(-HW, 3.0, min(z + 1, z1))], (60, 50, 60))
    for sd in (-1, 1):                                        # 斜めに掛かった額縁・壁に打ちつけた椅子
        c = np.array(tilted(sd * (HW - 0.03), 1.8, zc)); box(3, c, (0.04, 0.6, 0.8), (200, 170, 90))
        c = np.array(tilted(sd * (HW - 0.4), 0.45, zc + 1.2)); box(3, c, (0.6, 0.9, 0.6), (120, 80, 60))
    box(3, np.array(tilted(0, 2.85, zc)), (0.4, 0.06, 0.4), GLOW)
for z in (ZB0, ZB1):                                        # 入口・出口の枠
    aabb(3, -4, -HW - 0.3, 0, 3.6, z - 0.15, z + 0.15, (160, 90, 60)); aabb(3, HW + 0.3, 4, 0, 3.6, z - 0.15, z + 0.15, (160, 90, 60))
    aabb(3, -4, 4, 3.3, 3.9, z - 0.15, z + 0.15, (160, 90, 60))
# ジェットコースターの下（全力で走る区間）
ZC0, ZC1 = ZB1 + 1.0, z_run(HOLD_R[1] + 0.8)
for z in np.arange(ZC0, ZC1, 3.0):
    for sd in (-1, 1): box(3, (sd * 2.6, 3.0, z), (0.25, 6.0, 0.25), (150, 60, 60))
    box(3, (0, 6.0, z), (5.4, 0.25, 0.25), (150, 60, 60))
    for q in seg_faces([-2.6, 0.2, z], [2.6, 5.8, z + 3.0], 0.12, 0.12, (130, 55, 55)): add_face(3, q[0], q[1])
for sd in (-1, 1): aabb(3, sd * 1.0 - 0.08, sd * 1.0 + 0.08, 6.1, 6.3, ZC0, ZC1, (200, 200, 205), seg=3.0)
# 迷路の先の通り
for z in np.arange(ZC1 + 1.0, ZF - 2, 4.0):
    for sd in (-1, 1):
        box(3, (sd * 4.2, 1.0, z + 1.5), (1.8, 2.0, 2.6), (95, 85, 80))
        box(3, (sd * 3.25, 2.1, z + 1.5), (0.2, 0.3, 2.6), (60, 150, 170))
for z in np.arange(ZC1 + 2, ZF, 5.0): box(3, (2.6, 2.0, z), (0.12, 4.0, 0.12), (80, 80, 84)); box(3, (2.3, 4.0, z), (0.6, 0.12, 0.25), GLOW)
# 観覧車（左の奥）
WX, WY, WZ, WR = -11.0, 10.0, ZF + 14.0, 8.5
box(3, (WX, WY / 2, WZ - 0.6), (0.4, WY, 0.4), (120, 120, 130)); box(3, (WX, WY / 2, WZ + 0.6), (0.4, WY, 0.4), (120, 120, 130))
for k in range(24):
    a = 2 * math.pi * k / 24
    box(3, (WX + WR * math.cos(a), WY + WR * math.sin(a), WZ), (0.25, 2.3, 0.25), (150, 150, 165), 0.0)
for k in range(8):
    a = 2 * math.pi * k / 8
    for q in seg_faces([WX, WY, WZ], [WX + WR * math.cos(a), WY + WR * math.sin(a), WZ], 0.12, 0.12, (130, 130, 140)): add_face(3, q[0], q[1])
    box(3, (WX + WR * math.cos(a), WY + WR * math.sin(a) - 1.0, WZ), (1.2, 1.3, 1.2), LIGHTS[k % 5] if k % 3 == 0 else (90, 90, 110))
# 出口ゲート（右の奥）と外の駐車場
for sd in (-1, 1): box(3, (XG + sd * 1.4, 2.0, ZG), (0.5, 4.0, 0.5), (150, 110, 160))
box(3, (XG, 4.3, ZG), (3.6, 0.8, 0.4), (210, 170, 90))                                    # アーチの看板（文字なし）
for sd in (-1, 1):                                                                       # 半開きの鉄柵
    for k in range(5): box(3, (XG + sd * (0.75 + 0.12 * k), 1.1, ZG + 0.05 + 0.15 * k * sd * 0), (0.04, 2.2, 0.04), (60, 60, 64))
for k in range(9):                                                                       # 鎖（たるんでいる）
    x = XG - 1.15 + 2.3 * k / 8; y = 1.15 - 0.25 * math.sin(math.pi * k / 8)
    box(3, (x, y, ZG), (0.22, 0.06, 0.06), (140, 140, 140))
aabb(3, XG - 12, XG - 1.65, 0, 2.2, ZG - 0.1, ZG + 0.1, (60, 60, 64), seg=2.0); aabb(3, XG + 1.65, XG + 12, 0, 2.2, ZG - 0.1, ZG + 0.1, (60, 60, 64), seg=2.0)   # フェンス
for x in np.arange(XG - 10, XG + 10, 2.0):
    for z in np.arange(ZG + 0.2, ZG + 14, 2.0): tile(x, z, (40, 40, 44), 2.0, 0.003)
for k in range(5): box(3, (XG - 4 + 2.0 * k, 0.01, ZG + 6), (0.1, 0.01, 4.0), (200, 200, 190))
box(3, (XG + 3.5, 3.0, ZG + 7), (0.15, 6.0, 0.15), (80, 80, 84)); box(3, (XG + 3.0, 6.0, ZG + 7), (1.0, 0.15, 0.3), GLOW)
box(3, (XG - 3.0, 0.7, ZG + 8), (1.9, 1.3, 4.2), (50, 55, 70)); box(3, (XG + 2.0, 0.7, ZG + 9.5), (1.9, 1.3, 4.2), (70, 50, 50))

# 障害物
def ob(kind, c):
    if kind == "popcorn":     # 通りの真ん中に出たポップコーンの屋台（右へよける）
        box(3, c + [-0.6, 0.6, 0], (1.4, 1.2, 0.9), (200, 50, 50))
        box(3, c + [-0.6, 1.55, 0], (1.2, 0.7, 0.8), (230, 230, 200))
        box(3, c + [-0.6, 2.05, 0], (1.5, 0.15, 1.0), (240, 210, 60))
        for sd in (-1, 1): box(3, c + [-0.6 + sd * 0.55, 0.15, 0.5], (0.08, 0.3, 0.3), (30, 30, 30))
        for k in range(8): box(3, c + [-0.2 + 0.12 * k, 0.02, 0.6 + 0.1 * (k % 3)], (0.06, 0.04, 0.06), (250, 240, 200))
    elif kind == "sign":      # 倒れたアトラクションの看板（跳ぶ）
        box(3, c + [0, 0.25, 0], (3.6, 0.5, 0.25), (230, 190, 70))
        box(3, c + [0, 0.25, -0.13], (3.2, 0.35, 0.02), (200, 60, 120))
        for k in range(6): box(3, c + [-1.5 + 0.6 * k, 0.52, 0], (0.1, 0.06, 0.1), GLOW if k % 2 else (90, 80, 60))
    elif kind == "bunting":   # 低く垂れ下がった旗の飾り（しゃがむ）
        box(3, c + [0, 1.55, 0], (5.5, 0.03, 0.03), (150, 150, 150))
        for k in range(10):
            box(3, c + [-2.5 + 0.55 * k, 1.35, 0.01], (0.35, 0.4, 0.01), LIGHTS[k % 5])
for (t, k), nm in zip(EV1, EV1_KIND): ob(nm, np.array([0, 0, z_run(t)]))

def build_static():
    out = {}
    for k, faces in LAYERS.items():
        V = np.array([f[0] for f in faces]); C = np.array([f[1] for f in faces])
        n = np.cross(V[:, 1] - V[:, 0], V[:, 2] - V[:, 0]); nn = np.linalg.norm(n, axis=1); nn[nn == 0] = 1
        out[k] = (V, C, n / nn[:, None])
    return out
STATIC = build_static()

# ---------------- 着ぐるみ ----------------
FUR, FUR2, MITT, SHOE = (205, 150, 165), (170, 120, 130), (215, 205, 190), (120, 60, 70)
def mascot_faces(pos, yaw, t, phase=0.0, run=True, pose="run", hb=0.0, head_yaw=0.0, tilt=0.0, sit=0.0, head_lift=0.0, wave=0.0, glow_eyes=True):
    """pose: run／reach（手を伸ばす）／wave（手を振る）／lift（両手で頭を持ち上げる）"""
    out = []
    fw = np.array([math.sin(yaw), 0, math.cos(yaw)]); rt = perp(fw); up = np.array([0, 1.0, 0])
    def B_(c, size, col, bias=0.0, yw=None):
        out.extend((q, np.array(col, float), bias) for q in box_faces(np.asarray(c, float), size, yaw if yw is None else yw))
    def S_(a, b, w, d, col, bias=0.0): out.extend(seg_faces(a, b, w, d, col, bias))
    sw = math.sin(phase * 2 * math.pi) if run else 0.0
    pos = np.asarray(pos, float) + up * (0.06 * abs(sw) if run else 0.0)
    hip = pos + up * (0.75 - 0.25 * sit)
    for sd in (-1, 1):
        h = hip + rt * sd * 0.16
        if sit > 0: foot = h + fw * 0.45 * sit - up * 0.5
        else: foot = h - up * 0.55 + fw * 0.3 * sw * sd
        S_(h, foot, 0.24, 0.24, FUR2); B_(foot + fw * 0.08 - up * 0.05, (0.26, 0.16, 0.4), SHOE)
    tc = hip + up * 0.42
    B_(tc, (0.66, 0.78, 0.5), FUR)
    B_(tc + fw * 0.25, (0.4, 0.5, 0.02), (230, 210, 215), 0.03)                         # おなか
    # 頭（大きい）
    hy = yaw + head_yaw
    hfw = np.array([math.sin(hy), 0, math.cos(hy)]); hrt = perp(hfw)
    uh = up * math.cos(tilt) + hrt * math.sin(tilt); rh = hrt * math.cos(tilt) - up * math.sin(tilt)
    neck = tc + up * 0.45
    head = neck + uh * 0.32 + up * head_lift
    if head_lift > 0.02: B_(neck + up * 0.02, (0.34, 0.06, 0.3), (8, 8, 10), 0.2)         # 首の穴（中は空っぽ）
    B_(head, (0.62, 0.58, 0.56), FUR, hb, hy)
    for sd in (-1, 1): B_(head + uh * 0.5 + rh * sd * 0.15, (0.14, 0.5, 0.08), FUR, hb + 0.02, hy); B_(head + uh * 0.5 + rh * sd * 0.15 + hfw * 0.045, (0.07, 0.4, 0.01), (240, 190, 200), hb + 0.05, hy)
    f = head + hfw * 0.285
    B_(f + uh * 0.08 - rh * 0.13, (0.11, 0.11, 0.02), (15, 15, 18), hb + 0.5, hy)       # ボタンの目（左）
    B_(f - uh * 0.06 + rh * 0.15, (0.1, 0.1, 0.02), (15, 15, 18), hb + 0.5, hy)          # 糸でぶら下がった目（右）
    S_(f + uh * 0.08 + rh * 0.13, f - uh * 0.02 + rh * 0.15, 0.01, 0.01, (200, 200, 200), hb + 0.48)
    B_(f - uh * 0.12, (0.36, 0.1, 0.02), (30, 10, 12), hb + 0.5, hy)                     # 口（網）
    for sd in (-1, 1): B_(f - uh * 0.08 + rh * sd * 0.2, (0.06, 0.08, 0.02), (30, 10, 12), hb + 0.5, hy)   # 口角
    if glow_eyes and head_lift < 0.05:
        for sd in (-1, 1): B_(f - uh * 0.12 + rh * sd * 0.05 + hfw * 0.012, (0.035, 0.018, 0.01), (255, 245, 210), hb + 0.6, hy)   # 口の奥の人の目
    B_(f + uh * 0.0, (0.1, 0.07, 0.03), (240, 160, 170), hb + 0.52, hy)                  # 鼻
    sh = {sd: tc + up * 0.3 + rt * sd * 0.38 for sd in (-1, 1)}
    for sd in (-1, 1):
        if pose == "reach" and sd > 0: hand = sh[sd] + _n(fw + up * 0.1) * 0.7
        elif pose == "wave" and sd > 0: hand = sh[sd] + up * 0.55 + rt * 0.25 * math.sin(t * 5) * wave + fw * 0.1
        elif pose == "lift": hand = head + rh * sd * 0.33 - uh * 0.05
        elif sit > 0: hand = sh[sd] + fw * 0.35 - up * 0.1
        else: hand = sh[sd] - up * 0.5 + fw * 0.2 * sw * -sd
        S_(sh[sd], hand, 0.2, 0.2, FUR2); B_(hand, (0.2, 0.2, 0.2), MITT, 0.05)
    return out

# ---------------- カメラ ----------------
def hand_box(pos, yaw, off, size=(0.1, 0.1, 0.16), col=(222, 200, 182), bias=0.6, pitch=0.0):
    fw = np.array([math.sin(yaw), 0, math.cos(yaw)]); rt = perp(fw)
    c = pos + rt * off[0] + np.array([0, off[1], 0]) + fw * off[2]
    return [(q, np.array(col, float), bias) for q in box_faces(c, size, yaw, pitch)]
CAR_ROT = lambda t: 0.6 * max(0.0, t - T_LIGHT)                # メリーゴーランドの回転角
def carousel_dyn(t):
    out = []
    if t < T_LIGHT: return out
    a0 = CAR_ROT(t)
    for k in range(6):                                          # 回る木馬
        a = a0 + 2 * math.pi * k / 6; x = R_CAR * 0.7 * math.sin(a); z = Z_CAR + R_CAR * 0.7 * math.cos(a)
        bob = 0.15 * math.sin(t * 3 + k)
        out += [(q, np.array((230, 225, 215), float), 0.0) for q in box_faces(np.array([x, 1.05 + bob, z]), (0.3, 0.45, 0.95), a + math.pi / 2)]
        out += [(q, np.array((200, 200, 205), float), 0.0) for q in box_faces(np.array([x, 2.2, z]), (0.05, 2.3, 0.05))]
    for k in range(20):                                         # 電球
        a = a0 * 0.3 + 2 * math.pi * k / 20
        on = (int(t * 6) + k) % 3 != 0
        out += [(q, np.array(LIGHTS[k % 5] if on else (80, 70, 60), float), 0.05) for q in box_faces(np.array([R_CAR * 0.98 * math.sin(a), 3.15, Z_CAR + R_CAR * 0.98 * math.cos(a)]), (0.12, 0.12, 0.12))]
    return out
def string_lights(t):
    out = []; on = t >= T_LIGHT
    for z in np.arange(2.0, ZM0 - 1, 3.0):
        for k in range(9):
            x = -3.0 + 0.75 * k; y = 3.4 - 0.35 * math.sin(math.pi * k / 8)
            lit = on and (int(t * 4) + k + int(z)) % 4 != 0
            out += [(q, np.array(LIGHTS[k % 5] if lit else (70, 60, 50), float), 0.05) for q in box_faces(np.array([x, y - 0.08, z]), (0.13, 0.13, 0.13))]
    return out

def coaster_dyn(t):
    """頭の上をジェットコースターが走り抜ける（ライトつき）"""
    out = []
    if not (T_COASTER[0] <= t < T_COASTER[1]): return out
    u = (t - T_COASTER[0]) / (T_COASTER[1] - T_COASTER[0])
    zc = z_run(T_COASTER[0]) + 25 - 50 * u
    for k in range(5):
        z = zc + 1.6 * k
        out += [(q, np.array((200, 40, 50), float), 0.0) for q in box_faces(np.array([0, 6.55, z]), (1.6, 0.6, 1.4))]
        out += [(q, np.array((255, 240, 180), float), 0.02) for q in box_faces(np.array([0, 6.3, z - 0.7]), (0.3, 0.15, 0.05))]
    return out
L0 = 1.6
LAG = ([RUN1, 4.0, 6.0, T_MAZE, FREEZE[0], RESUME, 14.0, TILT[1], HOLD_R[0], GLANCE[0], GLANCE[1], REACH[0], REACH[1], HOLD_R[1], T_GRAB - 0.25, T_GRAB, T_BREAK, T_BREAK + 1.0, T_FORK],
       [1.6, 2.8, 4.5, 5.0, 6.0, 6.0, 3.0, 3.5, 4.0, 3.5, 2.0, 0.9, 1.0, 4.5, 1.0, 0.45, 0.45, 4.5, 8.0])
MIRRORS = [(-1.4, -0.6, 2.4, 0.0), (1.5, 0.9, -2.3, 1.0), (-1.7, 1.6, 1.3, 2.0), (1.6, -1.2, 0.7, 3.0), (-0.9, 2.6, 3.0, 4.0), (1.0, 2.4, 3.6, 5.0)]   # (x, z(ZMFからの差), 向き, 位相)
REAL = 3                                                        # 本物（首をかしげる）

def camera(t):
    if t < RUN1:                                              # 冒頭
        pos = np.array([0.0, EYE + 0.01 * math.sin(t * 5), 0.0])
        kb = ease((t - T_BACK[0]) / (T_BACK[1] - T_BACK[0]))
        yaw = math.pi + math.pi * kb
        pitch = math.radians(4) * (1 - kb)
        seat = np.array([0.0, 0.75, Z_CAR + R_CAR * 0.7])          # 手前の木馬の上
        if t < T_JUMP[0]:
            y = math.pi                                           # 背中を向けて座っている → 首だけこちらへ回す
            p = seat; kw = dict(run=False, sit=1.0, head_yaw=math.pi * ease((t - T_HEAD[0]) / (T_HEAD[1] - T_HEAD[0])), tilt=0.3 * ease((t - T_HEAD[1]) / 0.2))
        elif t < T_JUMP[1]:
            u = ease((t - T_JUMP[0]) / (T_JUMP[1] - T_JUMP[0]))
            p = seat + np.array([0, 0.5 * math.sin(math.pi * u) - 0.75 * u, 0.6 * u]); y = 0.0; kw = dict(run=False, tilt=0.3)
        else:
            u = ease((t - T_JUMP[1]) / (T_FACE - T_JUMP[1]))
            a0 = seat + np.array([0, -0.75, 0.6]); tgt = np.array([0.0, 0, -0.65])
            p = a0 + (tgt - a0) * min(1.0, u) if t < T_BACK[0] else tgt + np.array([0, 0, -0.5 * ease((t - T_BACK[0]) / 0.4)])
            y = 0.0; kw = dict(run=t < T_FACE, phase=t * 2.6, pose="reach", tilt=0.3)
        figs = mascot_faces(p, y, t, hb=0.3 if t > T_FACE - 0.4 else 0.0, **kw)
        if T_FACE - 0.1 < t < T_BACK[0] + 0.1:
            sh = 0.04 * ease((t - (T_FACE - 0.1)) / 0.1); pos = pos + np.array([math.sin(t * 61) * sh, math.sin(t * 53) * sh, 0])
        return pos, yaw, pitch, 0.0, [("faces", figs)]
    if t < T_FORK:
        z = z_run(t); moving = not (FREEZE[0] - 0.2 < t < RESUME); hr = win_env(t, HOLD_R, 0.35)
        by, roll = run_bob(t, (0.08 + 0.04 * hr) if moving else 0.004, (3.0 * (1 + 0.5 * hr)) if moving else 1.0); dy, dp = hop(t, EV1)
        lat, droll, dyaw = carve(t, EV1); roll += droll; yaw = dyaw
        pos = np.array([lat * 0.9, EYE + by + dy, z])
        if ZB0 - 0.2 < z < ZB1 + 0.2:                          # 傾いた家：体ごと床に合わせて斜めになる（画面が傾く）
            a = slope_at(z) * ease((z - ZB0 + 0.2) / 0.8) * (1 - ease((z - ZB1 + 0.6) / 0.8))
            if abs(z - ZBM) < 0.6: a *= abs(z - ZBM) / 0.6
            roll += a * 0.4; pos[0] += -0.35 * math.sin(a) / math.sin(SLOPE)        # 低い側へ流されながら斜めに走る
        if GLANCE[0] <= t < GLANCE[1]:                          # 振り返る：スピードを上げてくる着ぐるみ
            yaw += math.radians(160) * math.sin(math.pi * (t - GLANCE[0]) / (GLANCE[1] - GLANCE[0]))
        if T_COASTER[0] - 0.1 <= t < T_COASTER[1] + 0.1: dp += math.radians(22) * win_env(t, T_COASTER, 0.2)   # 頭の上を見上げる
        if REACH[0] <= t < REACH[1]:                            # 手がのびてきて、ぐらつく
            roll += math.radians(6) * math.sin(t * 40) * win_env(t, REACH, 0.1)
        if FREEZE[0] <= t < FREEZE[1]:                         # 動くな：止まって、少しだけ見回す
            yaw += math.radians(18) * math.sin(math.pi * (t - FREEZE[0]) / (FREEZE[1] - FREEZE[0]) * 2) * 0.5
        if abs(t - T_REAL) < 0.6: yaw += math.radians(14) * math.sin(math.pi * (t - T_REAL + 0.6) / 1.2)   # 本物の方へ目が向く
        if T_GRAB - 0.3 <= t <= T_BREAK + 0.2:                   # 肩をつかまれ、振り返る → スマホを振って振り払う
            k = ease((t - (T_GRAB - 0.3)) / 0.3) * (1 - ease((t - T_BREAK) / 0.2))
            yaw = math.radians(165) * k; dp += math.radians(5) * k
            roll += math.radians(14) * math.sin(t * 31) * k * win_env(t, (T_GRAB + 0.2, T_BREAK - 0.1), 0.1)
            pos = pos + np.array([0.08 * math.sin(t * 27) * k, 0.06 * math.sin(t * 33) * k, 0])
        figs = []
        if ZM0 - 2 < z < ZM1 + 1.0 and t < RESUME + 0.8:        # 鏡の迷路の着ぐるみたち
            for i, (mx, mz, my, ph) in enumerate(MIRRORS):
                p = np.array([mx, 0, ZMF + mz])
                look = math.sin(t * 1.3 + ph) * 0.9
                tl = 0.5 * ease((t - (T_REAL - 0.3)) / 0.3) if i == REAL else 0.0
                figs += mascot_faces(p, my + look * 0.3, t, run=False, head_yaw=look * 0.6, tilt=tl, hb=0.0)
        else:
            lag = float(np.interp(t, *LAG))
            pose = "reach" if T_GRAB - 0.3 <= t < T_BREAK + 0.2 else "run"
            fast = win_env(t, (GLANCE[0], REACH[1]), 0.3)
            mp = np.array([0.1 * math.sin(t * 1.3), 0, z - lag])
            if ZB0 < z - lag < ZB1: mp[1] = 0.0
            figs = mascot_faces(mp, 0.0, t, phase=t * (1.7 + 1.3 * fast), pose="reach" if fast > 0.5 else pose, hb=0.3 if (T_GRAB - 0.4 < t < T_BREAK or GLANCE[0] < t < GLANCE[1]) else 0.0, tilt=0.25)
        if REACH[0] <= t < REACH[1]:                            # 横から手袋の手がのびてくる
            u = math.sin(math.pi * (t - REACH[0]) / (REACH[1] - REACH[0]))
            fwc = np.array([math.sin(yaw), 0, math.cos(yaw)])
            hp = pos + perp(fwc) * -(0.6 - 0.3 * u) + fwc * (0.25 + 0.15 * u) + np.array([0, -0.05, 0])
            figs += [(q, np.array(MITT, float), 0.6) for q in box_faces(hp, (0.28, 0.28, 0.3), yaw)]
            figs += seg_faces(hp - fwc * 0.6 - perp(fwc) * 0.2, hp, 0.2, 0.2, FUR2, 0.55)
        if T_GRAB - 0.1 <= t < T_BREAK:
            fwc = np.array([math.sin(yaw), 0, math.cos(yaw)])
            figs += [(q, np.array(MITT, float), 0.6) for q in box_faces(pos + perp(fwc) * -0.3 + fwc * 0.25 + [0, -0.3, 0], (0.18, 0.18, 0.2), yaw)]
        return pos, yaw, dp, roll, [("faces", figs)]
    if t < T_GO:                                             # 分かれ道
        u = t - T_FORK; yaw = 0.0
        if 0.5 < u < 1.5: yaw = -0.75 * math.sin(math.pi * (u - 0.5))         # 左：観覧車
        elif 1.6 < u < 2.6: yaw = 0.55 * math.sin(math.pi * (u - 1.6))       # 右：出口ゲート
        return np.array([0, EYE + 0.04 * math.sin(t * 7), ZF]), yaw, 0.0, 0.0, []
    s = s_right(t); moving = t < T_ARR                       # 出口ゲート → 外 → 振り返る
    by, roll = run_bob(t, 0.08 if moving else 0.006, 3.0 if moving else 1.0)
    pos = RIGHT.at(s) + [0, EYE + by, 0]
    dy, dp = hop(t, EVC); pos = pos + [0, dy, 0]
    yaw = RIGHT.yaw(s)
    kt = ease((t - T_TURNB[0]) / (T_TURNB[1] - T_TURNB[0])); yaw = yaw + (math.pi - yaw) * kt
    figs = []
    if t > T_TURNB[0] - 0.2:                                  # ゲートの向こうで手を振る → 頭を外す
        p = np.array([XG + 0.1, 0, ZG - 0.45])
        lift = 0.95 * ease((t - T_HEADOFF[0]) / (T_HEADOFF[1] - T_HEADOFF[0]))
        pose = "lift" if t >= T_HEADOFF[0] - 0.2 else "wave"
        figs.append(("faces", mascot_faces(p, 0.0, t, run=False, pose=pose, wave=win_env(t, T_WAVE, 0.3), tilt=0.25 * (1 - lift), head_lift=lift)))
    return pos, yaw, dp, roll if moving else 0.0, figs

# ---------------- レンダラー ----------------
def render3d(t):
    pos, yaw, pitch, roll, figs = camera(t)
    figs = figs + [("faces", carousel_dyn(t)), ("faces", string_lights(t)), ("faces", coaster_dyn(t))]
    f = F0 * (1 - 0.12 * win_env(t, HOLD_R, 0.35))
    power = 0.75 if t >= T_LIGHT else 0.45
    if ZM0 < pos[2] < ZM1 and t < T_FORK: power *= 0.85
    img = Image.new("RGB", (RW, RH), (0, 0, 0)); d0 = ImageDraw.Draw(img)
    for y in range(RH):
        k = y / RH
        d0.line([(0, y), (RW, y)], fill=(int(10 + 12 * k), int(8 + 10 * k), int(22 + 16 * k)))
    d = ImageDraw.Draw(img); cam = (pos, yaw, pitch, roll)
    fc = np.array([14, 12, 22], float)
    draw_layer(d, STATIC[1][0], STATIC[1][1] * power, STATIC[1][2], cam, f, fc)
    V3, C3, N3 = STATIC[3]; C3 = C3 * power
    mf = [q for fg in figs for q in fg[1]]
    B3 = np.zeros(len(V3))
    if mf:
        MV = np.array([np.array(e[0], float) for e in mf]); MC = np.array([e[1] for e in mf], float) * (0.6 + 0.4 * power)
        MB = np.array([e[2] if len(e) > 2 else 0.0 for e in mf])
        B3 = np.concatenate([B3, MB])
        n = np.cross(MV[:, 1] - MV[:, 0], MV[:, 2] - MV[:, 0]); nn = np.linalg.norm(n, axis=1); nn[nn == 0] = 1
        V3, C3, N3 = np.concatenate([V3, MV]), np.concatenate([C3, MC]), np.concatenate([N3, n / nn[:, None]])
    draw_layer(d, V3, C3, N3, cam, f, fc, B3)
    return img

def summary():
    return (f"尺 {DUR:.2f}s / 顔 {T_FACE:.2f} / 障害物 {[e[0] for e in EV1]} / 迷路 {T_MAZE:.2f}（入口 {ZM0:.0f}m）動くな {FREEZE[0]:.2f}-{FREEZE[1]:.2f} 本物 {T_REAL:.2f} 傾ける {TILT[0]:.2f}-{TILT[1]:.2f} 長押し {HOLD_R[0]:.2f}-{HOLD_R[1]:.2f}"
            f" / つかまれる {T_GRAB:.2f} 振り払う {T_BREAK:.2f} / 分かれ道 {T_FORK:.2f} / ゲートへ {T_GO:.2f} 鎖 {T_DUCKG:.2f} 着く {T_ARR:.2f}"
            f" 手を振る {T_WAVE[0]:.2f} 頭を外す {T_HEADOFF[0]:.2f} 成功 {T_SUCCESS:.2f}")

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
