"""逃走POV 第13話：深夜の地下鉄×車掌 ブロックアウト

終電の車内で目が覚める。誰もいない車両の奥から、制帽の車掌が「終点です……」→ 顔を上げて一気に目の前へ。
車内を逃げる（紙袋・酔っぱらいの脚・中吊り広告・キャリーケース）→ 開かない乗降扉を「連打でこじ開けろ！」
→ ホームを「右画面を長押し」で全力ダッシュ → 止まったエスカレーターを駆け上がる → 閉まった改札を跳び越える → 肩をつかまれて連打。
分かれ道（ハズレ→巻き戻し→正解）：左＝線路（トンネルの待避所に隠れて長押し → 横を見ると、すぐ隣に車掌の顔 → DEAD → 巻き戻し）
                               右＝出口の階段（半分閉まったシャッターの下をくぐる → 夜の街 → 逃走成功 → ポケットに知らない切符）
  python3 blockout_ep13.py --clean <出力mp4> <開始秒> <終了秒>
  python3 blockout_ep13.py --sheet <出力png> t1 t2 ...
  python3 blockout_ep13.py --summary
"""
import math, subprocess, sys
import numpy as np
from PIL import Image, ImageDraw
import blockout_ep12 as B
from blockout_ep12 import ease, win_env, simulate, first_reach, Path, box_faces, seg_faces, run_bob, hop, carve, perp, yaw_to, draw_layer, vhs, _n

RW, RH = B.RW, B.RH
F0 = B.F0
EYE = 1.6
SPEED = 6.0; BOOST = 0.13

# ---------------- タイムライン ----------------
X_SEAT, Z0, Y_SIT = -0.62, 0.0, 1.15
T_WAKE = (0.0, 0.45)                  # まぶたが開く
T_LOOKR = (0.35, 0.8)                 # 進行方向（+z）：誰もいない
T_TURN0 = (0.85, 1.3)                 # 後ろ（-z）を見る
Z_CD = -4.0                           # 車掌が立っている位置
T_PEEK = (1.0, 1.75)                  # うつむいたまま「終点です……お降りください」
T_RAISE = (1.75, 2.0)                 # 顔を上げる（白く濁った目と裂けそうな笑顔）
T_RUSH0 = 2.05
T_FACE = 2.75
T_BACK = (2.8, 3.15)                  # 立ち上がって振り返る
RUN1 = 3.2
TAP1 = (-10.0, -9.0)                  # （画面に触れる「タップで加速」は使わない）
EV1 = [(5.2, "jump"), (7.0, "right"), (8.8, "duck")]
EV1_KIND = ["bag", "drunk", "banner"]
T_EL0 = 9.5                           # 走るのをやめる
EYES = (9.8, 11.2)                    # 車内の明かりが消える →「目を閉じろ！」（画面はまっ暗、カチ、カチ……が耳元を通りすぎる）
T_FACE2 = 11.25                       # 「……目を開けて」→ すぐ目の前に車掌
T_TURND = (11.5, 11.8)                # 右の乗降扉へ
TAPDOOR = (11.9, 13.0)                # 「連打でこじ開けろ！」
T_OUT = (13.1, 13.6)                  # ホームへ飛び出す
TILT = (14.1, 16.3)                   # 立ちつくす乗客で埋まったホーム、白線の上を「スマホを傾けて、バランスを取れ！」
EV2 = []
T_GRAB = 17.0
T_BREAK = 17.8
T_FORK = 19.3
T_WRONG = T_FORK + 3.0

def v_main(t, s):
    if t < RUN1: return 0.0
    v = SPEED * ease((t - RUN1) / 0.45)
    if t > T_EL0 - 0.6: v *= max(0.0, 1 - (t - (T_EL0 - 0.6)) / 0.6)
    return v
MA_T, MA_S = simulate(0, T_EL0 + 0.01, v_main)
def z_runA(t): return float(np.interp(t, MA_T, MA_S))
ZD = z_runA(T_EL0) + 0.5              # こじ開ける乗降扉（右の壁）
CW = 1.4                              # 車内の半幅
CH = 2.3
# ホーム（白線の上を走る）→ ホームの端で分かれ道
XP = 3.4
XE = 2.05                             # ホームの端（白線の上）
XF = 3.0                              # 分かれ道で立つ線
B_PTS = [np.array([XP, 0, ZD + 1.0]), np.array([XE, 0, ZD + 3.0]), np.array([XE, 0, ZD + 16.0]), np.array([XF, 0, ZD + 19.0])]
def v_b(t, s):
    if t < T_OUT[1]: return 0.0
    v = SPEED * (0.6 + 0.4 * ease((t - T_OUT[1]) / 0.5))
    v *= 1 - 0.3 * win_env(t, TILT, 0.4)
    v *= 1 - 0.85 * win_env(t, (T_GRAB - 0.1, T_BREAK - 0.1), 0.2)
    v *= 1 + 0.3 * win_env(t, (T_BREAK, T_BREAK + 0.6), 0.2)
    if t > T_FORK - 1.4: v *= max(0.0, 1 - (t - (T_FORK - 1.4)) / 1.4)
    return v
MB_T, MB_S = simulate(T_OUT[1], T_FORK + 0.1, v_b)
def s_runB(t): return float(np.interp(t, MB_T, MB_S))
_tmp = Path(B_PTS + [np.array([XF, 0, ZD + 300])])
STOP_S = s_runB(T_FORK)
P0 = _tmp.at(STOP_S); STOP_Z = float(P0[2])
def b_at(s): return _tmp.at(s)
ZPE = STOP_Z + 3.0                               # ホームの端（その先は線路のトンネル）
ZEND = ZPE
OFF = 2.5
YT = -1.3                                        # 線路の高さ
# 左（ハズレ）：ホームから線路に飛び降り、トンネルの待避所に隠れる
XAL = CW + 0.15                                  # トンネルの右の壁（待避所はその奥）
ZAL = ZPE + 7.0
HIDE = np.array([XAL + 0.45, YT, ZAL])
WRONG = Path([P0, np.array([2.0, 0, ZPE - 1.2]), np.array([1.6, 0, ZPE - 0.6]), np.array([0.6, YT, ZPE + 0.4]),
              np.array([0.6, YT, ZAL - 1.4]), np.array([1.3, YT, ZAL - 0.4]), HIDE])
S_STOPW = WRONG.L
def v_wrong(t, s):
    if s >= S_STOPW: return 0.0
    v = SPEED * ease((t - T_WRONG) / 0.4)
    if s > S_STOPW - 1.5: v = min(v, max(0.5, (S_STOPW - s) * 2.2))
    return v
WR_T, WR_S = simulate(T_WRONG, T_WRONG + 12, v_wrong)
def s_wrong(t): return float(np.interp(t, WR_T, WR_S))
T_ARRW = first_reach(WR_T, WR_S, S_STOPW)
T_DROPW = first_reach(WR_T, WR_S, Path(WRONG.p[:3]).L)          # 線路に飛び降りる
T_INW = (T_ARRW, T_ARRW + 0.4)                   # くぼみに背中をつけて、線路の方を向く
FREEZE1 = (T_INW[1] + 0.4, T_INW[1] + 1.4)       # ランタンを提げて歩いてきて、立ち止まってこちらを見る「動くな！」
FREEZE2 = FREEZE1
T_GONE = FREEZE1[1] + 0.5                        # カチ、カチ……が遠ざかる
HOLD = (T_INW[1] + 0.1, T_GONE)
T_CLICKW = (T_INW[1] + 0.1, T_GONE)
T_LOOKW = (T_GONE + 0.2, T_GONE + 0.9)           # ほっとして、ゆっくり左を向く
T_SIDE = T_LOOKW[1] - 0.35                       # すぐ隣に車掌の顔
T_LUNGE = T_LOOKW[1] + 0.45
LUNGE_DUR = 0.16
T_DEAD = T_LUNGE + LUNGE_DUR + 0.2
T_REW = T_DEAD + 1.3
T_CORRECT = T_REW + 2.0
# 右（正解）：ホームの端の出口の階段 → 半分閉まったシャッターの下をくぐる → 夜の街
XR = 5.0; YS = 5.0
ZSH = ZPE + 7.6                                  # シャッター
RIGHT = Path([P0, np.array([XR, 0, ZPE - 1.0]), np.array([XR, 0, ZPE + 0.2]), np.array([XR, YS, ZPE + 7.2]), np.array([XR, YS, ZSH + 1.9])])
S_SH = RIGHT.L - 1.9
S_STOPC = RIGHT.L
def v_right(t, s):
    if s >= S_STOPC: return 0.0
    v = SPEED * ease((t - T_CORRECT) / 0.4)
    if 3.5 < s < 12.0: v = min(v, 4.4)
    if s > S_STOPC - 1.5: v = min(v, max(0.5, (S_STOPC - s) * 2.2))
    return v
CR_T, CR_S = simulate(T_CORRECT, T_CORRECT + 10, v_right)
def s_correct(t): return float(np.interp(t, CR_T, CR_S))
T_SHUT_DUCK = first_reach(CR_T, CR_S, S_SH)
EVC = [(T_SHUT_DUCK, "duck")]
T_ARRC = first_reach(CR_T, CR_S, S_STOPC)
T_TURNS = (T_ARRC - 0.05, T_ARRC + 0.4)          # 振り返ってシャッターの方を向く
TAPSHUT = (T_TURNS[1] + 0.05, T_TURNS[1] + 1.35) # 「連打でシャッターを閉めろ！」
T_CLOSED = TAPSHUT[1]                            # ガシャン
T_BANG = T_CLOSED + 0.75                         # ドンッ：シャッターが人の形にボコッと膨らみ、同時に白い手袋の手が突き抜ける（手にはハンコ）
T_TICKET = (T_BANG + 0.65, T_BANG + 1.15)        # 自分の切符を差し出す
T_STAMP = T_TICKET[1] + 0.4                      # ポン
T_RETRACT = (T_STAMP + 0.7, T_STAMP + 1.1)       # 「拝見しました」→ 手がすっと引っこむ
T_SUCCESS = T_RETRACT[1] + 0.35
T_SAFE = (T_ARRC, T_ARRC); T_LOOKC = T_TURNS; T_GLOVE = (T_BANG, T_RETRACT[1]); T_POCKET = T_TICKET
DUR = T_SUCCESS + 5.0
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
    add_face(1, [(x, y, z), (x + s, y, z), (x + s, y, z + s), (x, y, z + s)], tuple(c + 5 * g for c in col))

GLOW = (240, 248, 240)
# --- 電車（車両は 20m ごと、乗降扉は 5m ごと。ZD が右の扉になるようにそろえる）
Z_TB = -6.5                                       # 最後尾の運転室の壁
DOORZ = [z for z in np.arange(ZD - 5 * 20, ZD + 6, 5.0) if Z_TB + 1.5 < z < ZD + 6]
CAR_JOINTS = [z for z in np.arange(ZD - 7.5 - 20 * 6, ZD + 3, 20.0) if Z_TB + 3 < z < ZD]
ZT_END = ZD + 3.0
for x in np.arange(-CW, CW, 0.7):
    for z in np.arange(Z_TB, ZT_END, 1.4): tile(x, z, (95, 100, 108), 0.7)
aabb(1, -CW, CW, CH, CH + 0.05, Z_TB, ZT_END, (215, 215, 210), seg=3.0)
for sd in (-1, 1):
    for z in np.arange(Z_TB + 0.5, ZT_END, 2.0): box(3, (sd * 0.55, CH - 0.03, z + 0.8), (0.18, 0.04, 1.5), GLOW)
    # 壁（窓の外はまっ暗なトンネル）と乗降扉
    a = Z_TB
    for dz in DOORZ + [ZT_END + 10]:
        z0, z1 = a, min(dz - 0.65, ZT_END)
        if z1 > z0:
            x0 = CW if sd > 0 else -CW - 0.1
            aabb(3, x0, x0 + 0.1, 0, 0.95, z0, z1, (190, 192, 188), seg=2.0)
            aabb(3, x0, x0 + 0.1, 1.85, CH, z0, z1, (190, 192, 188), seg=2.0)
            aabb(3, x0 + (0.02 if sd > 0 else 0.06), x0 + (0.04 if sd > 0 else 0.08), 0.95, 1.85, z0, z1, (12, 14, 18), seg=2.0)   # 窓（まっ暗）
            # 座席（長いシート）
            sx0 = CW - 0.45 if sd > 0 else -CW
            aabb(3, sx0, sx0 + 0.45, 0, 0.45, z0 + 0.15, z1 - 0.15, (40, 70, 140), seg=2.0)
            bx = CW - 0.12 if sd > 0 else -CW
            aabb(3, bx, bx + 0.12, 0.45, 0.95, z0 + 0.15, z1 - 0.15, (40, 70, 140), seg=2.0)
            for zz in np.arange(z0 + 0.6, z1 - 0.3, 0.9):                                    # つり革
                box(3, (sd * 0.62, 1.95, zz), (0.02, 0.22, 0.02), (230, 230, 225))
                box(3, (sd * 0.62, 1.78, zz), (0.03, 0.1, 0.09), (240, 240, 235))
        if dz < ZT_END + 5:
            x0 = CW if sd > 0 else -CW - 0.1
            if not (sd > 0 and abs(dz - ZD) < 0.1):
                for k in (-1, 1): box(3, (x0 + 0.05, 1.05, dz + k * 0.32), (0.06, 2.0, 0.62), (175, 178, 182))
                for k in (-1, 1): box(3, (x0 + (0.0 if sd > 0 else 0.1), 1.4, dz + k * 0.32), (0.02, 0.7, 0.4), (14, 16, 20))
            aabb(3, x0, x0 + 0.1, 2.05, CH, dz - 0.65, dz + 0.65, (190, 192, 188))
            box(3, (sd * 0.82, 1.15, dz - 0.75), (0.05, 2.3, 0.05), (200, 200, 205))          # 手すり
            box(3, (sd * 0.82, 1.15, dz + 0.75), (0.05, 2.3, 0.05), (200, 200, 205))
        a = dz + 0.65
for zj in CAR_JOINTS:                                                                         # 車両の連結部（扉は開いている）
    aabb(3, -CW, -0.45, 0, CH, zj - 0.1, zj + 0.1, (180, 182, 178)); aabb(3, 0.45, CW, 0, CH, zj - 0.1, zj + 0.1, (180, 182, 178))
    aabb(3, -0.45, 0.45, 2.0, CH, zj - 0.1, zj + 0.1, (180, 182, 178))
    box(3, (-0.7, 2.15, zj - 0.12), (0.5, 0.12, 0.02), (20, 20, 20))                          # 案内表示
aabb(3, -CW, CW, 0, CH, Z_TB - 0.15, Z_TB, (180, 182, 178))
box(3, (0, 1.0, Z_TB + 0.03), (0.75, 2.0, 0.05), (170, 172, 176))                             # 運転室の扉
aabb(3, -CW, CW, 0, CH, ZT_END, ZT_END + 0.15, (180, 182, 178))
# ホーム（車両の右、x 1.5〜8）
PL0, PL1 = CW + 0.12, 8.0
for x in np.arange(PL0, PL1, 1.2):
    for z in np.arange(ZD - 30, ZPE, 1.2): tile(x, z, (150, 148, 140), 1.2, -0.02)
aabb(3, PL0 + 0.15, PL0 + 0.45, -0.02, -0.01, ZD - 30, ZPE, (230, 200, 60), seg=2.0)          # 点字ブロック
aabb(1, PL0, PL1, 3.4, 3.5, ZD - 30, ZPE, (60, 62, 66), seg=4.0)
for z in np.arange(ZD - 30, ZPE - 2, 5.0): box(3, (4.6, 3.35, z + 2.5), (0.2, 0.04, 2.0), GLOW)
aabb(3, PL1, PL1 + 0.2, -0.02, 3.4, ZD - 30, ZPE, (205, 200, 185), seg=3.0)                   # 壁（タイル）
for z in np.arange(ZD - 24, ZPE - 2, 9.0):
    box(3, (PL1 - 0.03, 1.6, z), (0.04, 1.2, 2.4), (90, 80, 70))                              # 剥がれかけた広告枠
for z in np.arange(ZD - 27, ZPE - 3, 6.0): box(3, (5.6, 1.7, z), (0.45, 3.4, 0.45), (170, 168, 160))   # 柱
_r = np.random.default_rng(13)                                                                          # 線路の方を向いて立ちつくす乗客（白線の上だけが空いている）
for z in np.arange(ZD + 4.5, ZD + 16.5, 0.95):
    for x in np.arange(2.75, 7.6, 0.8):
        if _r.uniform() < 0.3 or abs(x - 5.6) < 0.4 and abs((z - (ZD - 27)) % 6.0) < 0.5: continue
        xx, zz = x + _r.uniform(-0.15, 0.15), z + _r.uniform(-0.2, 0.2); hgt = _r.uniform(1.55, 1.8)
        col = [(35, 35, 40), (50, 45, 40), (28, 32, 45), (60, 58, 55)][int(_r.integers(0, 4))]
        box(3, (xx, 0.42, zz), (0.32, 0.84, 0.22), (25, 25, 28))
        box(3, (xx, 0.84 + (hgt - 1.07) / 2, zz), (0.44, hgt - 1.07, 0.26), col)
        box(3, (xx, hgt - 0.12, zz), (0.19, 0.23, 0.21), (60, 55, 52) if _r.uniform() < 0.5 else (30, 28, 28))
for z in np.arange(ZD - 20, ZPE - 3, 12.0): box(3, (4.6, 2.85, z), (1.4, 0.35, 0.06), (30, 40, 70))     # 駅名標（文字なし）
aabb(3, PL0 - 0.01, PL0 + 0.01, YT, -0.02, ZT_END + 0.15, ZPE, (60, 60, 60), seg=4.0)                  # ホームの端（下は線路）
for z in np.arange(ZT_END, ZPE + 20, 2.0):                                                             # 線路（ホームの下〜トンネル）
    add_face(1, [(-1.6, YT, z), (XAL, YT, z), (XAL, YT, z + 2.0), (-1.6, YT, z + 2.0)], (35, 33, 30))
for xr in (-0.7, 0.7): aabb(3, xr - 0.04, xr + 0.04, YT, YT + 0.15, ZT_END, ZPE + 20, (120, 115, 110), seg=3.0)
for z in np.arange(ZPE, ZPE + 20, 0.7): box(3, (0.0, YT + 0.04, z), (2.2, 0.08, 0.25), (70, 60, 50))    # 枕木
aabb(3, -1.8, -1.6, YT, 3.4, ZT_END, ZPE + 20, (60, 60, 64), seg=4.0)
# ホームの端：左は線路のトンネル、右は出口の階段
aabb(3, PL0, XR - 1.0, YT, 3.4, ZPE, ZPE + 0.2, (205, 200, 185))
aabb(3, XR + 1.0, PL1, -0.02, 3.4, ZPE, ZPE + 0.2, (205, 200, 185))
aabb(3, XR - 1.0, XR + 1.0, 2.3, 3.4, ZPE, ZPE + 0.2, (205, 200, 185))
box(3, (XR, 2.6, ZPE - 0.03), (1.2, 0.3, 0.04), (40, 160, 90))                                          # 出口の案内（緑）
aabb(3, -1.8, XAL, 2.9, 3.4, ZPE - 0.1, ZPE + 0.1, (50, 50, 54))                                        # トンネルの入口の上
aabb(3, XAL, XAL + 0.2, YT, 2.9, ZPE + 0.2, ZAL - 0.7, (80, 80, 82), seg=3.0)                           # トンネル（右の壁）
aabb(3, XAL, XAL + 0.2, YT, 2.9, ZAL + 0.7, ZPE + 20, (80, 80, 82), seg=3.0)
aabb(3, XAL, XAL + 0.2, YT + 2.2, 2.9, ZAL - 0.7, ZAL + 0.7, (80, 80, 82))
aabb(3, XAL, XAL + 1.0, YT, YT + 2.2, ZAL - 0.75, ZAL - 0.7, (75, 75, 78)); aabb(3, XAL, XAL + 1.0, YT, YT + 2.2, ZAL + 0.7, ZAL + 0.75, (75, 75, 78))
aabb(3, XAL + 0.9, XAL + 1.0, YT, YT + 2.2, ZAL - 0.7, ZAL + 0.7, (72, 72, 74))                         # 待避所の奥の壁
add_face(1, [(XAL, YT + 0.001, ZAL - 0.7), (XAL + 1.0, YT + 0.001, ZAL - 0.7), (XAL + 1.0, YT + 0.001, ZAL + 0.7), (XAL, YT + 0.001, ZAL + 0.7)], (50, 48, 44))
aabb(1, XAL, XAL + 1.0, YT + 2.2, YT + 2.3, ZAL - 0.7, ZAL + 0.7, (70, 70, 72))
aabb(1, -1.8, XAL, 2.9, 3.0, ZPE, ZPE + 20, (60, 60, 62), seg=4.0)
for z in np.arange(ZPE + 2, ZPE + 20, 6.0): box(3, (-1.55, 1.0, z), (0.06, 0.12, 0.3), (250, 200, 120))  # 点々と続く非常灯
for k in range(4): box(3, (-1.55, 0.2 + 0.12 * k, ZPE + 9), (0.08, 0.06, 14.0), (40, 40, 42))           # ケーブル
# 右：出口の階段を上がって、半分閉まったシャッターの下をくぐる → 夜の街
for k in range(24):
    y = YS * (k + 1) / 24; z = ZPE + 0.2 + 7.0 * k / 24
    box(3, (XR, y / 2, z + 7.0 / 48), (1.8, y + 0.02, 7.0 / 24), (150, 148, 142))
for sd in (-1, 1): aabb(3, XR + sd * 0.95 - 0.05, XR + sd * 0.95 + 0.05, 0, YS + 2.6, ZPE + 0.2, ZSH, (190, 186, 175), seg=3.0)
aabb(1, XR - 0.95, XR + 0.95, YS + 2.6, YS + 2.7, ZPE + 3, ZSH, (180, 178, 170))
for k in range(3): box(3, (XR, 3.2 + 1.6 * k, ZPE + 1.5 + 2.2 * k), (0.15, 0.04, 0.4), (250, 240, 220))
for x in np.arange(-6, 16, 2.0):                                                                       # 夜の街
    for z in np.arange(ZSH, ZSH + 24, 2.0): tile(x, z, (52, 52, 56), 2.0, YS)
box(3, (XR + 2.6, YS + 0.08, ZSH + 10), (0.25, 0.16, 20), (120, 120, 118))
for z, x in ((ZSH + 7, XR + 3.2), (ZSH + 17, XR - 3.0)):
    box(3, (x, YS + 2.5, z), (0.15, 5.0, 0.15), (90, 90, 92)); box(3, (x - 0.5 * np.sign(x - XR), YS + 5.0, z), (1.0, 0.12, 0.3), (255, 235, 180))
for z in np.arange(ZSH + 3, ZSH + 24, 6.0):
    box(3, (XR - 7.0, YS + 6.0, z), (4.0, 12.0, 5.5), (45, 45, 52)); box(3, (XR + 9.0, YS + 6.0, z + 2), (4.0, 12.0, 5.5), (48, 46, 50))
    r = np.random.default_rng(int(z * 7) % 1000)
    for k in range(4):
        if r.uniform() < 0.5: box(3, (XR - 4.95, YS + 2 + 2.4 * k, z + r.uniform(-1.5, 1.5)), (0.05, 1.0, 1.2), (250, 220, 150))
aabb(3, XR - 6, XR - 0.95, YS, YS + 3.0, ZSH - 0.1, ZSH, (60, 60, 64)); aabb(3, XR + 0.95, XR + 7, YS, YS + 3.0, ZSH - 0.1, ZSH, (60, 60, 64))
aabb(3, XR - 0.95, XR + 0.95, YS + 2.7, YS + 3.0, ZSH - 0.1, ZSH, (60, 60, 64))
box(3, (XR, YS + 2.85, ZSH + 0.02), (1.4, 0.25, 0.04), (30, 50, 120))                                  # 地下鉄の出入口の看板（文字なし）

# 障害物（車内）
def ob(kind, c):
    if kind == "bag":         # 床の紙袋と散らばった新聞（跳ぶ）
        box(3, c + [-0.1, 0.22, 0], (0.42, 0.44, 0.3), (190, 160, 110))
        box(3, c + [0.35, 0.03, 0.1], (0.5, 0.04, 0.4), (225, 222, 210), 0.4)
        box(3, c + [-0.45, 0.03, -0.2], (0.45, 0.04, 0.35), (225, 222, 210), -0.3)
    elif kind == "drunk":     # 座席で眠りこけた酔っぱらいの脚（右へよける）
        x0 = -CW + 0.3
        box(3, (x0, 0.75, c[2]), (0.45, 0.6, 0.45), (50, 52, 60)); box(3, (x0 + 0.05, 1.18, c[2]), (0.2, 0.24, 0.22), (200, 170, 150))
        box(3, (x0 + 0.05, 1.2, c[2] + 0.01), (0.22, 0.2, 0.22), (40, 40, 40))
        for k in (-0.12, 0.12):
            for q in seg_faces([x0 + 0.2, 0.5, c[2] + k], [0.05, 0.12, c[2] + k + 0.05], 0.13, 0.13, (45, 47, 55)): add_face(3, q[0], q[1])
            box(3, (0.1, 0.06, c[2] + k + 0.05), (0.25, 0.1, 0.12), (25, 25, 25))
        box(3, (-0.2, 0.08, c[2] - 0.5), (0.1, 0.16, 0.1), (200, 160, 40))                                # 転がった缶
    elif kind == "banner":    # 外れて垂れ下がった中吊り広告（しゃがむ）
        box(3, c + [0, 1.55, 0], (2.4, 0.7, 0.02), (235, 230, 215))
        box(3, c + [0, 1.55, -0.01], (2.0, 0.5, 0.01), (200, 70, 60))
        box(3, c + [0, 1.92, 0], (2.4, 0.03, 0.03), (150, 150, 150))
    elif kind == "suitcase":  # 倒れたキャリーケース（跳ぶ）
        box(3, c + [0.05, 0.22, 0], (0.95, 0.44, 0.6), (60, 120, 170), 0.15)
        box(3, c + [0.6, 0.45, 0], (0.05, 0.5, 0.05), (160, 160, 165))
for (t, k), nm in zip(EV1, EV1_KIND): ob(nm, np.array([0, 0, z_runA(t)]))

def build_static():
    out = {}
    for k, faces in LAYERS.items():
        V = np.array([f[0] for f in faces]); C = np.array([f[1] for f in faces])
        n = np.cross(V[:, 1] - V[:, 0], V[:, 2] - V[:, 0]); nn = np.linalg.norm(n, axis=1); nn[nn == 0] = 1
        out[k] = (V, C, n / nn[:, None])
    return out
STATIC = build_static()
def _zone_masks():
    m = {}
    for k, (V, C, N) in STATIC.items():
        c = V.mean(1); zmin = V[..., 2].min(1)
        beyond = zmin > ZPE + 0.25
        right = beyond & (c[:, 0] > XAL + 1.2)
        left = beyond & ~right
        m[k] = (~beyond, ~right, ~left)        # 分かれ道まで／左ルート（右側を隠す）／右ルート（左側を隠す）
    return m
ZONES = _zone_masks()

# ---------------- 車掌 ----------------
NAVY, GOLD, GLOVE, SKIN = (28, 34, 58), (200, 170, 80), (240, 240, 235), (165, 165, 160)
CAPC, BRIM = (24, 28, 48), (12, 12, 14)
def conductor_faces(pos, yaw, t, phase=0.0, run=True, pose="punch", hb=0.0, bow=0.0, tilt=0.0, lean=0.0, lantern=False, reach=0.0, eyes=1.0):
    """bow：うつむき（帽子のつばで目が隠れる）／tilt：首をかしげる／pose：punch（改札鋏）・reach（手を伸ばす）"""
    out = []
    fw = np.array([math.sin(yaw), 0, math.cos(yaw)]); rt = perp(fw); up = np.array([0, 1.0, 0])
    ub = up * math.cos(lean) + fw * math.sin(lean); fb = fw * math.cos(lean) - up * math.sin(lean)
    def B_(c, size, col, bias=0.0, pitch=0.0):
        out.extend((q, np.array(col, float), bias) for q in box_faces(np.asarray(c, float), size, yaw, pitch))
    def S_(a, b, w, d, col, bias=0.0): out.extend(seg_faces(a, b, w, d, col, bias))
    sw = math.sin(phase * 2 * math.pi) if run else 0.0
    pos = np.asarray(pos, float) + up * (0.05 * abs(sw) if run else 0.0)
    hip = pos + up * 0.92
    for sd in (-1, 1):
        h = hip + rt * sd * 0.1
        knee = h - up * 0.45 + fw * 0.26 * sw * sd if run else h - up * 0.45
        foot = knee - up * 0.43 - fw * 0.15 * max(0, -sw * sd) if run else knee - up * 0.43
        S_(h, knee, 0.15, 0.15, NAVY); S_(knee, foot, 0.13, 0.13, NAVY); B_(foot + fw * 0.06 + up * 0.03, (0.12, 0.07, 0.28), (10, 10, 12))
    tc = hip + ub * 0.32
    B_(tc, (0.44, 0.66, 0.26), NAVY, 0.0, lean)
    for i in range(4): B_(tc + fb * 0.135 - ub * (0.22 - 0.13 * i), (0.04, 0.04, 0.01), GOLD, 0.05, lean)
    B_(tc + ub * 0.2 + fb * 0.135 + rt * 0.12, (0.08, 0.05, 0.01), GOLD, 0.05, lean)        # 胸章（文字なし）
    uh = ub * math.cos(tilt) + rt * math.sin(tilt); rh = rt * math.cos(tilt) - ub * math.sin(tilt)
    neck = hip + ub * 0.66
    fh = fb * math.cos(bow) - uh * math.sin(bow); uh2 = uh * math.cos(bow) + fb * math.sin(bow)
    head = neck + uh * 0.13 + fb * 0.05 * math.sin(bow)
    B_(neck, (0.1, 0.1, 0.1), SKIN, hb)
    B_(head, (0.2, 0.25, 0.22), SKIN, hb, lean + bow)
    B_(head + uh2 * 0.15, (0.24, 0.1, 0.26), CAPC, hb + 0.12, lean + bow)                     # 制帽
    B_(head + uh2 * 0.1 + fh * 0.16, (0.22, 0.02, 0.12), BRIM, hb + 0.15, lean + bow)        # つば
    B_(head + uh2 * 0.17 + fh * 0.13, (0.08, 0.04, 0.01), GOLD, hb + 0.2, lean + bow)        # 帽章（文字なし）
    f = head + fh * 0.112
    if eyes > 0:
        for sd in (-1, 1):                     # 白く濁った目
            e = f + rh * sd * 0.05 + uh2 * 0.03
            B_(e, (0.05, 0.035, 0.01), (225, 228, 222), hb + 0.6, lean + bow)
            B_(e + fh * 0.004, (0.022, 0.022, 0.01), (170, 175, 170), hb + 0.66, lean + bow)
    m = f - uh2 * 0.065                         # 耳まで裂けそうな笑顔
    B_(m, (0.18, 0.04, 0.01), (70, 15, 20), hb + 0.55, lean + bow)
    B_(m + fh * 0.003, (0.16, 0.02, 0.01), (220, 215, 190), hb + 0.62, lean + bow)
    for sd in (-1, 1): B_(f + rh * sd * 0.095 - uh2 * 0.04, (0.025, 0.05, 0.01), (70, 15, 20), hb + 0.58, lean + bow)
    sh = {sd: hip + ub * 0.58 + rt * sd * 0.24 for sd in (-1, 1)}
    for sd in (-1, 1):
        if sd > 0 and (pose == "reach" or reach > 0):
            hand = sh[sd] + _n(fw + up * 0.15) * (0.35 + 0.3 * max(reach, 1.0 if pose == "reach" else 0))
        elif sd > 0:                            # 改札鋏を胸の前で
            hand = sh[sd] + fw * 0.3 - up * 0.12 - rt * 0.1
        else:
            hand = sh[sd] - up * 0.5 + fw * (0.12 * sw if run else 0.05)
            if lantern: hand = sh[sd] - up * 0.3 + fw * 0.25
        el = sh[sd] + (hand - sh[sd]) * 0.5 - up * 0.06 + rt * sd * 0.05
        S_(sh[sd], el, 0.12, 0.12, NAVY); S_(el, hand, 0.1, 0.1, NAVY)
        B_(hand, (0.08, 0.1, 0.1), GLOVE, 0.05)
        if sd > 0 and pose != "reach": B_(hand + fw * 0.08 + up * 0.03, (0.03, 0.05, 0.14), (190, 190, 195), 0.08)   # 改札鋏
        if sd < 0 and lantern:
            B_(hand - up * 0.15, (0.12, 0.18, 0.12), (40, 40, 40), 0.06); B_(hand - up * 0.15, (0.08, 0.12, 0.13), (255, 230, 150), 0.1)
    return out

def shutter_bottom(t):
    """シャッターの下端の高さ（YS+1.1 の半開き → 連打で YS まで下ろす）"""
    if t < TAPSHUT[0]: return YS + 1.1
    u = (t - TAPSHUT[0]) / (TAPSHUT[1] - TAPSHUT[0])
    return YS + 1.1 * (1 - min(1.0, u ** 1.3)) + 0.01
def shutter_faces(t):
    b = shutter_bottom(t); top = YS + 2.7; out = []
    shake = 0.03 * math.exp(-(t - T_BANG) * 8) * math.sin(t * 70) if t > T_BANG else 0.0
    c = np.array([XR, (b + top) / 2, ZSH + shake])
    out += [(q, np.array((150, 152, 156), float), 0.0) for q in box_faces(c, (1.9, top - b, 0.05))]
    for y in np.arange(b + 0.1, top, 0.2): out += [(q, np.array((110, 112, 116), float), 0.02) for q in box_faces(np.array([XR, y, ZSH + 0.03 + shake]), (1.9, 0.015, 0.01))]
    out += [(q, np.array((90, 92, 96), float), 0.03) for q in box_faces(np.array([XR, b + 0.03, ZSH + 0.03]), (1.9, 0.06, 0.06))]
    return out

# ---------------- カメラ ----------------
def tap_env(t): return max([win_env(t, w) for w in TAP_WINDOWS] + [0.0])
def hand_box(pos, yaw, off, size=(0.1, 0.1, 0.16), col=(222, 200, 182), bias=0.6, pitch=0.0):
    fw = np.array([math.sin(yaw), 0, math.cos(yaw)]); rt = perp(fw)
    c = pos + rt * off[0] + np.array([0, off[1], 0]) + fw * off[2]
    return [(q, np.array(col, float), bias) for q in box_faces(c, size, yaw, pitch)]

def cd_intro(t, campos):
    start = np.array([0.0, 0, Z_CD])
    if t < T_PEEK[0] - 0.2: return None
    bow = math.radians(35) * (1 - ease((t - T_RAISE[0]) / (T_RAISE[1] - T_RAISE[0])))
    tilt = 0.4 * ease((t - T_RAISE[1]) / 0.25)
    if t < T_RUSH0:
        p = start + np.array([0, 0, 0.6 * ease((t - T_PEEK[0]) / (T_PEEK[1] - T_PEEK[0]))]); kw = dict(run=False, bow=bow, tilt=tilt)
    else:
        u = ease((t - T_RUSH0) / (T_FACE - T_RUSH0))
        a = start + np.array([0, 0, 0.6]); tgt = np.array([campos[0] + 0.1, 0, campos[2] - 0.55])
        p = a + (tgt - a) * min(1, u) if t < T_BACK[0] else tgt + np.array([0, 0, -0.5 * ease((t - T_BACK[0]) / 0.4)])
        kw = dict(run=t < T_FACE, phase=t * 2.6, pose="reach", reach=u, tilt=tilt, bow=0.0)
    return p, yaw_to(p, campos), kw

LAG_A = ([RUN1, 4.0, 5.2, 6.5, 16.0, T_EL0], [1.6, 2.6, 4.5, 5.5, 6.0, 6.5])
def cd_run_a(t):
    lag = float(np.interp(t, *LAG_A))
    z = (z_runA(t) if t <= T_EL0 else ZD) - lag
    return np.array([0.1 * math.sin(t * 1.3), 0, z])
def cd_car(t, campos):
    """明かりが消えてから扉をこじ開けるまでの車掌"""
    z0 = z_runA(T_EL0)
    if t < EYES[0]: return np.array([0.0, 0, z0 - 6.5]), 0.0, dict(run=False)
    if t < EYES[1]:
        u = (t - EYES[0]) / (EYES[1] - EYES[0])
        z = z0 - 6.5 + 7.1 * ease(u); x = -0.5 * math.sin(math.pi * min(1, u * 1.1))
        p = np.array([x, 0, z]); return p, 0.0 if u < 0.85 else yaw_to(p, campos), dict(run=False, phase=t * 1.2)
    p = np.array([0.05, 0, z0 + 0.6])
    k = ease((t - TAPDOOR[0]) / (TAPDOOR[1] - TAPDOOR[0]))
    p = p + np.array([0.25 * k, 0, 0.0])
    return p, yaw_to(p, campos), dict(run=False, tilt=0.45, pose="reach" if t > TAPDOOR[0] else "punch", reach=k, lean=0.15 * k,
                                      hb=0.3 if t < T_FACE2 + 0.6 else 0.0)
def door_gap(t):
    if t < TAPDOOR[0]: return 0.0
    u = (t - TAPDOOR[0]) / (TAPDOOR[1] - TAPDOOR[0])
    return min(1.0, 0.75 * u ** 1.6 + 0.02 * math.sin(t * 37) * (u < 1) + 0.25 * ease((t - TAPDOOR[1]) / 0.2))
def side_door(t):
    g = door_gap(t); out = []
    for k in (-1, 1):
        c = np.array([CW + 0.05, 1.05, ZD + k * (0.32 + 0.6 * g)])
        out += [(q, np.array((175, 178, 182), float), 0.0) for q in box_faces(c, (0.06, 2.0, 0.62))]
        out += [(q, np.array((14, 16, 20), float), 0.02) for q in box_faces(c + [-0.035, 0.35, 0], (0.01, 0.7, 0.4))]
    return out
LAG_B = ([T_OUT[1], 14.5, TILT[1], T_GRAB - 0.25, T_GRAB, T_BREAK, T_BREAK + 1.0, T_FORK],
         [1.5, 2.6, 3.4, 1.0, 0.45, 0.45, 4.5, 8.0])
def cd_run_b(t):
    lag = float(np.interp(t, *LAG_B)); s = max(0.0, s_runB(t) - lag)
    p = b_at(s) if s_runB(t) - lag >= 0 else np.array([XP, 0, ZD + 1.0 + (s_runB(t) - lag)])
    return np.array([p[0] + 0.1 * math.sin(t * 1.3), p[1], p[2]])

def camera(t):
    if t < RUN1:                                             # 冒頭：目覚め → 誰もいない → 車掌
        kb = ease((t - T_BACK[0]) / (T_BACK[1] - T_BACK[0]))
        pos = np.array([X_SEAT * (1 - kb) + 0.0 * kb, Y_SIT + (EYE - Y_SIT) * kb + 0.01 * math.sin(t * 5), Z0])
        kr = ease((t - T_LOOKR[0]) / (T_LOOKR[1] - T_LOOKR[0]))
        yaw = math.pi / 2 - (math.pi / 2) * kr * (1 - ease((t - T_TURN0[0]) / (T_TURN0[1] - T_TURN0[0])))
        kt = ease((t - T_TURN0[0]) / (T_TURN0[1] - T_TURN0[0]))
        yaw = yaw if kt == 0 else (math.pi / 2) * (1 - kt) + math.pi * kt
        if t < T_TURN0[0]: yaw = math.pi / 2 * (1 - kr)
        yaw = yaw + math.pi * kb
        pitch = math.radians(-8) * (1 - ease(t / 0.5))
        figs = []
        r = cd_intro(t, pos)
        if r is not None:
            p, y, kw = r
            figs += conductor_faces(p, y, t, hb=0.3 if t > T_FACE - 0.4 else 0.0, **kw)
        if T_FACE - 0.1 < t < T_BACK[0] + 0.1:
            sh = 0.04 * ease((t - (T_FACE - 0.1)) / 0.1); pos = pos + np.array([math.sin(t * 61) * sh, math.sin(t * 53) * sh, 0])
        return pos, yaw, pitch, 0.0, [("faces", figs)]
    if t < T_EL0:                                            # 車内を逃げる
        z = z_runA(t); e = tap_env(t)
        by, roll = run_bob(t, 0.08 + 0.03 * e, 3.0 * (1 + BOOST * e)); dy, dp = hop(t, EV1)
        lat, droll, dyaw = carve(t, EV1); roll += droll
        x0 = 0.0
        pos = np.array([x0 + lat * 0.7, EYE + by + dy, z])
        return pos, dyaw, dp, roll, [("faces", conductor_faces(cd_run_a(t), 0.0, t, phase=t * 1.8))]
    if t < T_OUT[0]:                                         # 明かりが消える → 目を閉じる → 目の前に車掌 → 開かない乗降扉
        z0 = z_runA(T_EL0)
        u = ease((t - T_TURND[0]) / (T_TURND[1] - T_TURND[0]))
        pos = np.array([0.75 * u, EYE, z0 + (ZD - z0) * u])
        yaw = (math.pi / 2) * u
        if EYES[0] <= t < EYES[1]: pos = pos + np.array([0, 0.01 * math.sin(t * 4), 0])
        if T_FACE2 - 0.05 <= t < T_FACE2 + 0.4:
            sh = 0.035 * math.exp(-(t - T_FACE2) * 6); pos = pos + np.array([math.sin(t * 61) * sh, math.sin(t * 53) * sh, 0])
        figs = []
        if TAPDOOR[0] - 0.15 < t < TAPDOOR[1] + 0.2:        # 扉のすき間に指をかけてこじ開ける
            g = door_gap(t)
            for k in (-1, 1):
                figs += [(q, np.array((222, 200, 182), float), 0.6) for q in box_faces(np.array([CW - 0.05, 1.25 + 0.05 * k, ZD + k * (0.05 + 0.6 * g)]), (0.12, 0.1, 0.08), yaw)]
                figs += seg_faces(pos + np.array([0.0, -0.45, k * 0.22]), np.array([CW - 0.12, 1.25, ZD + k * (0.05 + 0.6 * g)]), 0.09, 0.09, (60, 64, 80), 0.5)
            jit = 0.02 * math.sin(t * 41); pos = pos + np.array([0, jit, 0])
        p, y, kw = cd_car(t, pos)
        figs += conductor_faces(p, y, t, **kw)
        return pos, yaw, 0.0, 0.0, [("faces", figs)]
    if t < T_FORK:                                           # ホーム → エスカレーター → コンコース
        if t < T_OUT[1]:
            u = ease((t - T_OUT[0]) / (T_OUT[1] - T_OUT[0]))
            a = np.array([0.75, 0, ZD]); b = np.array([XP, 0, ZD + 1.0])
            q = a + (b - a) * u
            yaw = math.pi / 2 - (math.pi / 2) * ease((t - T_OUT[0]) / (T_OUT[1] - T_OUT[0]) * 1.2)
            by, roll = run_bob(t, 0.07, 3.0); pos = np.array([q[0], EYE + by, q[2]]); dp = 0.0
        else:
            s = s_runB(t); tl = win_env(t, TILT, 0.3)
            by, roll = run_bob(t, 0.08, 3.0); dy, dp = hop(t, EV2); yaw = 0.0
            p = b_at(s); pos = np.array([p[0], p[1] + EYE + by + dy, p[2]])
            ph = 2 * math.pi * (t - TILT[0]) / 1.65                # 白線の上でふらつく（左右に大きく傾く）
            roll += math.radians(14) * math.sin(ph) * tl; pos[0] += 0.12 * math.sin(ph - 0.6) * tl; yaw += math.radians(5) * math.sin(ph) * tl
            if T_GRAB - 0.3 <= t <= T_BREAK + 0.2:
                k = ease((t - (T_GRAB - 0.3)) / 0.3) * (1 - ease((t - T_BREAK) / 0.2))
                yaw = math.radians(170) * k; dp += math.radians(6) * k
                roll += math.radians(5) * math.sin(t * 23) * k
        figs = []
        if t < T_OUT[1] + 0.3:
            cp, cy, kw = cd_car(TAPDOOR[1], pos)
            u = ease((t - T_OUT[0]) / 0.6); cp = cp + (np.array([0.75, 0, ZD]) - cp) * u
            figs = conductor_faces(cp, cy, t, phase=t * 1.8, run=u > 0.2, pose="reach", reach=1.0)
        else:
            pose = "reach" if T_GRAB - 0.3 <= t < T_BREAK + 0.2 else "punch"
            cp = cd_run_b(t)
            figs = conductor_faces(cp, 0.0, t, phase=t * 1.8, pose=pose, hb=0.3 if T_GRAB - 0.4 < t < T_BREAK else 0.0)
        if T_GRAB - 0.1 <= t < T_BREAK:
            fwc = np.array([math.sin(yaw), 0, math.cos(yaw)])
            figs += [(q, np.array(GLOVE, float), 0.6) for q in box_faces(pos + perp(fwc) * -0.28 + fwc * 0.25 + [0, -0.3, 0], (0.1, 0.1, 0.16), yaw)]
        return pos, yaw, dp, roll, [("faces", figs)]
    if t < T_WRONG:
        u = t - T_FORK; yaw = 0.0
        if 0.5 < u < 1.5: yaw = -0.6 * math.sin(math.pi * (u - 0.5))         # 左：立入禁止の扉（線路へ）
        elif 1.6 < u < 2.6: yaw = 0.55 * math.sin(math.pi * (u - 1.6))       # 右：出口の階段
        return np.array([P0[0], P0[1] + EYE + 0.04 * math.sin(t * 7), P0[2]]), yaw, 0.0, 0.0, []
    if t < T_REW: return camera_wrong(t)
    if t < T_CORRECT:
        k = (t - T_REW) / (T_CORRECT - T_REW)
        tl = T_DEAD - (T_DEAD - T_WRONG + 0.01) * ease(k)
        if tl <= T_WRONG + 0.02: return np.array([P0[0], P0[1] + EYE, P0[2]]), 0.0, 0.0, 0.0, []
        return camera_wrong(tl)
    return camera_correct(t)

def camera_wrong(t):
    s = s_wrong(t); moving = t < T_ARRW
    by, roll = run_bob(t, 0.08 if moving else 0.006, 3.0 if moving else 1.0)
    pos = WRONG.at(s) + [0, EYE + by, 0]
    yaw = WRONG.yaw(s); pitch = 0.0
    if abs(t - T_DROPW) < 0.35: pitch = math.radians(-18) * math.sin(math.pi * (t - T_DROPW + 0.35) / 0.7)   # 線路に飛び降りる
    kin = ease((t - T_INW[0]) / (T_INW[1] - T_INW[0]))                         # くぼみの奥で、線路の方（-x）を向く
    yaw = yaw + ((-math.pi / 2) - yaw) * kin
    pos = pos + np.array([0, -0.15 * kin, 0])
    kl = ease((t - T_LOOKW[0]) / (T_LOOKW[1] - T_LOOKW[0]))                    # ゆっくり左（-z）を向く
    yaw += -math.radians(62) * kl
    figs = []
    if t > T_INW[0]:                                                           # だるまさん：歩いてきて立ち止まり、こちらを見る ×2 → 遠ざかる → すぐ隣に
        k0 = T_INW[1] + 0.1
        keys = [(k0, ZAL - 6.5), (FREEZE1[0], ZAL - 0.2), (FREEZE1[1], ZAL - 0.2), (T_GONE, ZAL + 5.0)]
        z = float(np.interp(t, [k[0] for k in keys], [k[1] for k in keys]))
        p = np.array([0.3, YT, z]); walking = not (FREEZE1[0] <= t < FREEZE1[1] or FREEZE2[0] <= t < FREEZE2[1]) and t < T_GONE
        look = max(win_env(t, (FREEZE1[0] + 0.15, FREEZE1[1] - 0.15), 0.2), win_env(t, (FREEZE2[0] + 0.15, FREEZE2[1] - 0.15), 0.2))
        y = 0.0 + (yaw_to(p, pos) - 0.0) * look
        kw = dict(run=walking, phase=t * 0.9, lantern=True, tilt=0.45 * look)
        if t >= T_GONE: p = None
        if t > T_SIDE - 0.4:                                                   # 遠ざかったはずが、すぐ左隣に
            p = np.array([XAL + 0.1, YT, ZAL - 0.85]); y = yaw_to(p, pos)
            kw = dict(run=False, lantern=True, tilt=0.5 * ease((t - T_SIDE) / 0.3), hb=0.3)
            if t >= T_LUNGE:
                lu = ease((t - T_LUNGE) / LUNGE_DUR)
                fwc = np.array([math.sin(yaw), 0, math.cos(yaw)])
                tgt = np.array([pos[0], YT, pos[2]]) + fwc * 0.5
                p = p + (tgt - p) * lu; kw.update(pose="reach")
        if p is not None and t < T_GONE + 0.05 or t > T_SIDE - 0.4: figs.append(("faces", conductor_faces(p, y, t, **kw)))
    if t > T_LUNGE:
        sh = 0.08 * math.exp(-(t - T_LUNGE) * 5); pos = pos + np.array([math.sin(t * 83) * sh, math.sin(t * 71) * sh, 0])
    return pos, yaw, pitch, roll if moving else 0.0, figs

def camera_correct(t):
    s = s_correct(t); moving = t < T_ARRC
    by, roll = run_bob(t, 0.08 if moving else 0.006, 3.0 if moving else 1.0)
    pos = RIGHT.at(s) + [0, EYE + by, 0]
    dy, dp = hop(t, EVC); pos = pos + [0, dy, 0]
    yaw = RIGHT.yaw(s); pitch = dp
    if OFF + 0.8 < s < OFF + 9.0: pitch += math.radians(15)                    # 階段を見上げながら
    ks = ease((t - T_TURNS[0]) / (T_TURNS[1] - T_TURNS[0]))                    # 振り返る（シャッターの方、-z）
    yaw += math.pi * ks
    pitch += math.radians(-6) * ks
    figs = []
    if TAPSHUT[0] - 0.15 < t < T_CLOSED + 0.25:                               # シャッターの下端をつかんで引き下ろす（連打）
        b = shutter_bottom(t)
        for k in (-1, 1):
            hp = np.array([XR + k * 0.3, b + 0.02 + 0.03 * math.sin(t * 40), ZSH + 0.08])
            figs.append(("faces", [(q, np.array((222, 200, 182), float), 0.5) for q in box_faces(hp, (0.11, 0.1, 0.12), yaw)]))
            figs.append(("faces", seg_faces(pos + np.array([k * 0.22, -0.4, -0.1]), hp + np.array([0, -0.04, 0.05]), 0.09, 0.09, (60, 64, 80), 0.45)))
    if t >= T_BANG - 0.02:                                                     # ボコッと膨らんだ人の形 ＋ 突き抜けた手とハンコ
        u = ease((t - T_BANG) / 0.08)
        bl = 0.16 * u * (1 - 0.3 * ease((t - T_RETRACT[1]) / 0.6))
        SC = np.array((160, 162, 166), float)
        figs.append(("faces", [(q, SC, 0.1) for q in box_faces(np.array([XR + 0.1, YS + 1.15, ZSH + 0.03 + bl / 2]), (0.55, 0.75, bl + 0.01))]))
        figs.append(("faces", [(q, SC, 0.12) for q in box_faces(np.array([XR + 0.12, YS + 1.68, ZSH + 0.03 + bl * 0.55]), (0.26, 0.3, bl * 1.1 + 0.01))]))
        for k in (-1, 1): figs.append(("faces", [(q, SC, 0.11) for q in box_faces(np.array([XR + 0.1 + k * 0.4, YS + 1.3, ZSH + 0.03 + bl * 0.35]), (0.18, 0.45, bl * 0.7 + 0.01))]))
        ext = ease((t - T_BANG) / 0.1)                                         # 突き抜ける → 切符の上へ → ポン → 引っこむ
        hole = np.array([XR + 0.28, YS + 1.42, ZSH + 0.02])
        fwc = np.array([math.sin(yaw), 0, math.cos(yaw)]); rtc = perp(fwc)
        tk = pos + fwc * 0.5 + np.array([0, -0.12, 0]) - rtc * 0.05            # 差し出した切符の位置
        p1 = hole + np.array([0.05, 0.12, 0.4])                                  # 突き抜けた直後
        p2 = tk + np.array([0, 0.18, -0.02])                                     # 切符の真上
        p3 = tk + np.array([0, 0.06, 0])                                         # ポン
        hand = hole + (p1 - hole) * ext
        hand = hand + (p2 - hand) * ease((t - (T_TICKET[1] - 0.1)) / 0.35)
        hand = hand + (p3 - hand) * (ease((t - (T_STAMP - 0.08)) / 0.08) - ease((t - (T_STAMP + 0.12)) / 0.15) * 0.8)
        hand = hand + (hole - hand) * ease((t - T_RETRACT[0]) / (T_RETRACT[1] - T_RETRACT[0]))
        if np.linalg.norm(hand - hole) > 0.03:
            figs.append(("faces", seg_faces(hole, hand + np.array([0, 0.05, -0.05]), 0.12, 0.12, NAVY, 0.3)))
            figs.append(("faces", [(q, np.array(GLOVE, float), 0.4) for q in box_faces(hand + np.array([0, 0.08, 0]), (0.13, 0.12, 0.14))]))
            figs.append(("faces", [(q, np.array((25, 25, 28), float), 0.42) for q in box_faces(hand + np.array([0, 0.0, 0.02]), (0.05, 0.12, 0.05))]))   # ハンコの柄
            figs.append(("faces", [(q, np.array((150, 30, 30), float), 0.45) for q in box_faces(hand + np.array([0, -0.07, 0.02]), (0.09, 0.03, 0.09))]))  # ハンコの面（朱肉）
        for k in range(6):                                                    # 突き破った穴のまわりのめくれ
            a = k * math.pi / 3
            figs.append(("faces", [(q, np.array((120, 122, 126), float), 0.2) for q in box_faces(hole + np.array([0.12 * math.cos(a), 0.12 * math.sin(a), 0.04]), (0.07, 0.07, 0.05))]))
    if t >= T_TICKET[0]:                                                       # 自分の切符を差し出す → ポン（朱色の印）
        u = ease((t - T_TICKET[0]) / (T_TICKET[1] - T_TICKET[0]))
        figs.append(("faces", hand_box(pos, yaw, (-0.05, -0.55 + 0.38 * u, 0.3 + 0.12 * u), (0.12, 0.08, 0.14), bias=0.55)))
        figs.append(("faces", hand_box(pos, yaw, (-0.05, -0.5 + 0.38 * u, 0.38 + 0.12 * u), (0.2, 0.004, 0.11), (230, 215, 170), 0.6)))   # 切符（手のひらにのせて、上を向ける）
        if t >= T_STAMP:
            figs.append(("faces", hand_box(pos, yaw, (-0.05, -0.12 + 0.004, 0.5), (0.06, 0.003, 0.06), (190, 30, 30), 0.65)))
    return pos, yaw, pitch, roll if moving else 0.0, figs

# ---------------- レンダラー ----------------
def flicker(t):
    r = np.random.default_rng(int(t * 10))
    return 0.72 if r.uniform() < 0.06 else 1.0
def render3d(t):
    pos, yaw, pitch, roll, figs = camera(t)
    figs = figs + [("faces", side_door(t))]
    if t >= T_CORRECT or T_FORK - 0.5 <= t < T_WRONG: figs = figs + [("faces", shutter_faces(t))]
    f = F0 * (1 - 0.09 * tap_env(t))
    power = flicker(t)
    tunnel = T_DROPW < t < T_CORRECT
    street = t >= T_CORRECT and pos[1] > YS + 0.5 and pos[2] > ZSH - 1
    if tunnel: power *= 0.5
    if EYES[0] - 0.4 <= t < EYES[1] + 0.05: power *= 0.12 + 0.88 * (1 - ease((t - (EYES[0] - 0.4)) / 0.15)) * (int(t * 20) % 3 != 0)   # 明かりが消える
    if street: power *= 0.8
    if t < T_WAKE[1]: power *= 0.3 + 0.7 * ease(t / T_WAKE[1])
    img = Image.new("RGB", (RW, RH), (0, 0, 0)); d0 = ImageDraw.Draw(img)
    for y in range(RH):
        k = y / RH
        d0.line([(0, y), (RW, y)], fill=(int(6 + 8 * k), int(7 + 9 * k), int(14 + 14 * k)))
    d = ImageDraw.Draw(img); cam = (pos, yaw, pitch, roll)
    fc = np.array([12, 13, 18], float)
    zi = 0 if t < T_FORK + 0.3 else (1 if t < T_CORRECT else 2)
    if T_FORK - 0.5 <= t < T_WRONG: zi = None
    def zsel(k):
        V, C, N = STATIC[k]
        if zi is None:
            m = V[..., 2].min(1) < ZEND + 3.0
        else: m = ZONES[k][zi]
        return V[m], C[m], N[m]
    V1, C1, N1 = zsel(1)
    draw_layer(d, V1, C1 * power, N1, cam, f, fc)
    V3, C3, N3 = zsel(3); C3 = C3 * power
    mf = [q for fg in figs for q in fg[1]]
    B3 = np.zeros(len(V3))
    if mf:
        MV = np.array([np.array(e[0], float) for e in mf]); MC = np.array([e[1] for e in mf], float) * (0.6 + 0.4 * power)
        MB = np.array([e[2] if len(e) > 2 else 0.0 for e in mf])
        B3 = np.concatenate([B3, MB])
        n = np.cross(MV[:, 1] - MV[:, 0], MV[:, 2] - MV[:, 0]); nn = np.linalg.norm(n, axis=1); nn[nn == 0] = 1
        V3, C3, N3 = np.concatenate([V3, MV]), np.concatenate([C3, MC]), np.concatenate([N3, n / nn[:, None]])
    draw_layer(d, V3, C3, N3, cam, f, fc, B3)
    if T_DEAD <= t < T_REW: img = Image.new("RGB", (RW, RH), (0, 0, 0))
    if t < T_WAKE[1]:                                         # まぶた
        k = 1 - ease(t / T_WAKE[1]); dd = ImageDraw.Draw(img); h = int(RH / 2 * k)
        dd.rectangle([0, 0, RW, h], fill=(0, 0, 0)); dd.rectangle([0, RH - h, RW, RH], fill=(0, 0, 0))
    return img

def summary():
    return (f"尺 {DUR:.2f}s / 顔 {T_FACE:.2f} / 車内 {ZD:.0f}m で扉 {T_EL0:.2f} 連打 {TAPDOOR[0]:.2f}-{TAPDOOR[1]:.2f} 飛び出す {T_OUT[0]:.2f}"
            f" / 目を閉じろ {EYES[0]:.2f}-{EYES[1]:.2f} 傾ける {TILT[0]:.2f}-{TILT[1]:.2f} / つかまれる {T_GRAB:.2f} 振りほどく {T_BREAK:.2f} / 分かれ道 {T_FORK:.2f}"
            f" / 左へ {T_WRONG:.2f} 待避所 {T_ARRW:.2f} 飛び降りる {T_DROPW:.2f} 動くな {FREEZE1[0]:.2f} 遠ざかる {T_GONE:.2f} 隣に顔 {T_SIDE:.2f} 襲う {T_LUNGE:.2f} DEAD {T_DEAD:.2f}"
            f" / 巻き戻し {T_REW:.2f} / 右へ {T_CORRECT:.2f} シャッター {T_SHUT_DUCK:.2f} 着く {T_ARRC:.2f} 連打 {TAPSHUT[0]:.2f}-{TAPSHUT[1]:.2f} ドンッ {T_BANG:.2f} 切符 {T_TICKET[0]:.2f} ポン {T_STAMP:.2f} 成功 {T_SUCCESS:.2f}")

if __name__ == "__main__" and len(sys.argv) > 1:
    if sys.argv[1] == "--clean":
        out, t0, t1 = sys.argv[2], float(sys.argv[3]), float(sys.argv[4])
        p = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", "720x1280", "-r", "30", "-i", "-",
                              "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-pix_fmt", "yuv420p", out], stdin=subprocess.PIPE)
        for i in range(int(round((t1 - t0) * 30))):
            t = t0 + i / 30; img = render3d(t)
            if T_REW <= t < T_CORRECT: img = vhs(img, t)
            p.stdin.write(img.resize((720, 1280), Image.BILINEAR).tobytes())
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
