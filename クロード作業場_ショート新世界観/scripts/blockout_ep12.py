"""逃走POV 第12話：団地の夜×隣の住人 ブロックアウト

夜の団地の外廊下。自分の部屋の鍵を探していると隣のドアが開き、タッパーを抱えた隣の住人が「おかえりなさい」→ 一気に目の前へ。
外廊下を逃げる（障害物3つ）→ エレベーターに飛び込み「連打で『閉』」→ 下の階で扉が開くと、もう目の前に立っている → 飛び出す → 肩をつかまれて連打。
分かれ道はどちらも失敗：左＝屋上（給水タンクの陰で長押し → 見上げるとタンクの上から逆さまの笑顔 → DEAD → 巻き戻し）
                     右＝空き部屋（連打で鍵・チェーン →「おすそわけ、置いておきますね」→ 振り返るとベランダの仕切り板が破られ、窓の外に笑顔 →「逃走失敗。」）
  python3 blockout_ep12.py --clean <出力mp4> <開始秒> <終了秒>
  python3 blockout_ep12.py --sheet <出力png> t1 t2 ...
  python3 blockout_ep12.py --summary
"""
import math, subprocess, sys
import numpy as np
from PIL import Image, ImageDraw

RW, RH = 540, 960
F0 = (RW / 2) / math.tan(math.radians(70) / 2)
EYE = 1.6
FOG = np.array([40, 44, 52], float)
LIGHT = np.array([0.2, 0.95, -0.2]); LIGHT /= np.linalg.norm(LIGHT)
FAR = 55.0
SPEED = 6.5; BOOST = 0.13
WL, WR = -1.3, 1.3                    # 外廊下：左は部屋の壁（ドアが並ぶ）、右は腰までのコンクリートの手すり壁
CEIL = 2.5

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
T_KEY = (0.0, 0.95)                   # 自分の部屋のドアの前で鍵を探す（手元）
X_START = -0.25
Z_NB = -3.2                           # 隣の部屋のドア
T_CREAK = (0.7, 1.2)                  # 隣のドアがギィ…と開く
T_TURN0 = (0.95, 1.35)                # 隣の方を向く
T_PEEK = (1.15, 1.6)                  # 顔を出す「おかえりなさい」
T_TILT = (1.6, 1.95)                  # 笑顔のまま首をかしげる
T_STEP = (1.95, 2.2)                  # 廊下へ出てくる
T_FACE = 2.75                         # タッパーを差し出しながら一気に目の前へ
T_BACK = (2.8, 3.15)                  # 振り返る
RUN1 = 3.2
TAP1 = (3.8, 5.2)
EV1 = [(6.8, "jump"), (9.8, "right"), (12.8, "duck"), (15.8, "jump")]   # 三輪車／左に出た洗濯機と植木鉢／物干し竿／段ボールと新聞の束
EV1_KIND = ["tricycle", "washer_l", "laundry", "boxes"]
T_EL0 = 17.4                          # エレベーターへ飛び込む
T_EL1 = 18.0
T_SPIN = (18.0, 18.45)                # 振り返って扉の方を向く
TAPCLOSE = (18.6, 20.6)               # 「連打で『閉』を押せ！」
T_NB_DOOR = 19.55                     # 扉のすき間に笑顔とタッパー
T_SHUT = 20.6                         # ギリギリで閉まる
T_DESC = (20.75, 22.2)                # 下へ
T_OPEN = (22.25, 22.65)               # 扉が開く……目の前に、もう立っている「おすそわけ」
T_OUT = (23.15, 23.7)                 # 飛び出す
EV2 = [(25.6, "jump"), (31.0, "jump")]                                    # 倒れた傘立て／子ども用プール
EV2_KIND = ["umbrella", "pool"]
HOLD_R = (26.8, 29.9)                 # 「右画面を長押し！」全力で走れ
T_GRAB = 32.4                         # 肩をつかまれる（スロー＋連打）
T_BREAK = 33.3
T_FORK = 36.4
T_WRONG = T_FORK + 3.5                # 左（屋上）へ

def v_main(t, s):
    if t < RUN1: return 0.0
    v = SPEED * ease((t - RUN1) / 0.45)
    v *= 1 + BOOST * win_env(t, TAP1)
    if t > T_EL0 - 0.7: v *= max(0.25, 1 - (t - (T_EL0 - 0.7)) / 0.7 * 0.75)
    return v
MA_T, MA_S = simulate(0, T_EL0 + 0.01, v_main)
def z_runA(t): return float(np.interp(t, MA_T, MA_S))
ZE = z_runA(T_EL0) + 0.15                 # エレベーターの扉（左の壁）
XCAR = -2.3                               # かごの中で立つ位置
Z_B0 = ZE + 1.1
def v_b(t, s):
    if t < T_OUT[1]: return 0.0
    v = SPEED * (0.55 + 0.45 * ease((t - T_OUT[1]) / 0.5))
    v *= 1 + 0.75 * win_env(t, HOLD_R, 0.4)
    v *= 1 - 0.85 * win_env(t, (T_GRAB - 0.1, T_BREAK - 0.1), 0.2)
    v *= 1 + 0.3 * win_env(t, (T_BREAK, T_BREAK + 0.7), 0.2)
    if t > T_FORK - 1.8: v *= max(0.0, 1 - (t - (T_FORK - 1.8)) / 1.8)
    return v
MB_T, MB_S = simulate(T_OUT[1], T_FORK + 0.1, v_b, s0=Z_B0)
def z_runB(t): return float(np.interp(t, MB_T, MB_S))
STOP_Z = z_runB(T_FORK)
OFF = 1.0
P0 = np.array([0, 0, STOP_Z]); FZ = STOP_Z + OFF            # 突き当たりの壁は z=FZ+0.5
ZEND = FZ + 0.5
def perp(d): return np.array([d[2], 0, -d[0]])

# 左（ハズレ）：階段を上がって屋上へ → 給水タンクの陰に隠れる
XS = -0.7                                  # 階段の通り道
ROOF = 3.0
TZ = FZ + 8.6; TX = -4.2                    # 給水タンクの中心
T_LEG, T_BOT, T_TOP = 1.0, 1.0, 3.3          # 架台の高さ・タンクの下・上（屋上面から）
HIDE = np.array([TX, ROOF, TZ + 1.1 + 0.4])
WRONG_PTS = [P0, np.array([XS, 0, FZ - 0.2]), np.array([XS, 0, ZEND + 0.3]), np.array([XS, ROOF, ZEND + 4.8]),
             np.array([XS, ROOF, ZEND + 6.0]), np.array([-1.6, ROOF, TZ + 1.5]), HIDE]
def v_wrong(t, s):
    if s >= S_STOPW: return 0.0
    v = SPEED * ease((t - T_WRONG) / 0.5)
    if OFF + 1.0 < s < OFF + 7.5: v = min(v, 3.6)                # 階段
    if s > S_STOPW - 1.5: v = min(v, max(0.5, (S_STOPW - s) * 2.2))
    return v
class Path:
    def __init__(self, pts):
        self.p = [np.asarray(p, float) for p in pts]; self.seg = [np.linalg.norm(b - a) for a, b in zip(self.p, self.p[1:])]
        self.L = sum(self.seg)
    def at(self, s):
        if s < 0: a, b = self.p[0], self.p[1]; return a + (b - a) / np.linalg.norm(b - a) * s
        for a, b, L in zip(self.p, self.p[1:], self.seg):
            if s <= L: return a + (b - a) * (s / L)
            s -= L
        a, b = self.p[-2], self.p[-1]; return b + (b - a) / np.linalg.norm(b - a) * s
    def yaw(self, s, look=1.5):
        d = self.at(min(self.L, s + look)) - self.at(max(0, s - 0.5))
        if abs(d[0]) + abs(d[2]) < 1e-6: d = self.p[-1] - self.p[-2]
        return math.atan2(d[0], d[2])
WRONG = Path(WRONG_PTS)
S_STOPW = WRONG.L
WR_T, WR_S = simulate(T_WRONG, T_WRONG + 12, v_wrong)
def s_wrong(t): return float(np.interp(t, WR_T, WR_S))
T_ARRW = first_reach(WR_T, WR_S, S_STOPW)
T_INW = (T_ARRW, T_ARRW + 0.6)                   # タンクに背中をつけてしゃがむ
HOLD = (T_INW[1] + 0.15, T_INW[1] + 3.0)         # 「長押しで、息を止めろ！」
T_STEPSW = (HOLD[0] + 0.2, HOLD[1] - 0.6)        # ペタペタ……近づいてくる → 止まる
T_LOOKW = (HOLD[1] + 0.15, HOLD[1] + 1.35)       # ゆっくり見上げる
T_HANG = T_LOOKW[1] - 0.45                       # タンクの上から逆さまの笑顔
T_DROPW = T_LOOKW[1] + 0.9                       # 落ちてくる
DROP_DUR = 0.16
T_DEAD = T_DROPW + DROP_DUR + 0.2
T_REW = T_DEAD + 1.3
T_CORRECT = T_REW + 2.0                          # 右（空き部屋）へ

# 右：突き当たりの空き部屋に飛び込む → 連打で鍵・チェーン → 声 → 振り返ると窓の外に笑顔
XD = 0.65                                        # 空き部屋のドア
ZWIN = ZEND + 6.2                                # 掃き出し窓
RIGHTP = Path([P0, np.array([XD, 0, FZ - 0.2]), np.array([XD, 0, ZEND + 0.3]), np.array([XD, 0, ZEND + 6.0])])
S_STOPC = OFF + 0.7 + 0.2 + 1.9
def v_right(t, s):
    if s >= S_STOPC: return 0.0
    v = SPEED * ease((t - T_CORRECT) / 0.5)
    if s > OFF + 0.4: v = min(v, 3.0)
    if s > S_STOPC - 1.0: v = min(v, max(0.5, (S_STOPC - s) * 2.6))
    return v
CR_T, CR_S = simulate(T_CORRECT, T_CORRECT + 10, v_right)
def s_correct(t): return float(np.interp(t, CR_T, CR_S))
T_ARRC = first_reach(CR_T, CR_S, S_STOPC)
T_TURNC = (T_ARRC + 0.05, T_ARRC + 0.5)          # 振り返ってドアを閉める
TAPLOCK = (T_TURNC[1] + 0.1, T_TURNC[1] + 1.7)    # 「連打で、鍵をかけろ！」（鍵 → チェーン）
T_LOCKED = TAPLOCK[1] - 0.5
T_CHAIN = TAPLOCK[1]
T_VOICE = T_CHAIN + 1.0                          # ドアの外「おすそわけ、置いておきますね」
T_STEPSR = (T_VOICE + 1.4, T_VOICE + 3.0)        # 足音が遠ざかる
T_TURNR = (T_STEPSR[1] + 0.4, T_STEPSR[1] + 1.7) # ほっとして、ゆっくり振り返る
T_SEEN = T_TURNR[1] - 0.3                        # 窓の外に笑顔
T_SLIDE = (T_TURNR[1] + 0.9, T_TURNR[1] + 1.3)   # 窓が、すっと開く
T_RUSH = T_SLIDE[1] + 0.05                       # 一気に目の前へ
RUSH_DUR = 0.3
T_FAIL = T_RUSH + RUSH_DUR + 0.15                # 暗転 →「逃走失敗。」
DUR = T_FAIL + 5.0
TAP_WINDOWS = [TAP1]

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
    add_face(1, [(x, y, z), (x + s, y, z), (x + s, y, z + s), (x, y, z + s)], tuple(c + 5 * g for c in col))

FLOORC, WALLC, CEILC, LAMP = (120, 122, 118), (178, 176, 166), (160, 160, 156), (240, 250, 238)
DOORC = (95, 115, 105)                 # くすんだ緑の鉄の扉
Z_BACK = -9.0                          # 外廊下の後ろの端
DOORS = [z for z in np.arange(Z_NB - 4.0, ZEND - 1.5, 4.0) if abs(z - ZE) > 1.8]
def unit_door(z, sign=1):
    box(3, (WL + 0.03, 1.0, z), (0.06, 2.0, 0.85), DOORC)
    box(3, (WL + 0.07, 1.0, z + 0.3), (0.04, 0.05, 0.12), (190, 190, 180))        # ノブ
    box(3, (WL + 0.06, 1.75, z), (0.02, 0.1, 0.25), (230, 230, 220))              # 表札
    box(3, (WL + 0.06, 1.42, z - 0.25), (0.02, 0.04, 0.12), (40, 40, 40))         # 新聞受け
    box(3, (WL + 0.08, 1.5, z + 1.25), (0.12, 0.6, 0.45), (150, 150, 140))        # メーターボックス
    box(3, (WL + 0.03, 1.55, z - 1.3), (0.05, 0.5, 0.7), (70, 80, 90))            # 格子の小窓
    for k in range(4): box(3, (WL + 0.07, 1.55, z - 1.6 + 0.2 * k), (0.03, 0.5, 0.03), (150, 150, 145))
# 床・天井・壁
for x in (-1.3, 0.0):
    for z in np.arange(Z_BACK, ZEND, 1.3): tile(x, z, FLOORC, 1.3)
aabb(1, WL, WR, CEIL, CEIL + 0.1, Z_BACK, ZEND, CEILC, seg=3.0)
for z in np.arange(Z_BACK + 1.0, ZEND - 0.5, 4.0): box(3, (0.2, CEIL - 0.03, z + 1.0), (0.18, 0.05, 1.1), LAMP)       # 蛍光灯
holes = [(ZE - 0.6, ZE + 0.6)] + [(z - 0.43, z + 0.43) for z in DOORS]
def left_wall(z0, z1):
    cuts = sorted([h for h in holes if h[1] > z0 and h[0] < z1])
    a = z0
    for h0, h1 in cuts:
        if h0 > a: aabb(3, WL - 0.2, WL, 0, CEIL, a, h0, WALLC, seg=2.0)
        aabb(3, WL - 0.2, WL, 2.1, CEIL, h0, h1, WALLC)
        if (h0, h1) != holes[0]: aabb(3, WL - 0.25, WL - 0.2, 0, 2.1, h0, h1, (60, 60, 60))   # ドアの奥
        a = h1
    if a < z1: aabb(3, WL - 0.2, WL, 0, CEIL, a, z1, WALLC, seg=2.0)
left_wall(Z_BACK, ZEND)
for z in DOORS: unit_door(z)
aabb(3, WR, WR + 0.15, 0, 1.05, Z_BACK, ZEND, (165, 163, 155), seg=2.0)                         # 手すり壁
box(3, (WR + 0.05, 1.1, (Z_BACK + ZEND) / 2), (0.08, 0.06, ZEND - Z_BACK), (130, 110, 90))     # 手すり
for z in np.arange(Z_BACK, ZEND, 3.0): box(3, (WR + 0.08, 1.8, z), (0.12, 1.4, 0.25), (165, 163, 155))   # 柱
aabb(3, WL, WR, 0, CEIL, Z_BACK - 0.2, Z_BACK, WALLC)
# 外：向かいの棟（窓の明かり）・地面・街灯
for z in np.arange(Z_BACK - 10, ZEND + 30, 6.0):
    box(3, (30.0, 8.0, z + 3), (8.0, 28.0, 6.0), (40, 42, 48))
    for fl in range(7):
        r = np.random.default_rng(abs(int(z * 13 + fl)) + 7)
        if r.uniform() < 0.45: box(3, (25.9, 1.5 + 3.0 * fl - 4.0, z + 3 + r.uniform(-1.5, 1.5)), (0.05, 0.9, 1.4), (250, 225, 160))
for z in np.arange(Z_BACK - 10, ZEND + 30, 6.0):
    add_face(1, [(1.6, -12.0, z), (26, -12.0, z), (26, -12.0, z + 6), (1.6, -12.0, z + 6)], (30, 32, 34))
for z in np.arange(Z_BACK, ZEND + 20, 14.0): box(3, (12.0, -7.5, z), (0.4, 9.0, 0.4), (90, 90, 90)); box(3, (11.4, -3.0, z), (1.2, 0.2, 0.4), (255, 235, 190))
aabb(3, 1.45, 1.55, -12.0, 0.0, Z_BACK, ZEND, (150, 148, 140), seg=6.0)                           # 外壁（下の階）
# エレベーター（左の壁、扉の内側にかご）
aabb(3, -3.4, -3.2, 0, 2.3, ZE - 1.0, ZE + 1.0, (175, 168, 150))                                  # かごの奥の壁
for sd in (-1, 1): aabb(3, -3.3, WL - 0.2, 0, 2.3, ZE + sd * 1.0 - (0.1 if sd > 0 else 0) , ZE + sd * 1.0 + (0.1 if sd < 0 else 0), (175, 168, 150))
aabb(1, -3.3, WL - 0.2, 2.3, 2.35, ZE - 1.0, ZE + 1.0, (200, 196, 180))
for x in np.arange(-3.3, WL - 0.2, 0.7):
    for z in np.arange(ZE - 1.0, ZE + 1.0, 0.7): tile(x, z, (90, 85, 80), 0.7, 0.004)
box(3, (-2.3, 2.28, ZE), (0.6, 0.03, 0.6), (250, 250, 235))                                      # かごの明かり
PANEL = np.array([WL - 0.25, 1.15, ZE + 0.85])                                                     # ボタンの盤（扉の右、内側）
box(3, PANEL, (0.03, 0.5, 0.16), (190, 190, 192))
for k in range(5): box(3, PANEL + [-0.02, 0.18 - 0.08 * k, 0], (0.01, 0.045, 0.05), (235, 235, 225))
box(3, (WL - 0.03, 2.25, ZE), (0.04, 0.12, 0.5), (40, 40, 40))                                   # 外の階数表示
# 突き当たり：左に屋上への階段、右に空き部屋のドア
aabb(3, -0.1, 0.2, 0, CEIL, ZEND, ZEND + 0.2, WALLC); aabb(3, 1.1, WR, 0, CEIL, ZEND, ZEND + 0.2, WALLC)
aabb(3, 0.2, 1.1, 2.05, CEIL, ZEND, ZEND + 0.2, WALLC)
box(3, (1.05, 1.55, ZEND - 0.02), (0.08, 0.06, 0.02), (200, 200, 190))
aabb(3, WL, -0.1, 2.05, CEIL, ZEND, ZEND + 0.2, WALLC)                                              # 階段の入口の上
aabb(3, WL - 0.2, WL, 0, 5.8, ZEND, ZEND + 5.0, WALLC); aabb(3, -0.12, 0.0, 0, 5.8, ZEND, ZEND + 5.0, WALLC)   # 階段室の壁
aabb(1, WL, -0.1, 5.6, 5.7, ZEND, ZEND + 5.0, CEILC)
for k in range(16):                                                                                  # 階段（コンクリート）
    y = ROOF * (k + 1) / 16; z = ZEND + 0.3 + 4.5 * k / 16
    box(3, (-0.65, y / 2, z + 0.14), (1.2, y, 0.28), (130, 130, 126))
box(3, (-0.12, 1.0, ZEND + 1.0), (0.04, 0.04, 4.5), (110, 110, 110))
box(3, (-0.65, 5.5, ZEND + 3.0), (0.1, 0.05, 0.6), LAMP)
box(3, (-1.0, 0.8, ZEND + 0.25), (0.02, 0.25, 0.4), (40, 120, 70))                                   # 「屋上」の札
# 屋上
for x in np.arange(-14, -0.1, 2.0):
    for z in np.arange(ZEND, ZEND + 16, 2.0):
        if x >= WL - 0.2 and z < ZEND + 4.8: continue
        tile(x, z, (95, 96, 98), 2.0, ROOF)
for x in np.arange(-0.1, 6.0, 2.0):
    for z in np.arange(ZEND, ZEND + 16, 2.0): tile(x, z, (95, 96, 98), 2.0, ROOF + 0.005)
aabb(3, -14, 6.0, ROOF, ROOF + 0.9, ZEND + 16, ZEND + 16.2, (150, 150, 145), seg=4.0)                  # パラペット
aabb(3, -14.2, -14, ROOF, ROOF + 0.9, ZEND, ZEND + 16, (150, 150, 145), seg=4.0)
aabb(3, 6.0, 6.2, ROOF, ROOF + 0.9, ZEND, ZEND + 16, (150, 150, 145), seg=4.0)
aabb(3, -14, 6.0, ROOF, ROOF + 0.9, ZEND - 0.2, ZEND, (150, 150, 145), seg=4.0)
for sd in (-1, 1):
    for sz in (-1, 1): box(3, (TX + sd * 0.9, ROOF + T_LEG / 2, TZ + sz * 0.9), (0.12, T_LEG, 0.12), (120, 110, 100))
box(3, (TX, ROOF + T_LEG + 0.03, TZ), (2.4, 0.06, 2.4), (120, 110, 100))
aabb(3, TX - 1.2, TX + 1.2, ROOF + T_BOT, ROOF + T_TOP, TZ - 1.1, TZ + 1.1, (190, 192, 188), seg=1.2)   # 給水タンク
box(3, (TX + 1.25, ROOF + 2.0, TZ), (0.06, 2.6, 0.4), (120, 120, 118))                                 # はしご
for x in (-9.0, 3.0): box(3, (x, ROOF + 0.6, ZEND + 11.0), (1.6, 1.2, 1.0), (150, 150, 150))           # 室外機
box(3, (-7.0, ROOF + 4.0, ZEND + 15.0), (0.3, 8.0, 0.3), (110, 110, 110))                              # アンテナ
# 空き部屋（ドアの奥、z>ZEND・x 0〜4）
RX0, RX1 = 0.0, 4.0; RC = 2.4
for x in np.arange(RX0, RX1, 1.0):
    for z in np.arange(ZEND, ZWIN, 1.0): tile(x, z, (115, 95, 75) if z > ZEND + 2.0 else (95, 95, 90), 1.0, 0.003)
aabb(1, RX0, RX1, RC, RC + 0.05, ZEND, ZWIN, (175, 172, 165), seg=2.0)
aabb(3, RX1, RX1 + 0.15, 0, RC, ZEND, ZWIN, (190, 185, 170), seg=2.0)
aabb(3, 0.0, 0.12, 0, RC, ZEND + 0.2, ZEND + 2.2, (190, 185, 170))                                    # 玄関の左の壁
aabb(3, 1.3, 1.42, 0, RC, ZEND + 0.2, ZEND + 2.2, (190, 185, 170))                                    # 右の壁（玄関〜廊下）
aabb(3, 1.42, RX1, 0, RC, ZEND + 2.2, ZEND + 2.32, (190, 185, 170))
box(3, (0.6, 0.08, ZEND + 1.0), (1.1, 0.16, 0.05), (140, 140, 132))                                    # 上がりかまち
aabb(3, -0.12, RX0, 0, RC, ZEND + 2.2, ZWIN, (190, 185, 170), seg=2.0)
for x0, x1 in ((RX0, 0.3), (RX1 - 0.3, RX1)): aabb(3, x0, x1, 0, RC, ZWIN, ZWIN + 0.12, (190, 185, 170))
aabb(3, RX0, RX1, 2.05, RC, ZWIN, ZWIN + 0.12, (190, 185, 170))
for x in (0.3, 2.0, 3.7): box(3, (x, 1.03, ZWIN + 0.05), (0.06, 2.05, 0.06), (160, 160, 165))        # 窓の枠
box(3, (2.0, 0.03, ZWIN + 0.05), (3.4, 0.06, 0.08), (160, 160, 165))
box(3, (0.55, 1.1, ZWIN - 0.05), (0.45, 2.0, 0.04), (170, 160, 135))                                   # 片側に寄せたカーテン
box(3, (2.6, 0.35, ZEND + 4.6), (0.9, 0.7, 0.5), (130, 110, 80))                                       # 置いていかれた段ボール
ZBAL = ZWIN + 1.3
for x in np.arange(RX0 - 1.0, RX1 + 3.0, 1.0):
    for z in np.arange(ZWIN, ZBAL, 0.65): tile(x, z, (105, 105, 100), 1.0, 0.002)
aabb(3, RX0 - 1.0, RX1 + 3.0, 0, 1.1, ZBAL, ZBAL + 0.12, (165, 163, 155), seg=2.0)                    # ベランダの手すり壁
for k in range(4):                                                                                    # 破られた仕切り板（右）
    r = np.random.default_rng(k)
    box(3, (RX1 + 0.1, 0.3 + 0.55 * k, ZWIN + 0.25 + r.uniform(0, 0.15)), (0.03, 0.35, 0.35), (225, 225, 215))
for k in range(5):
    r = np.random.default_rng(10 + k)
    box(3, (RX1 - 0.4 + r.uniform(-0.4, 0.4), 0.02, ZWIN + 0.4 + r.uniform(0, 0.6)), (0.3, 0.02, 0.22), (225, 225, 215), r.uniform(0, 3))
box(3, (RX1 + 0.1, 1.0, ZBAL - 0.2), (0.03, 2.0, 0.3), (225, 225, 215))
box(3, (1.0, 1.8, ZWIN + 0.8), (2.5, 0.03, 0.03), (150, 150, 150))                                     # 物干し竿
aabb(3, -100, 100, -13, -12.99, -100, -99, (0, 0, 0))

# 障害物
def ob(kind, c):
    if kind == "tricycle":   # 外廊下に出しっぱなしの三輪車（跳ぶ）
        box(3, c + [0, 0.28, 0], (0.12, 0.06, 0.7), (200, 40, 40))
        box(3, c + [0, 0.18, 0.4], (0.08, 0.36, 0.36), (25, 25, 28))
        for sd in (-1, 1): box(3, c + [sd * 0.25, 0.12, -0.25], (0.06, 0.24, 0.24), (25, 25, 28))
        box(3, c + [0, 0.42, -0.1], (0.28, 0.06, 0.2), (240, 200, 40))
        box(3, c + [0, 0.55, 0.38], (0.45, 0.04, 0.04), (200, 200, 205))
        box(3, c + [0.5, 0.18, 0.1], (0.4, 0.36, 0.3), (60, 140, 220))                         # バケツとおもちゃ
        box(3, c + [-0.55, 0.12, -0.1], (0.5, 0.24, 0.3), (240, 150, 40))
    elif kind == "washer_l":  # 左に出た洗濯機と植木鉢（右へよける）
        box(3, (WL + 0.38, 0.5, c[2]), (0.7, 1.0, 0.65), (230, 230, 225))
        box(3, (WL + 0.38, 1.02, c[2]), (0.5, 0.04, 0.45), (180, 190, 200))
        for k in range(3): box(3, (-0.35 + 0.25 * k, 0.25, c[2] + 0.5 - 0.3 * k), (0.32, 0.5, 0.32), (150, 85, 55))
        for k in range(3): box(3, (-0.35 + 0.25 * k, 0.65, c[2] + 0.5 - 0.3 * k), (0.4, 0.4, 0.4), (50, 110, 50))
        box(3, (0.1, 0.35, c[2] - 0.6), (0.4, 0.7, 0.4), (60, 60, 64))                          # ゴミ箱
    elif kind == "laundry":   # 低く渡した物干し竿と洗濯物（しゃがむ）
        box(3, c + [0, 1.45, 0], (WR - WL, 0.04, 0.04), (180, 180, 185))
        for k, col in enumerate([(230, 230, 225), (120, 150, 200), (240, 200, 210), (200, 200, 120)]):
            box(3, c + [-0.9 + 0.6 * k, 1.15, 0.02], (0.45, 0.6, 0.02), col)
    elif kind == "boxes":     # 引っ越しの段ボールと新聞の束（跳ぶ）
        for k in range(4): box(3, c + [-0.9 + 0.6 * k, 0.22, 0.1 * (k % 2)], (0.55, 0.44, 0.45), (170, 130, 85), 0.15 * k)
        box(3, c + [0.3, 0.52, 0.05], (0.4, 0.16, 0.3), (225, 222, 210))
        for k in range(3): box(3, c + [-0.4 + 0.25 * k, 0.5, 0.0], (0.02, 0.02, 0.46), (200, 180, 120))
    elif kind == "umbrella":  # 倒れた傘立てと散らばった傘（跳ぶ）
        box(3, c + [-0.5, 0.15, 0], (0.3, 0.3, 0.6), (70, 90, 120), 1.2)
        for k, col in enumerate([(30, 30, 34), (200, 40, 50), (240, 240, 235), (40, 90, 160), (230, 190, 40)]):
            box(3, c + [-0.9 + 0.45 * k, 0.12 + 0.05 * (k % 2), 0.1 * (k % 3)], (0.08, 0.08, 0.95), col, 0.5 + 0.35 * k)
    elif kind == "pool":      # 空気の入った子ども用プール（跳ぶ）
        box(3, c + [0, 0.18, 0], (2.2, 0.36, 1.1), (60, 170, 220))
        box(3, c + [0, 0.2, 0], (1.9, 0.33, 0.85), (230, 240, 245))
        box(3, c + [0.5, 0.45, 0.1], (0.3, 0.3, 0.3), (240, 200, 40))
for (t, k), nm in zip(EV1, EV1_KIND): ob(nm, np.array([0, 0, z_runA(t)]))
for (t, k), nm in zip(EV2, EV2_KIND): ob(nm, np.array([0, 0, z_runB(t)]))

def build_static():
    out = {}
    for k, faces in LAYERS.items():
        if not faces: continue
        V = np.array([f[0] for f in faces]); C = np.array([f[1] for f in faces])
        n = np.cross(V[:, 1] - V[:, 0], V[:, 2] - V[:, 0]); nn = np.linalg.norm(n, axis=1); nn[nn == 0] = 1
        out[k] = (V, C, n / nn[:, None])
    return out
STATIC = build_static()

# ---------------- 隣の住人 ----------------
CARD, APRON, DOT, SKIRT, SAND = (150, 135, 112), (190, 110, 130), (235, 205, 215), (85, 62, 55), (95, 75, 62)
SKIN, HAIR = (214, 206, 196), (150, 146, 140)
TUPP, LID, NIMONO = (228, 232, 226), (90, 150, 200), (120, 75, 40)
def seg_faces(a, b, w, d, col, bias=0.0):
    a, b = np.asarray(a, float), np.asarray(b, float); ax = b - a; L = np.linalg.norm(ax) + 1e-9; ax = ax / L
    ref = np.array([0, 1.0, 0]) if abs(ax[1]) < 0.9 else np.array([1.0, 0, 0])
    u = np.cross(ax, ref); u /= np.linalg.norm(u); v = np.cross(ax, u)
    c = (a + b) / 2
    P = [c + ax * sx * L / 2 + u * sy * w / 2 + v * sz * d / 2 for sx in (-1, 1) for sy in (-1, 1) for sz in (-1, 1)]
    return [([P[i] for i in q], np.array(col, float), bias) for q in [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]]
def _n(v): v = np.asarray(v, float); return v / (np.linalg.norm(v) + 1e-9)
def tupp_faces(c, yaw, bias):
    out = [(q, np.array(TUPP, float), bias) for q in box_faces(c, (0.24, 0.1, 0.18), yaw)]
    out += [(q, np.array(LID, float), bias + 0.02) for q in box_faces(c + [0, 0.06, 0], (0.25, 0.02, 0.19), yaw)]
    out += [(q, np.array(NIMONO, float), bias + 0.03) for q in box_faces(c + [0, 0.0, 0], (0.2, 0.05, 0.185), yaw)]
    return out
def neighbor_faces(pos, yaw, t, phase=0.0, run=True, pose="hold", pk=0.0, hb=0.0, tilt=0.0, crouch=0.0, lean=0.0):
    """pose: hold（胸の前でタッパーを抱える）／offer（両手で差し出す）／reach（右手を伸ばし、左手にタッパー）"""
    out = []
    fw = np.array([math.sin(yaw), 0, math.cos(yaw)]); rt = perp(fw); up = np.array([0, 1.0, 0])
    ub = up * math.cos(lean) + fw * math.sin(lean); fb = fw * math.cos(lean) - up * math.sin(lean)
    def B_(c, size, col, bias=0.0, pitch=0.0):
        out.extend((q, np.array(col, float), bias) for q in box_faces(np.asarray(c, float), size, yaw, pitch))
    def S_(a, b, w, d, col, bias=0.0): out.extend(seg_faces(a, b, w, d, col, bias))
    sw = math.sin(phase * 2 * math.pi) if run else 0.0
    pos = np.asarray(pos, float) + up * (0.05 * abs(sw) if run else 0.0) - up * crouch
    hip = pos + up * 0.86
    for sd in (-1, 1):                                       # 脚（ふくらはぎ・サンダル）
        h = hip + rt * sd * 0.1
        knee = h + (-up * 0.42 + fw * 0.24 * sw * sd) if run else h - up * 0.42 + fw * 0.4 * crouch
        foot = knee + (-up * 0.4 - fw * 0.15 * max(0, -sw * sd)) if run else knee - up * 0.4
        S_(knee, foot, 0.09, 0.1, SKIN); B_(foot + fw * 0.05 + up * 0.02, (0.1, 0.04, 0.24), SAND)
    B_(hip - up * 0.22 + fw * 0.0, (0.4, 0.5, 0.3), SKIRT)                                    # 長いスカート
    tc = hip + ub * 0.28
    B_(tc, (0.42, 0.58, 0.26), CARD, 0.0, lean)                                               # 毛玉のついたカーディガン
    B_(tc + fb * 0.13 - ub * 0.12, (0.34, 0.62, 0.02), APRON, 0.03, lean)                     # 花柄のエプロン
    for i in range(6): B_(tc + fb * 0.142 - ub * (0.38 - 0.13 * i) + rt * (0.09 if i % 2 else -0.08), (0.04, 0.04, 0.01), DOT, 0.05, lean)
    th = tilt                                                                                 # 首をかしげる
    uh = ub * math.cos(th) + rt * math.sin(th); rh = rt * math.cos(th) - ub * math.sin(th)
    neck = hip + ub * 0.6
    head = neck + uh * 0.15
    B_(neck, (0.09, 0.09, 0.09), SKIN, hb)
    B_(head, (0.2, 0.25, 0.22), SKIN, hb, lean)
    B_(head + uh * 0.11 - fb * 0.03, (0.22, 0.07, 0.24), HAIR, hb + 0.05, lean)                # ひっつめ髪
    B_(head + uh * 0.1 - fb * 0.15, (0.12, 0.12, 0.1), HAIR, hb + 0.04, lean)                  # お団子
    for sd in (-1, 1): B_(head + rh * sd * 0.105 + uh * 0.03, (0.02, 0.14, 0.18), HAIR, hb + 0.1, lean)
    B_(head + rh * 0.06 + uh * 0.02 + fb * 0.1, (0.015, 0.12, 0.01), HAIR, hb + 0.65, lean)   # ほつれた毛
    f = head + fb * 0.112
    for sd in (-1, 1):                                       # 見開いたまま瞬きしない目（白目が大きく、黒目は小さい）
        e = f + rh * sd * 0.05 + uh * 0.035
        B_(e, (0.055, 0.042, 0.01), (238, 236, 228), hb + 0.6, lean)
        B_(e + fb * 0.004, (0.018, 0.018, 0.01), (10, 10, 12), hb + 0.66, lean)
    m = f - uh * 0.06                                        # 口角だけ吊り上がった笑顔・黄ばんだ歯
    B_(m, (0.14, 0.035, 0.01), (100, 30, 35), hb + 0.55, lean)
    B_(m + fb * 0.003 + uh * 0.003, (0.12, 0.018, 0.01), (225, 210, 150), hb + 0.62, lean)
    for sd in (-1, 1): B_(f + rh * sd * 0.08 - uh * 0.035, (0.03, 0.045, 0.01), (100, 30, 35), hb + 0.58, lean)
    # 腕とタッパー
    sh = {sd: hip + ub * 0.52 + rt * sd * 0.22 for sd in (-1, 1)}
    hold_c = hip + ub * 0.36 + fw * 0.3
    offer_c = hip + ub * 0.5 + fw * 0.55
    if pose == "offer": tc2 = hold_c * (1 - pk) + offer_c * pk if pk > 0 else offer_c
    else: tc2 = hold_c
    for sd in (-1, 1):
        if pose == "reach" and sd > 0:
            hand = sh[sd] + _n(fw + up * 0.1) * 0.6
        else:
            c = (tc2 if pose != "reach" else hold_c - rt * 0.05) + rt * sd * 0.13
            hand = c
        el = sh[sd] + (hand - sh[sd]) * 0.5 - up * 0.08 + rt * sd * 0.05
        S_(sh[sd], el, 0.11, 0.11, CARD); S_(el, hand, 0.09, 0.09, CARD)
        B_(hand, (0.07, 0.08, 0.08), SKIN, 0.05)
    out += tupp_faces(tc2 if pose != "reach" else hold_c - rt * 0.05, yaw, 0.08)
    return out

def hang_face(c, t, reach=0.0):
    """給水タンクのふちから逆さまにのぞき込む顔（顔は真下、額は +z 側＝タンクの外側。体はタンクの上へ伸びる）"""
    out = []
    up = np.array([0, 1.0, 0]); fu = np.array([0, 0, 1.0]); rt = np.array([1.0, 0, 0])
    def B_(cc, size, col, bias=0.6): out.extend((q, np.array(col, float), bias) for q in box_faces(np.asarray(cc, float), size, 0.0))
    B_(c + up * 0.15, (0.2, 0.3, 0.24), SKIN, 0.3)
    B_(c + up * 0.38 - fu * 0.1, (0.1, 0.2, 0.1), SKIN, 0.3)
    B_(c + up * 0.5 - fu * 0.45, (0.44, 0.22, 0.6), CARD, 0.3)                    # 体はタンクの上
    B_(c + up * 0.22, (0.22, 0.12, 0.26), HAIR, 0.35)
    B_(c + up * 0.2 - fu * 0.17, (0.12, 0.12, 0.12), HAIR, 0.36)
    for sd in (-1, 1): B_(c + rt * sd * 0.105 + up * 0.1, (0.02, 0.2, 0.2), HAIR, 0.4)
    fz = c + np.array([0, -0.005, 0])
    for sd in (-1, 1):
        e = fz + rt * sd * 0.05 - fu * 0.035
        B_(e, (0.055, 0.01, 0.042), (238, 236, 228), 0.8); B_(e - up * 0.003, (0.018, 0.01, 0.018), (10, 10, 12), 0.86)
        B_(fz + rt * sd * 0.08 + fu * 0.035, (0.03, 0.01, 0.045), (100, 30, 35), 0.78)
    B_(fz + fu * 0.06, (0.14, 0.01, 0.035), (100, 30, 35), 0.75)                   # 逆さまの笑顔
    B_(fz + fu * 0.058 - up * 0.003, (0.12, 0.01, 0.018), (225, 210, 150), 0.82)
    for sd in (-1, 1):                                                              # 垂れ下がる腕（片手にタッパー）
        sh = c + up * 0.5 - fu * 0.2 + rt * sd * 0.24
        hand = sh - up * (0.55 + 0.2 * reach) + rt * sd * 0.05 + fu * 0.2 * reach
        out.extend(seg_faces(sh, hand, 0.1, 0.1, CARD, 0.35))
        B_(hand - up * 0.04, (0.07, 0.08, 0.08), SKIN, 0.4)
        if sd < 0: out.extend(tupp_faces(hand - up * 0.12, 0.0, 0.45))
    return out

# ---------------- カメラ ----------------
def run_bob(t, amp=0.08, rate=3.0):
    return amp * abs(math.sin(math.pi * t * rate)), math.radians(2.0) * math.sin(math.pi * t * rate / 2)
def hop(t, events):
    dy, dp = 0.0, 0.0
    for et, kind in events:
        d = t - (et - 0.25)
        if kind in ("jump", "duck") and 0 <= d <= 0.5:
            s = math.sin(math.pi * d / 0.5)
            if kind == "jump": dy += 0.8 * s; dp += math.radians(-7) * s
            else: dy -= 0.75 * s; dp += math.radians(-10) * s
    return dy, dp
def carve(t, events):
    lat, roll, dyaw = 0.0, 0.0, 0.0
    for et, kind in events:
        if kind in ("left", "right"):
            sgn = -1 if kind == "left" else 1
            u = (t - (et - 0.5)) / 1.0
            if 0 <= u <= 1:
                lat += sgn * 0.8 * math.sin(math.pi * u) ** 2
                roll += -sgn * math.radians(8) * math.sin(2 * math.pi * u)
                dyaw += sgn * math.radians(13) * math.sin(2 * math.pi * u)
    return lat, roll, dyaw
def tap_env(t): return max(win_env(t, w) for w in TAP_WINDOWS)
def yaw_to(a, b): v = b - a; return math.atan2(v[0], v[2])
def hand_box(pos, yaw, off, size=(0.1, 0.1, 0.16), col=(222, 200, 182), bias=0.6, pitch=0.0):
    fw = np.array([math.sin(yaw), 0, math.cos(yaw)]); rt = perp(fw)
    c = pos + rt * off[0] + np.array([0, off[1], 0]) + fw * off[2]
    return [(q, np.array(col, float), bias) for q in box_faces(c, size, yaw, pitch)]

def nb_door_a(t):
    """隣のドアの開き具合（0→1）"""
    return ease((t - T_CREAK[0]) / (T_CREAK[1] - T_CREAK[0])) if t < 30 else 0.0
def nb_intro(t, campos):
    """冒頭の隣の住人"""
    d = np.array([WL - 0.3, 0, Z_NB]); door_out = np.array([WL + 0.35, 0, Z_NB])
    mid = np.array([-0.35, 0, Z_NB + 0.4])
    tilt = 0.45 * ease((t - T_TILT[0]) / (T_TILT[1] - T_TILT[0])) * (1 - 0.5 * ease((t - T_STEP[1]) / 0.3))
    if t < T_PEEK[0]: return None
    if t < T_STEP[0]:
        u = ease((t - T_PEEK[0]) / (T_PEEK[1] - T_PEEK[0]))
        p = d + (door_out - d) * u * 0.6; kw = dict(run=False, pose="hold", lean=0.25 * u, tilt=tilt)
    elif t < T_STEP[1]:
        u = ease((t - T_STEP[0]) / (T_STEP[1] - T_STEP[0]))
        a = d + (door_out - d) * 0.6
        p = a + (mid - a) * u; kw = dict(run=True, phase=t * 1.5, pose="hold", tilt=tilt)
    elif t < T_FACE + 0.05:
        u = ease((t - T_STEP[1]) / (T_FACE - T_STEP[1]))
        tgt = np.array([campos[0], 0, campos[2] - 0.55])
        p = mid + (tgt - mid) * u; kw = dict(run=True, phase=t * 2.6, pose="offer", pk=u, tilt=tilt)
    else:
        tgt = np.array([campos[0], 0, campos[2] - 0.55])
        p = tgt + np.array([0, 0, 0.6 * ease((t - T_BACK[0]) / 0.4)]); kw = dict(run=False, pose="offer", pk=1.0, tilt=tilt * 0.6)
    return p, yaw_to(p, campos), kw

L0 = 1.6
LAG_A = ([RUN1, 4.0, 5.2, 6.5, 16.0, T_EL0, T_SPIN[1], TAPCLOSE[0]],
         [L0, 2.6, 4.5, 5.5, 6.0, 6.5, 7.0, 7.0])
def nb_run_a(t):
    lag = float(np.interp(t, *LAG_A))
    if t <= T_EL0: z = z_runA(t) - lag
    else: z = ZE - lag
    return np.array([0.1 * math.sin(t * 1.3), 0, z])

def door_gap(t):
    """エレベーターの扉の開き（1=全開、0=閉）"""
    if t < TAPCLOSE[0]: return 1.0
    if t < T_NB_DOOR: return 1 - 0.7 * ease((t - TAPCLOSE[0]) / (T_NB_DOOR - TAPCLOSE[0]))
    if t < T_SHUT - 0.35: return 0.3 + 0.04 * math.sin(t * 40)                  # すき間に手と顔（ガタガタ）
    if t < T_SHUT: return 0.3 * (1 - ease((t - (T_SHUT - 0.35)) / 0.35))
    if t < T_OPEN[0]: return 0.0
    if t < 40 and t < T_FORK: return ease((t - T_OPEN[0]) / (T_OPEN[1] - T_OPEN[0]))
    return 1.0
def elevator_doors(t):
    g = door_gap(t); out = []
    for sd in (-1, 1):
        c = np.array([WL - 0.12, 1.05, ZE + sd * (0.27 + 0.55 * g)])
        out += [(q, np.array((165, 168, 172), float), 0.0) for q in box_faces(c, (0.04, 2.1, 0.55))]
    return out

LAG_B = ([T_OUT[1], 24.8, 26.6, HOLD_R[1], 31.4, T_GRAB - 0.25, T_GRAB, T_BREAK, T_BREAK + 1.2, T_FORK],
         [1.2, 3.5, 3.0, 9.0, 4.0, 1.0, 0.45, 0.45, 4.5, 8.0])

def camera(t):
    if t < RUN1:                                             # 冒頭：鍵 → 隣の住人
        pos = np.array([X_START, EYE + 0.015 * math.sin(t * 9), 0.0])
        kt = ease((t - T_TURN0[0]) / (T_TURN0[1] - T_TURN0[0]))
        yaw = -math.pi / 2 + (-math.pi / 2) * kt              # 左（自分のドア）→ 後ろ（隣のドア）
        pitch = math.radians(-28) * (1 - kt) + math.radians(-3) * kt
        kb = ease((t - T_BACK[0]) / (T_BACK[1] - T_BACK[0]))
        yaw = yaw + (-math.pi) * kb
        pitch *= (1 - kb)
        figs = []
        if t < T_TURN0[1] + 0.2:                              # 鍵を探す手
            j = 0.02 * math.sin(t * 23)
            figs += hand_box(pos, yaw, (0.12, -0.45, 0.4 + j), pitch=pitch)
            figs += hand_box(pos, yaw, (0.12, -0.42, 0.47 + j), (0.03, 0.05, 0.08), (200, 190, 120), 0.65, pitch)   # 鍵の束
            figs += hand_box(pos, yaw, (-0.2, -0.55, 0.32), (0.32, 0.36, 0.12), (50, 50, 56), 0.5)                    # 買い物袋
        r = nb_intro(t, pos)
        if r is not None:
            p, y, kw = r
            figs += neighbor_faces(p, y, t, hb=0.3 if t > T_FACE - 0.4 else 0.0, **kw)
        if T_FACE - 0.1 < t < T_BACK[0] + 0.1:
            sh = 0.04 * ease((t - (T_FACE - 0.1)) / 0.1); pos = pos + np.array([math.sin(t * 61) * sh, math.sin(t * 53) * sh, 0])
        return pos, yaw, pitch, 0.0, [("faces", figs)]
    if t < T_EL0:                                            # 外廊下を逃げる
        z = z_runA(t); e = tap_env(t)
        by, roll = run_bob(t, 0.08 + 0.03 * e, 3.0 * (1 + BOOST * e)); dy, dp = hop(t, EV1)
        lat, droll, dyaw = carve(t, EV1); roll += droll; yaw = dyaw
        x0 = X_START * (1 - ease((t - RUN1) / 0.6))
        pos = np.array([x0 + lat, EYE + by + dy, z])
        figs = [("faces", neighbor_faces(nb_run_a(t), 0.0, t, phase=t * 1.8, pose="hold"))]
        return pos, yaw, dp, roll, figs
    if t < T_OUT[0]:                                         # エレベーター
        u = ease((t - T_EL0) / (T_EL1 - T_EL0))
        z0 = z_runA(T_EL0)
        x = XCAR * u; z = z0 + (ZE - z0) * u
        yaw = (-math.pi / 2) * ease((t - T_EL0) / 0.35)
        ks = ease((t - T_SPIN[0]) / (T_SPIN[1] - T_SPIN[0]))
        yaw = yaw + math.pi * ks                              # 振り返って扉の方へ（+x を向く）
        by = 0.06 * abs(math.sin(t * 9)) * (1 - ks)
        pos = np.array([x, EYE + by, z]); pitch = 0.0; roll = 0.0
        figs = []
        if TAPCLOSE[0] - 0.15 < t < T_SHUT + 0.2:            # 「閉」を連打する指
            fw = np.array([math.sin(yaw), 0, math.cos(yaw)])
            tap = 0.06 * abs(math.sin(t * 22))
            tgt = PANEL + np.array([-0.05 - tap, 0.02, 0])
            figs += [(q, np.array((222, 200, 182), float), 0.6) for q in box_faces(tgt + np.array([-0.08, -0.04, 0]), (0.16, 0.08, 0.08), yaw)]
            figs += seg_faces(pos + perp(fw) * 0.25 - np.array([0, 0.35, 0]), tgt + np.array([-0.15, -0.05, 0]), 0.09, 0.09, (60, 64, 80), 0.5)
        if T_DESC[0] < t < T_OPEN[0]:                        # 下へ（小さくゆれる）
            sh = 0.006 + 0.012 * math.exp(-(t - T_DESC[0]) * 4); pos = pos + np.array([math.sin(t * 47) * sh, math.sin(t * 53) * sh, 0])
        if t < T_SHUT + 0.1:                                 # 追ってきて、すき間に笑顔とタッパー
            if t < T_NB_DOOR - 0.6:
                p = nb_run_a(t); y = 0.0; kw = dict(run=True, phase=t * 1.8, pose="hold")
                if t > TAPCLOSE[0]:
                    u = (t - TAPCLOSE[0]) / (T_NB_DOOR - 0.6 - TAPCLOSE[0])
                    p = np.array([0.2, 0, ZE - 7.0 + 5.2 * ease(u)])
            else:
                u = ease((t - (T_NB_DOOR - 0.6)) / 0.6)
                a = np.array([0.2, 0, ZE - 1.8]); b = np.array([WL + 0.15, 0, ZE])
                p = a + (b - a) * u; y = yaw_to(a, b) * (1 - u) + (-math.pi / 2) * u
                kw = dict(run=u < 1, phase=t * 1.8, pose="reach" if u > 0.5 else "hold", lean=0.2 * u)
                if t > T_SHUT - 0.35: p = p + np.array([0.35 * ease((t - (T_SHUT - 0.35)) / 0.3), 0, 0])
            figs += neighbor_faces(p, y, t, hb=0.3 if t > T_NB_DOOR - 0.3 else 0.0, **kw)
        if t >= T_OPEN[0] - 0.05:                            # 下の階：もう目の前に立っている
            p = np.array([WL + 0.25, 0, ZE - 0.3]); kw = dict(run=False, pose="offer", pk=1.0, tilt=0.35 * ease((t - T_OPEN[1]) / 0.3))
            figs += neighbor_faces(p, -math.pi / 2, t, hb=0.3, **kw)
        return pos, yaw, pitch, roll, [("faces", figs)]
    if t < T_FORK:                                           # 飛び出して、また逃げる
        if t < T_OUT[1]:
            u = ease((t - T_OUT[0]) / (T_OUT[1] - T_OUT[0]))
            a = np.array([XCAR, 0, ZE]); b = np.array([0.3, 0, Z_B0])
            q = a + (b - a) * u
            yaw = math.pi / 2 + (-math.pi / 2) * ease((t - T_OUT[0]) / (T_OUT[1] - T_OUT[0]) * 1.2)
            by, roll = run_bob(t, 0.07, 3.0); dp = 0.0
            pos = np.array([q[0], EYE + by, q[2]])
        else:
            z = z_runB(t); hr = win_env(t, HOLD_R, 0.4)
            by, roll = run_bob(t, 0.08 + 0.04 * hr, 3.0 * (1 + 0.5 * hr)); dy, dp = hop(t, EV2); yaw = 0.0
            x = 0.3 * (1 - ease((t - T_OUT[1]) / 0.6))
            if T_GRAB - 0.3 <= t <= T_BREAK + 0.2:           # 肩をつかまれ、振り返ると笑顔とタッパー
                k = ease((t - (T_GRAB - 0.3)) / 0.3) * (1 - ease((t - T_BREAK) / 0.2))
                yaw = math.radians(170) * k; dp += math.radians(6) * k
                roll += math.radians(5) * math.sin(t * 23) * k
            pos = np.array([x, EYE + by + dy, z])
        figs = []
        if t < T_OUT[1] + 0.4:                               # エレベーターの前で振り向いて追ってくる
            p0 = np.array([WL + 0.25, 0, ZE - 0.3])
            u = ease((t - T_OUT[0] - 0.15) / 0.6)
            p = p0 + (np.array([0.0, 0, pos[2] - 1.2]) - p0) * u
            y = -math.pi / 2 + (math.pi / 2) * u
            figs = neighbor_faces(p, y, t, phase=t * 1.8, run=u > 0.3, pose="reach" if u > 0.2 else "offer", pk=1.0, hb=0.2)
        else:
            lag = float(np.interp(t, *LAG_B))
            pose = "reach" if T_GRAB - 0.3 <= t < T_BREAK + 0.2 else "hold"
            figs = neighbor_faces(np.array([0.1 * math.sin(t * 1.3), 0, z_runB(t) - lag]), 0.0, t, phase=t * 1.8, pose=pose,
                                  hb=0.3 if T_GRAB - 0.4 < t < T_BREAK else 0.0)
        if T_GRAB - 0.1 <= t < T_BREAK:                      # 肩をつかむ手
            fwc = np.array([math.sin(yaw), 0, math.cos(yaw)])
            figs += [(q, np.array(SKIN, float), 0.6) for q in box_faces(pos + perp(fwc) * -0.28 + fwc * 0.25 + [0, -0.3, 0], (0.1, 0.1, 0.16), yaw)]
        return pos, yaw, dp, roll, [("faces", figs)]
    if t < T_WRONG:
        u = t - T_FORK; yaw = 0.0
        if 0.5 < u < 1.5: yaw = -0.75 * math.sin(math.pi * (u - 0.5))         # 左：屋上への階段
        elif 1.6 < u < 2.6: yaw = 0.6 * math.sin(math.pi * (u - 1.6))         # 右：空き部屋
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
    by, roll = run_bob(t, 0.08 if moving else 0.006, 3.0 if moving else 1.0)
    pos = WRONG.at(s) + [0, EYE + by, 0]
    yaw = WRONG.yaw(s); pitch = 0.0
    if OFF + 1.0 < s < OFF + 6.5: pitch = math.radians(12)                       # 階段を見上げながら
    kin = ease((t - T_INW[0]) / (T_INW[1] - T_INW[0]))          # タンクに背中をつけてしゃがむ（+z を向く）
    yaw = yaw + (0.0 - yaw) * kin
    pos = pos + np.array([0, -0.6 * kin, 0])
    if HOLD[0] < t < T_DROPW: pos = pos + np.array([0, 0.005 * math.sin(t * 5), 0])
    kl = ease((t - T_LOOKW[0]) / (T_LOOKW[1] - T_LOOKW[0]))
    pitch += math.radians(78) * kl
    figs = []
    if t > T_HANG - 0.5:
        u = ease((t - (T_HANG - 0.5)) / 0.7)
        c = np.array([TX + 0.05, ROOF + T_TOP + 0.4 - 1.25 * u, TZ + 1.1 + 0.35 * u])
        if t >= T_DROPW:
            lu = ease((t - T_DROPW) / DROP_DUR)
            fwc = np.array([math.sin(yaw) * math.cos(pitch), math.sin(pitch), math.cos(yaw) * math.cos(pitch)])
            c = c + (pos + fwc * 0.36 - c) * lu
        figs.append(("faces", hang_face(c, t, reach=ease((t - T_HANG - 0.3) / 0.5))))
    if t > T_DROPW:
        sh = 0.08 * math.exp(-(t - T_DROPW) * 5); pos = pos + np.array([math.sin(t * 83) * sh, math.sin(t * 71) * sh, 0])
    return pos, yaw, pitch, roll if moving else 0.0, figs

def camera_correct(t):
    s = s_correct(t); moving = t < T_ARRC
    by, roll = run_bob(t, 0.08 if moving else 0.006, 3.0 if moving else 1.0)
    pos = RIGHTP.at(s) + [0, EYE + by, 0]
    yaw = RIGHTP.yaw(s); pitch = 0.0
    kt = ease((t - T_TURNC[0]) / (T_TURNC[1] - T_TURNC[0]))
    yaw += math.pi * kt
    kr = ease((t - T_TURNR[0]) / (T_TURNR[1] - T_TURNR[0]))      # ゆっくり振り返る（部屋の奥へ）
    yaw += math.pi * kr
    figs = []
    a = math.radians(100) * (1 - ease((t - (T_TURNC[0] + 0.15)) / 0.3)) if t < T_TURNC[1] + 0.2 else 0.0
    if t < T_CORRECT + 0.5: a = math.radians(100)
    hinge = np.array([0.2, 1.0, ZEND + 0.1])
    rattle = 0.02 * math.sin(t * 60) if TAPLOCK[0] < t < TAPLOCK[1] else 0.0
    c = hinge + np.array([math.cos(a), 0, math.sin(a)]) * 0.45 + np.array([0, 0, rattle])
    door = [(q, np.array(DOORC, float), 0.2) for q in box_faces(c, (0.9, 2.0, 0.05), -a)]
    if a < 0.05:
        door += [(q, np.array((200, 200, 190), float), 0.4) for q in box_faces(np.array([0.95, 1.0, ZEND + 0.17]), (0.12, 0.05, 0.04))]
        if t >= T_CHAIN - 0.3:                                    # ドアチェーン
            k = ease((t - (T_CHAIN - 0.3)) / 0.3)
            door += seg_faces(np.array([0.85, 1.5, ZEND + 0.17]), np.array([0.85 - 0.25 * k, 1.5 + 0.05 * k, ZEND + 0.17]), 0.02, 0.02, (200, 200, 200), 0.45)
    figs.append(("faces", door))
    if TAPLOCK[0] - 0.2 < t < TAPLOCK[1] + 0.2:
        fw = np.array([math.sin(yaw), 0, math.cos(yaw)])
        jit = 0.03 * math.sin(t * 50)
        for sd in (-1, 1): figs.append(("faces", [(q, np.array((222, 196, 178), float), 0.4) for q in box_faces(pos + fw * (0.42 + jit) + perp(fw) * sd * 0.22 + [0, -0.3, 0], (0.12, 0.16, 0.08), yaw)]))
    if t > T_SEEN - 1.5:                                          # 窓の外に立っている
        g = ease((t - T_SLIDE[0]) / (T_SLIDE[1] - T_SLIDE[0]))
        p = np.array([1.15, 0, ZWIN + 0.45])
        kw = dict(run=False, pose="offer", pk=1.0, tilt=0.4)
        if t >= T_RUSH:
            lu = ease((t - T_RUSH) / RUSH_DUR)
            fwc = np.array([math.sin(yaw), 0, math.cos(yaw)])
            tgt = np.array([pos[0], 0, pos[2]]) + fwc * 0.55
            p = p + (tgt - p) * lu; kw = dict(run=True, phase=t * 3, pose="offer", pk=1.0, tilt=0.4 * (1 - lu))
        figs.append(("faces", neighbor_faces(p, yaw_to(p, pos), t, hb=0.3 if t > T_RUSH else 0.0, **kw)))
        for k, x in enumerate((1.15, 2.85)):                     # 掃き出し窓（左の1枚が開く）
            xx = x + (1.65 * g if k == 0 else 0.0)
            figs.append(("faces", [(q, np.array((70, 80, 95), float), -0.3) for q in box_faces(np.array([xx, 1.03, ZWIN + 0.02 + 0.04 * k]), (1.65, 2.0, 0.015))]))
        if t < T_RUSH:                                            # ガラス越し：手前の窓は暗く、顔のところだけ抜く
            pass
    if t > T_RUSH:
        sh = 0.08 * math.exp(-(t - T_RUSH) * 5); pos = pos + np.array([math.sin(t * 83) * sh, math.sin(t * 71) * sh, 0])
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
    b = 0.62 + 0.38 * np.clip(np.abs(N @ LIGHT), 0, 1)
    fog = np.clip(dist / FAR, 0, 1)[:, None] ** 1.1
    glow = (C.max(1) > 225)[:, None]
    col = C * b[:, None] * (1 - fog) + fog_col * fog
    return np.where(glow, C * (1 - fog * 0.5) + fog_col * fog * 0.5, col)
def draw_layer(draw, V, C, N, cam, f, fog_col, B=None):
    pos, yaw, pitch, roll = cam
    if len(V) == 0: return
    if B is None: B = np.zeros(len(V))
    dist = np.linalg.norm(V.mean(1) - pos, axis=1); keep = dist < FAR + 15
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
    r = np.random.default_rng(int(t * 10))
    return 0.7 if r.uniform() < 0.06 else 1.0
def nb_door(t):
    """隣の部屋のドア（外開き）"""
    a = math.radians(80) * nb_door_a(t)
    hinge = np.array([WL + 0.02, 1.0, Z_NB - 0.43])
    c = hinge + np.array([math.sin(a), 0, math.cos(a)]) * 0.43
    return [(q, np.array(DOORC, float), 0.1) for q in box_faces(c, (0.05, 2.0, 0.86), a)]

def render3d(t):
    pos, yaw, pitch, roll, figs = camera(t)
    figs = figs + [("faces", elevator_doors(t)), ("faces", nb_door(t))]
    f = F0 * (1 - 0.09 * tap_env(t) - 0.12 * win_env(t, HOLD_R, 0.4))
    power = flicker(t)
    roof = T_WRONG <= t < T_CORRECT and t > T_WRONG + 1.5
    room = t >= T_CORRECT and t > T_ARRC - 0.6
    car = T_SHUT <= t < T_OPEN[0]
    if roof: power *= 0.78
    if room: power *= 0.62
    if car: power *= 0.75 + 0.1 * math.sin(t * 13)
    fog_col = FOG * (0.6 if (roof or room) else 1.0)
    img = Image.new("RGB", (RW, RH), (0, 0, 0)); d0 = ImageDraw.Draw(img)
    for y in range(RH):
        k = y / RH
        d0.line([(0, y), (RW, y)], fill=(int(6 + 10 * k), int(8 + 12 * k), int(20 + 18 * k)))
    d = ImageDraw.Draw(img); cam = (pos, yaw, pitch, roll)
    fc = np.array([14, 16, 26], float)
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
    if t >= T_FAIL - 0.02 or (T_DEAD <= t < T_REW):
        img = Image.new("RGB", (RW, RH), (0, 0, 0))
    return img

def summary():
    return (f"尺 {DUR:.2f}s / 顔 {T_FACE:.2f} / 外廊下 {ZE:.0f}m でエレベーター {T_EL0:.2f} 連打 {TAPCLOSE[0]:.2f}-{TAPCLOSE[1]:.2f} すき間 {T_NB_DOOR:.2f} 閉 {T_SHUT:.2f} 開く {T_OPEN[0]:.2f} 飛び出す {T_OUT[0]:.2f}"
            f" / 跳ぶ {EV2[0][0]:.2f} 長押しダッシュ {HOLD_R[0]:.2f}-{HOLD_R[1]:.2f} 跳ぶ {EV2[1][0]:.2f} / つかまれる {T_GRAB:.2f} 振りほどく {T_BREAK:.2f} / 分かれ道 {T_FORK:.2f}（突き当たり {ZEND:.1f}m）"
            f" / 左へ {T_WRONG:.2f} タンク {T_ARRW:.2f} 長押し {HOLD[0]:.2f}-{HOLD[1]:.2f} 見上げる {T_LOOKW[0]:.2f} 顔 {T_HANG:.2f} 落ちる {T_DROPW:.2f} DEAD {T_DEAD:.2f}"
            f" / 巻き戻し {T_REW:.2f} / 右へ {T_CORRECT:.2f} 玄関 {T_ARRC:.2f} 連打 {TAPLOCK[0]:.2f}-{TAPLOCK[1]:.2f} 声 {T_VOICE:.2f} 足音 {T_STEPSR[0]:.2f}-{T_STEPSR[1]:.2f}"
            f" 振り返る {T_TURNR[0]:.2f}-{T_TURNR[1]:.2f} 窓が開く {T_SLIDE[0]:.2f} 迫る {T_RUSH:.2f} 暗転 {T_FAIL:.2f}")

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

def vhs(img, t):
    a = np.asarray(img).astype(np.int16); sh = int(10 + 8 * math.sin(t * 50))
    a[..., 0] = np.roll(a[..., 0], sh, axis=1); a[..., 2] = np.roll(a[..., 2], -sh, axis=1)
    noise = np.random.default_rng(int(t * 1000)).integers(-25, 25, a.shape[:2])[..., None]
    return Image.fromarray(np.clip(a * 0.9 + noise, 0, 255).astype(np.uint8))
