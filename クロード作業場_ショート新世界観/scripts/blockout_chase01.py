"""逃げろ 新シリーズ（三人称チェイスカム）第1話：夕焼けの黄金の田舎×巨大な案山子 ブロックアウト

夕焼けのあぜ道。背後の田んぼの巨大な案山子が首だけこちらへ回す → 一歩 → 体を折り曲げ、顔が主人公の真上まで迫る。
カメラが背中側へ回り込み、あぜ道を逃げる（軽トラ・用水路・はざかけ）→ 振り向き／高い引き → 長押しダッシュ（手が叩きつけられる・つかまれる）
分かれ道（ハズレ→巻き戻し→正解）：← 鎮守の森（社の陰で「動くな」→ 木々の上から顔 → DEAD）／ 踏切 →（遮断機をくぐる → 電車 → 普通の案山子が一本）
  python3 blockout_chase01.py --clean <出力mp4> <開始秒> <終了秒>      文字なし（Higgsfieldの参照用）
  python3 blockout_chase01.py --preview <出力mp4> <開始秒> <終了秒>    場面の説明つき（確認用）
  python3 blockout_chase01.py --sheet <出力png> t1 t2 ...
  python3 blockout_chase01.py --summary
"""
import math, subprocess, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont
import blockout_ep12 as B
from blockout_ep12 import ease, win_env, simulate, first_reach, Path, box_faces, seg_faces, hop, carve, perp, yaw_to, draw_layer, _n

RW, RH = B.RW, B.RH
F0 = (RW / 2) / math.tan(math.radians(74) / 2)    # 広角（参考動画のように足元が大きく伸びる）
B.FAR = 150.0
B.LIGHT = _n(np.array([-0.35, 0.55, 0.75]))
SPEED = 15.0                                     # v7：さらに速く（約54km/h）
STRIDE = 5.4                                     # 1周期（2歩）の距離 m → 約5.6歩/秒の全力疾走
HAZE = np.array([236, 150, 92], float)          # 地平線のもや（夕焼け）
SUN_DIR = _n(np.array([0.0, 0.06, 1.0]))         # 太陽：道の消える一点の真上（真正面の逆光）

# ---------------- タイムライン ----------------
# v5：全体30秒。冒頭すぐに化け物 → すぐ猛スピードで走り出す。振り向きは途中1回。分かれ道は左（踏切）でそのまま成功
T_FACE = 0.85                            # 最初のコマから案山子：体を折り曲げ、顔がカメラの目の前まで迫る（編集で0.7倍スロー）
T_WHIP = (0.95, 1.3)                     # カメラが前へ振り戻る → 主人公はもう全力で走り出している
RUN1 = 0.9
EV1 = [(3.0, "right"), (5.6, "jump"), (8.4, "duck"), (10.8, "jump"), (12.8, "duck")]   # v11：一本道の見せ場にもアクション（わらロールを跳ぶ → 竹竿をくぐる）
EV1_KIND = ["truck", "canal", "hazakake", "bale", "bamboo"]
LOOK1 = (6.3, 7.5)                       # 途中で1回だけ：カメラだけが後ろへ振り向き、迫る巨大な案山子（主人公の顔は映さない）
CRANE = (-9.0, -8.0)                     # （v5では使わない）
RUSH = (9.2, 14.2)                       # 一本道を全力で駆け抜ける（見せ場・5秒）：地面すれすれ → 斜め後ろへ流れる
HOLD_R = (14.2, 17.2)                    # 「右画面を長押し！」全力で走れ
T_SLAM = 15.4                            # 横に巨大な手が叩きつけられる
EV_SLAM = [(T_SLAM + 0.15, "left")]
GRAB = (16.3, 16.9)                      # 後ろから手が伸びる「つかまれる！」
T_FORK = 18.2
T_GO = T_FORK                            # v8：止まらずに走ったまま左へ曲がる（選ぶところはスローモーション）
SLOW = (T_FORK - 0.55, T_FORK + 0.05)    # 分かれ道の手前：走ったままスロー（右を見る → 左を見る）
SLOW_RATE = 0.25
WRONG_BRANCH = False                     # v5：ハズレの道は使わない

def v_main(t, s):
    if t < RUN1: return 0.0
    v = SPEED * ease((t - RUN1) / 0.7)
    v *= 1 + 0.25 * win_env(t, HOLD_R, 0.35)
    return v
MA_T, MA_S = simulate(0, T_FORK + 0.01, v_main)
def z_run(t):
    if t < RUN1: return 0.0
    return float(np.interp(t, MA_T, MA_S))
ZC = z_run(T_FORK)                       # ここから左へ曲がり始める
ZF = ZC + 3.0                            # 分かれ道（Y字路）の真ん中
P0 = np.array([0, 0, ZF])
ROT_L, ROT_R = math.radians(125), math.radians(-125)  # Y字（v5）：踏切の道は左斜め前（-35°）、森の道は右斜め前（+35°）
def _yrot(v, a):
    x, y, z = v; ca, sa = math.cos(a), math.sin(a); return np.array([x * ca + z * sa, y, -x * sa + z * ca])
def LL(v): return _yrot(v, ROT_L)                    # 左の道の向き（ローカル → ワールド）
def LR(v): return _yrot(v, ROT_R)
def XFL(p): return P0 + LL(np.asarray(p, float) - P0)   # 左の道まわりの物を斜めに置く
def XFR(p): return P0 + LR(np.asarray(p, float) - P0)
# 左：鎮守の森（ハズレ）
XT = -6.5                                # 鳥居
GY = 1.2                                 # 森の高さ（石段の上）
LEFT = Path([XFL(q) for q in [P0, np.array([XT, 0, ZF]), np.array([XT - 3.5, GY, ZF]), np.array([-15.0, GY, ZF + 0.4])]])
def v_left(t, s):
    if s >= LEFT.L: return 0.0
    v = SPEED * ease((t - T_GO) / 0.4)
    if 6.5 < s < 10.0: v = min(v, 4.5)
    if s > LEFT.L - 1.5: v = min(v, max(0.4, (LEFT.L - s) * 2.4))
    return v
WL_T, WL_S = simulate(T_GO, T_GO + 10, v_left)
def s_left(t): return float(np.interp(t, WL_T, WL_S))
T_ARRW = first_reach(WL_T, WL_S, LEFT.L)
T_HIDE = (T_ARRW, T_ARRW + 0.5)          # 社の陰にしゃがむ
FREEZE = (T_HIDE[1] + 0.1, T_HIDE[1] + 1.6)       # 「動くな！」
T_LOOKUP = (FREEZE[1] + 0.1, FREEZE[1] + 1.2)     # ゆっくり見上げる → 木々の上から巨大な顔
T_DROP = T_LOOKUP[1] + 0.45                        # 手が降ってくる
T_DEAD = T_DROP + 0.3
T_REW = T_DEAD + 0.6
T_CORRECT = T_REW + 0.3 if WRONG_BRANCH else T_GO   # 踏切（正解）へ
# 右：踏切（正解）
XB = 28.0                               # 遮断機（v8：曲がってから少し走った先）
XR = 30.6                                # 線路（左の道と直角）
XEND = 37.5
_CV = [(1 - u) ** 2 * np.array([0, 0, ZC]) + 2 * (1 - u) * u * P0 + u * u * XFR(np.array([7.0, 0, ZF])) for u in np.linspace(0, 1, 16)]   # 走ったまま左へカーブ
RIGHT = Path(_CV + [XFR(q) for q in [np.array([XB, 0, ZF]), np.array([XEND, 0, ZF])]])
def v_right(t, s):
    if s >= RIGHT.L: return 0.0
    v = SPEED * (1 - 0.22 * ease((s - 9.0) / 8.0))          # 左へ曲がったあとは少しスピードが下がる
    if s > RIGHT.L - 2.2: v = min(v, max(0.4, (RIGHT.L - s) * 3.0))
    return v
CR_T, CR_S = simulate(T_CORRECT, T_CORRECT + 10, v_right)
def s_right(t): return float(np.interp(t, CR_T, CR_S))
T_DUCKB = first_reach(CR_T, CR_S, XB)             # 遮断機の下をくぐる
EVC = [(T_DUCKB, "duck")]
T_ARRC = first_reach(CR_T, CR_S, RIGHT.L)
T_TURNC = (T_ARRC, T_ARRC + 1.1)                  # 振り返る（カメラが正面へ回る）
T_TRAIN = (T_ARRC + 0.4, T_ARRC + 2.9)            # 電車が間を走り抜ける
T_HIT = T_TRAIN[0] + 0.432 * (T_TRAIN[1] - T_TRAIN[0])   # 線路に踏み込んだ巨大な案山子に電車が激突 → 砂の粒になって消える
T_SUCCESS = T_TRAIN[1] + 0.9                      # 「逃走成功。」
DUR = T_SUCCESS + 1.4
# 時間の流れ（出力の秒 ↔ 物語の秒）：分かれ道の手前だけスローモーション
_TAU = np.arange(0, DUR + 1 / 600, 1 / 600)
_RATE = np.array([1 - (1 - SLOW_RATE) * win_env(x, SLOW, 0.12) for x in _TAU])
_TOUT = np.concatenate([[0.0], np.cumsum((1 / 600) / _RATE[:-1])])
DUR_OUT = float(_TOUT[-1])
def story(t_out): return float(np.interp(t_out, _TOUT, _TAU))
def out_time(tau): return float(np.interp(tau, _TAU, _TOUT))

# ---------------- メッシュ ----------------
LAYERS = {1: [], 2: [], 3: []}
XF = None                                            # 置く物を斜めの道に合わせて回す（XFL / XFR）
def add_face(layer, pts, col):
    pts = [np.asarray(p, float) for p in pts]
    if XF is not None: pts = [XF(p) for p in pts]
    if len(pts) == 3: pts.append(pts[2])
    LAYERS[layer].append((np.array(pts), np.array(col, float)))
def box(layer, c, size, col, yaw=0.0):
    for q in box_faces(c, size, yaw): add_face(layer, q, col)
def quad(layer, x0, x1, z0, z1, col, y=0.0):
    add_face(layer, [(x0, y, z0), (x1, y, z0), (x1, y, z1), (x0, y, z1)], col)
def hsh(a, b): return (math.sin(a * 12.9898 + b * 78.233) * 43758.5453) % 1.0

GOLD = np.array([222, 168, 62], float)
DIRT = (156, 118, 80)
# 田んぼ（黄金の稲）：区画ごとに少しずつ色を変える
for x in np.arange(-64, 64, 4.0):
    for z in np.arange(-44, ZF + 70, 4.0 if abs(x) > 8 else 2.0):
        if XB - 1 < x + 2 < 30 and z > ZF - 3 and x > XR - 6: pass
        h = hsh(math.floor(x / 12), math.floor(z / 12)); j = hsh(x, z)
        col = GOLD * (0.86 + 0.2 * h) + np.array([0, -12, -20]) * j
        if (int(x / 4) + int(z / 4)) % 2: col = col * 0.96
        quad(1, x, x + 4, z, z + (4 if abs(x) > 8 else 2), col * (1 if abs(x) > 8 else 0.88 + 0.24 * hsh(z, x * 7)))
# あぜ道（主道）とY字の道
for z in np.arange(-44, ZF - 1.2, 0.5):                     # 土の道：轍・小石・草のすじで流れる速さが見えるように細かく
    for xi, x in enumerate((-1.2, -0.75, -0.25, 0.25, 0.75)):
        w = 0.45 if xi == 0 else 0.5
        j = hsh(x * 3.1, z * 1.7); rut = xi in (1, 3)
        c = np.array(DIRT, float) * (0.78 + 0.4 * j) * (0.85 if rut else 1.0)
        if hsh(z, x) > 0.93: c = np.array((120, 122, 70), float)     # 草のすじ
        quad(2, x, x + w, z, z + 0.5, c, 0.01)
for XF, xs in ((XFL, np.arange(-30, 0.5, 0.5)), (XFR, np.arange(-0.5, 46, 0.5))):   # Y字の左右の道（同じ土の道）
    for x in xs:
        for zi, z0 in enumerate((-1.2, -0.7, -0.2, 0.3, 0.8)):
            j = hsh(x * 2.3, z0 * 5.1); c = np.array(DIRT, float) * (0.78 + 0.4 * j) * (0.85 if zi in (1, 3) else 1.0)
            quad(2, x, x + 0.5, ZF + z0, ZF + z0 + (0.4 if zi == 4 else 0.5), c, 0.012)
XF = None
# 道ばたの稲（走るスピードが出るように、道の両側に株を並べる）
for z in np.arange(-44, ZF - 2, 1.1):
    for sd in (-1, 1):
        j = hsh(z, sd)
        box(3, (sd * (1.42 + 0.25 * j), 0.32, z + 0.3 * j), (0.3, 0.64 + 0.2 * j, 0.32), GOLD * (0.9 + 0.15 * j))
for XF, xs in ((XFL, np.arange(-30, -1.6, 1.3)), (XFR, np.arange(7.0, 46, 1.3))):   # 左右の道ばたの稲
    for x in xs:
        if abs(x - XR) < 3 or x < XT - 1: continue
        for sd in (-1, 1):
            j = hsh(x, 7 + sd); box(3, (x, 0.32, ZF + sd * (1.6 + 0.2 * j)), (0.3, 0.64, 0.32), GOLD * (0.9 + 0.15 * j))
XF = None
# ススキ：道のすぐ横に背の高い株（低いカメラの横をかすめて飛んでいく）
for z in np.arange(-30, ZF - 3, 2.3):
    j = hsh(z, 5)
    if j < 0.45: continue
    sd = -1 if hsh(z, 6) < 0.5 else 1
    x = sd * (1.25 + 0.35 * hsh(z, 8)); h = 1.3 + 0.6 * j
    for k in range(4):
        a_ = (k - 1.5) * 0.25
        for q in seg_faces([x, 0, z], [x + sd * 0.15 + a_ * 0.5, h, z + a_], 0.07, 0.07, (190, 160, 110)): add_face(3, q[0], q[1])
        box(3, (x + sd * 0.15 + a_ * 0.5, h + 0.12, z + a_), (0.12, 0.35, 0.12), (245, 225, 190))
# 電柱と電線（右側）
POLES = list(np.arange(-40, ZF, 26.0))
for z in POLES:
    box(3, (3.6, 4.5, z), (0.28, 9.0, 0.28), (70, 60, 56)); box(3, (3.6, 8.4, z), (1.6, 0.14, 0.14), (60, 52, 50))
for a, b in zip(POLES, POLES[1:]):
    for dx in (-0.7, 0.7):
        for k in range(4):
            u0, u1 = k / 4, (k + 1) / 4
            y0 = 8.45 - 0.6 * math.sin(math.pi * u0); y1 = 8.45 - 0.6 * math.sin(math.pi * u1)
            for q in seg_faces([3.6 + dx, y0, a + (b - a) * u0], [3.6 + dx, y1, a + (b - a) * u1], 0.04, 0.04, (40, 36, 40)): add_face(3, q[0], q[1])
# 遠くの農家と屋敷林
for (x, z, s) in [(-34, 30, 1.0), (-46, 70, 1.2), (38, 50, 1.1), (30, ZF + 40, 1.0), (-30, -30, 1.0), (44, -10, 1.0)]:
    box(3, (x, 2.0 * s, z), (7 * s, 4 * s, 5 * s), (190, 170, 150))
    box(3, (x, 4.6 * s, z), (8 * s, 1.4 * s, 6 * s), (60, 58, 70))
    for k in range(3): box(3, (x + (k - 1) * 4 * s, 4.5 * s, z + 5 * s), (3 * s, 9 * s, 3 * s), (46, 70, 40))

# 障害物
def ob(kind, c):
    if kind == "truck":       # 道に止まった白い軽トラ（右へよける）
        x = -0.55
        box(3, (x, 0.75, c[2] + 0.9), (1.4, 1.1, 1.3), (226, 226, 220))          # 運転席
        box(3, (x, 1.1, c[2] + 0.9), (1.3, 0.5, 1.0), (120, 140, 160))           # 窓
        box(3, (x, 0.6, c[2] - 0.9), (1.4, 0.45, 2.2), (210, 210, 205))          # 荷台
        for sd in (-1, 1):
            for dz in (-1.4, 0.9): box(3, (x + sd * 0.62, 0.25, c[2] + dz), (0.2, 0.5, 0.5), (30, 30, 32))
        for k in range(3): box(3, (x, 0.95, c[2] - 0.5 - 0.6 * k), (0.9, 0.35, 0.5), (200, 160, 70))   # 稲の束
    elif kind == "canal":     # 道を横切る用水路（跳ぶ）
        for x in np.arange(-40, 40, 4.0):
            box(3, (x + 2, 0.01, c[2]), (4.0, 0.02, 1.4), (236, 150, 120) if (int(x) // 4) % 2 else (214, 128, 118))   # 夕焼けを映す水面
            for sd in (-1, 1): box(3, (x + 2, 0.05, c[2] + sd * 0.8), (4.0, 0.1, 0.22), (150, 150, 145))
    elif kind == "bale":      # 道をふさぐ稲わらのロール（跳び越える）
        for k in range(3):
            box(3, (-0.9 + 0.9 * k, 0.42, c[2]), (0.85, 0.84, 1.0), (214, 178, 96) if k % 2 else (196, 160, 82))
            box(3, (-0.9 + 0.9 * k, 0.42, c[2]), (0.87, 0.5, 1.02), (170, 136, 70))
    elif kind == "bamboo":    # 道の上に倒れかかった竹竿（しゃがんでくぐる）
        box(3, (-2.6, 0.75, c[2]), (0.16, 1.5, 0.16), (110, 82, 52)); box(3, (2.8, 1.0, c[2]), (0.16, 2.0, 0.16), (110, 82, 52))
        for q in seg_faces([-3.2, 1.45, c[2]], [3.4, 1.45, c[2] + 0.2], 0.14, 0.14, (150, 160, 90)): add_face(3, q[0], q[1])
        for k in range(5): box(3, (-2.0 + 1.0 * k, 1.25, c[2] + 0.1), (0.5, 0.35, 0.12), (120, 150, 70))   # 竹の葉
    elif kind == "hazakake":  # はざかけ（稲を干す竿）の下をくぐる（しゃがむ）
        for sd in (-1, 1): box(3, (sd * 3.5, 0.8, c[2]), (0.14, 1.6, 0.14), (110, 82, 52)) if False else box(3, (sd * 3.5, 0.9, c[2]), (0.14, 1.8, 0.14), (110, 82, 52))
        box(3, (0, 1.52, c[2]), (7.2, 0.1, 0.1), (110, 82, 52))
        for k in range(16):
            x = -3.3 + 0.44 * k
            box(3, (x, 1.28, c[2]), (0.38, 0.46, 0.22), (206, 160, 70) if k % 2 else (190, 146, 62))
for (t, k), nm in zip(EV1, EV1_KIND): ob(nm, np.array([0, 0, z_run(t)]))
# 鎮守の森：鳥居・石段・杉・社（左の道に合わせて斜めに置く）
XF = XFL
for sd in (-1, 1): box(3, (XT, 1.9, ZF + sd * 1.7), (0.4, 3.8, 0.4), (200, 50, 36))
box(3, (XT, 3.95, ZF), (0.45, 0.35, 4.6), (40, 30, 30)); box(3, (XT, 3.4, ZF), (0.3, 0.25, 3.8), (200, 50, 36))
for (x, z) in [(-9.5, ZF - 4.0), (-9.5, ZF + 4.0), (-11.5, ZF - 2.5), (-11.5, ZF + 2.8), (-13.0, ZF)]:   # 森の入口の杉（v5：おとり）
    box(3, (x, 7, z), (1.0, 14, 1.0), (70, 48, 36))
    box(3, (x, 14, z), (5.0, 7, 5.0), (32, 56, 36))
XF = XFR
# 踏切と線路（v5）：線路は左の道と直角に交わる
for z in np.arange(ZF - 80, ZF + 80, 2.0): box(3, (XR, 0.08, z + 1), (3.4, 0.16, 2.0), (120, 112, 104))
for sd in (-1, 1): box(3, (XR + sd * 0.72, 0.22, ZF), (0.08, 0.12, 160), (170, 170, 175))
for z in np.arange(ZF - 80, ZF + 80, 0.8): box(3, (XR, 0.17, z), (2.2, 0.06, 0.22), (80, 64, 50))
for sd in (-1, 1):
    for x in (XB, XR + (XR - XB)):
        box(3, (x, 1.5, ZF + sd * 1.6), (0.18, 3.0, 0.18), (230, 230, 225))
        box(3, (x, 3.1, ZF + sd * 1.6), (0.9, 0.5, 0.2), (30, 30, 30))
        box(3, (x, 3.6, ZF + sd * 1.6), (0.7, 0.4, 0.3), (240, 210, 60))
for k in range(8): box(3, (XR + (XR - XB) + 0.0, 1.0, ZF - 1.4 + 0.18 * k * 0 + 0.0), (0.06, 0.06, 0.06), (0, 0, 0))
XF = None

def build_static():
    out = {}
    for k, faces in LAYERS.items():
        V = np.array([f[0] for f in faces]); C = np.array([f[1] for f in faces])
        n = np.cross(V[:, 1] - V[:, 0], V[:, 2] - V[:, 0]); nn = np.linalg.norm(n, axis=1); nn[nn == 0] = 1
        out[k] = (V, C, n / nn[:, None])
    return out
STATIC = build_static()

# ---------------- 回転の道具 ----------------
def rot(v, yaw, pitch=0.0):
    """box_faces と同じ向き：pitch（x軸、正で上が +z へ倒れる）→ yaw"""
    x, y, z = v; cp, sp = math.cos(pitch), math.sin(pitch)
    y, z = y * cp - z * sp, y * sp + z * cp
    ca, sa = math.cos(yaw), math.sin(yaw)
    return np.array([x * ca + z * sa, y, -x * sa + z * ca])
def F(lst, faces, bias=0.0):
    lst.extend((q, np.array(c, float) if not isinstance(c, np.ndarray) else c, bias) for q, c in faces)

# ---------------- 主人公 ----------------
SHIRT, PANTS, SKIN, HAIR, SHOE = (238, 236, 230), (38, 42, 64), (226, 186, 152), (26, 22, 22), (235, 235, 235)
def _pinterp(p, keys):
    """周期 1 のキーフレーム [(p, 値)...] を滑らかに補間（Catmull-Rom）"""
    p %= 1.0; ks = list(keys); n = len(ks)
    for i in range(n - 1):
        if ks[i][0] <= p <= ks[i + 1][0]: break
    p0, v1 = ks[i]; p1, v2 = ks[i + 1]
    v0 = ks[i - 1][1] if i > 0 else ks[-2][1]
    v3 = ks[i + 2][1] if i + 2 < n else ks[1][1]
    u = (p - p0) / max(1e-6, p1 - p0)
    return 0.5 * (2 * v1 + (-v0 + v2) * u + (2 * v0 - 5 * v1 + 4 * v2 - v3) * u * u + (-v0 + 3 * v1 - 3 * v2 + v3) * u ** 3)
# 全力疾走の1周期（p=0 で着地、0〜0.3 が接地、0.3〜0.5 は両足が浮く）
THIGH = [(0.0, 0.45), (0.12, 0.1), (0.28, -0.55), (0.4, -0.42), (0.55, 0.35), (0.72, 1.15), (0.88, 0.78), (1.0, 0.45)]
KNEE = [(0.0, 0.25), (0.1, 0.55), (0.28, 0.22), (0.45, 1.6), (0.6, 2.4), (0.75, 1.75), (0.9, 0.45), (1.0, 0.25)]
ANKLE = [(0.0, 0.05), (0.15, 0.0), (0.3, -0.75), (0.5, -0.5), (0.75, 0.1), (0.9, 0.2), (1.0, 0.05)]
def gait(phase, sd):
    p = phase + (0.0 if sd < 0 else 0.5)
    return _pinterp(p, THIGH), _pinterp(p, KNEE), _pinterp(p, ANKLE)
def step_bob(phase, amp=0.035):
    """カメラの上下（1歩ごとに1回）と左右の傾き：なめらかに"""
    return amp * math.cos(4 * math.pi * (phase - 0.12)), math.radians(1.3) * math.sin(2 * math.pi * phase)

def runner_faces(pos, yaw, t, phase=0.0, run=True, crouch=0.0, head_yaw=0.0, lean=0.12, bias=0.0):
    """v6：人間らしい全力疾走（もも上げ・かかとの引き上げ・両足が浮く瞬間・腕振り・体のひねり）。run は 0〜1 で止まった姿勢と混ぜる"""
    out = []
    rk = float(run)
    fw = np.array([math.sin(yaw), 0, math.cos(yaw)]); rt = perp(fw); up = np.array([0, 1.0, 0])
    def BX(c, size, col, b=0.0, yw=None, pt=0.0): out.extend((q, np.array(col, float), bias + b) for q in box_faces(np.asarray(c, float), size, yaw if yw is None else yw, pt))
    def SG(a, b_, w, d, col, b=0.0): out.extend((q, c, bias + b) for q, c, _ in seg_faces(a, b_, w, d, col))
    L1, L2 = 0.46, 0.45
    legs = {}
    for sd in (-1, 1):
        th, kn, an = gait(phase, sd)
        th, kn, an = th * rk, 0.06 + (kn - 0.06) * rk, an * rk
        th += 0.7 * crouch; kn += 1.3 * crouch
        legs[sd] = (th, kn, an)
    ext = max(L1 * math.cos(th) + L2 * math.cos(th - kn) for th, kn, an in legs.values()) + 0.07
    pf = phase % 0.5
    fly = 0.045 * math.sin(math.pi * (pf - 0.3) / 0.2) if (0.3 < pf < 0.5) else 0.0      # 両足が浮く
    pos = np.asarray(pos, float) + rt * 0.022 * math.sin(2 * math.pi * phase) * rk
    hip = pos + up * (ext + fly * rk)
    tw = 0.16 * math.sin(2 * math.pi * phase) * rk                                       # 腰と肩のひねり
    ln = lean + 0.85 * crouch
    ub = up * math.cos(ln) + fw * math.sin(ln)
    for sd in (-1, 1):
        th, kn, an = legs[sd]
        h = hip + rt * sd * 0.1 - fw * sd * tw * 0.1
        dth = -up * math.cos(th) + fw * math.sin(th)
        knee = h + dth * L1
        sa = th - kn
        dsh = -up * math.cos(sa) + fw * math.sin(sa)
        ankle = knee + dsh * L2
        dft = fw * math.cos(an + max(0, -sa) * 0.6) + up * math.sin(an - max(0, -sa) * 0.6)
        SG(h, knee, 0.17, 0.16, PANTS); SG(knee, ankle, 0.12, 0.12, PANTS)
        SG(ankle - dft * 0.06, ankle + dft * 0.2 - up * 0.02, 0.11, 0.08, SHOE, 0.02)
    BX(hip + up * 0.04, (0.36, 0.2, 0.22), PANTS, 0.0, yaw - tw * 0.5)                  # 骨盤
    tc = hip + ub * 0.29
    BX(tc, (0.4, 0.56, 0.23), SHIRT, 0.0, yaw + tw * 0.6, ln)
    sh = tc + ub * 0.25
    for sd in (-1, 1):
        th_same = legs[sd][0]
        al = (-1.25 * (th_same - 0.3)) * rk + 0.08 * (1 - rk)                         # 腕は反対の足と一緒に振る
        el = (1.5 + 0.4 * math.sin(al)) * rk + 0.25 * (1 - rk)                         # ひじは約90°に曲げたまま
        s_ = sh + rt * sd * 0.22 - fw * sd * tw * 0.22
        dua = -up * math.cos(al) + fw * math.sin(al)
        elb = s_ + dua * 0.29 + rt * sd * 0.08
        fa = al + el
        dfa = -up * math.cos(fa) + fw * math.sin(fa)
        hand = elb + dfa * 0.27 - rt * sd * 0.06 * max(0, math.sin(al))                 # 前に振るときは体の中心へ寄る
        SG(s_, elb, 0.12, 0.12, SHIRT); SG(elb, hand, 0.09, 0.09, SKIN); BX(hand, (0.09, 0.1, 0.09), SKIN, 0.02)
    hy = yaw + head_yaw - tw * 0.3
    head = sh + up * 0.2 + fw * 0.04
    BX(sh + up * 0.06, (0.1, 0.1, 0.1), SKIN)
    BX(head, (0.2, 0.24, 0.22), SKIN, 0.01, hy)
    hfw = np.array([math.sin(hy), 0, math.cos(hy)])
    BX(head + up * 0.08 - hfw * 0.03, (0.23, 0.12, 0.26), HAIR, 0.03, hy)
    BX(head - hfw * 0.1, (0.21, 0.2, 0.06), HAIR, 0.04, hy)
    for sd in (-1, 1): BX(head + hfw * 0.111 + perp(hfw) * sd * 0.05 + up * 0.02, (0.04, 0.025, 0.01), (30, 24, 24), 0.06, hy)
    return out

# ---------------- 巨大な案山子 ----------------
S = 1.0
HIP, NECK = 10.0, 15.6
WOOD, STRAW, CLOTH, CLOTH2, SACK, HAT, INK = (112, 82, 54), (214, 180, 104), (58, 70, 112), (44, 54, 92), (226, 210, 172), (176, 146, 88), (20, 16, 18)
def scare_faces(base, yaw, t, walk=0.0, sink=0.0, bend=0.15, head_yaw=0.0, head_pitch=None, hand_r=None, hand_l=None, tilt=0.0, scale=1.0, bias=0.0):
    """base：足もとの中心。walk：歩幅の位相（0〜1で一歩）。sink：腰を落とす量。bend：前かがみ（ラジアン）。
    hand_r / hand_l：手の位置（ワールド座標）を指定すると、その腕を伸ばす。"""
    out = []; base = np.asarray(base, float); s = scale
    def W(p):                                          # 体のローカル座標 → ワールド（腰から上は bend で倒す）
        x, y, z = p
        if y > HIP - sink - 1e-6:
            yy, zz = y - (HIP - sink), z
            y = (HIP - sink) + yy * math.cos(bend) - zz * math.sin(bend); z = yy * math.sin(bend) + zz * math.cos(bend)
        return base + rot((x * s, y * s, z * s), yaw)
    def BX(c_local, size, col, b=0.0, yw=0.0, pt=None):
        out.extend((q, np.array(col, float), bias + b) for q in box_faces(W(c_local), tuple(v * s for v in size), yaw + yw, bend if pt is None else pt))
    def SG(a, b_, w, d, col, b=0.0): out.extend((q, c, bias + b) for q, c, _ in seg_faces(a, b_, w * s, d * s, col))
    hipy = HIP - sink
    # 足：2本の長い木の棒（ひざがなく、竹馬のように大股で歩く）
    for sd in (-1, 1):
        ph = 2 * math.pi * walk + (0 if sd > 0 else math.pi)
        fz = 3.2 * math.sin(ph); fy = max(0.0, math.cos(ph)) * 1.6
        spread = 1.4 + 0.5 * sink
        a = base + rot((sd * 1.0 * s, hipy * s, 0), yaw); f = base + rot((sd * spread * s, fy * s, fz * s), yaw)
        n = 4
        for k in range(n): SG(a + (f - a) * k / n, a + (f - a) * (k + 1) / n, 0.5, 0.5, WOOD)
        out.extend((q, np.array(STRAW, float), bias) for q in box_faces(f + np.array([0, 0.4 * s, 0]), (1.0 * s, 0.8 * s, 1.0 * s), yaw))
    # 体：わらの胴に藍色の野良着
    BX((0, hipy + 0.4, 0), (3.2, 1.6, 2.2), STRAW)
    for k in range(3): BX((0, hipy + 1.8 + 1.2 * k, 0), (3.4 - 0.15 * k, 1.25, 2.3), CLOTH if k % 2 else CLOTH2)
    BX((0, hipy + 1.0, 0), (3.6, 0.4, 2.4), (150, 40, 40))                       # 帯（色あせた赤）
    for k in range(6): BX((-1.6 + 0.64 * k, hipy - 0.3 - 0.4 * (k % 2), 0.3), (0.2, 1.2, 0.2), STRAW, 0.02)   # 裾から飛び出たわら
    # 腕：横一本の竹竿に袖。伸ばす腕はワールド座標の手へ
    shy = NECK - sink - 0.8
    for sd in (-1, 1):
        sh = W((sd * 1.8, shy, 0))
        tgt = hand_r if sd > 0 else hand_l
        if tgt is None: hand = W((sd * 7.0, shy - 0.6 - 0.4 * math.sin(t * 1.7 + sd), 0.3))
        else: hand = np.asarray(tgt, float)
        mid = sh + (hand - sh) * 0.55
        SG(sh, mid, 1.3, 1.3, CLOTH); SG(mid, hand, 0.45, 0.45, WOOD)
        for k in range(3): SG(mid + (hand - mid) * 0.1, mid + (hand - mid) * 0.1 + np.array([0, -1.2 - 0.4 * k, 0]) * s, 0.5, 0.15, CLOTH2, 0.01)   # ぼろぼろの袖
        d = _n(hand - sh)
        out.extend((q, np.array(STRAW, float), bias + 0.05) for q in box_faces(hand, (1.4 * s, 0.9 * s, 1.4 * s), math.atan2(d[0], d[2])))
        for k in range(5):                                                        # わらの指
            fd = _n(d + rot(((k - 2) * 0.35, -0.3, 0), math.atan2(d[0], d[2])))
            out.extend((q, c, bias + 0.06) for q, c, _ in seg_faces(hand, hand + fd * 1.6 * s, 0.18 * s, 0.18 * s, STRAW))
    # 頭：麻袋の顔、墨の目、縫い付けた笑い口、大きな菅笠
    neck = W((0, NECK - sink, 0))
    hp = bend if head_pitch is None else head_pitch
    hy = yaw + head_yaw
    def H(v): return neck + rot((v[0] * s, v[1] * s, v[2] * s), hy, hp) if tilt == 0 else neck + rot(rot_z(v, tilt) * s, hy, hp)
    def HB(c, size, col, b): out.extend((q, np.array(col, float), bias + b) for q in box_faces(H(c), tuple(v * s for v in size), hy, hp))
    HB((0, 0.4, 0), (0.9, 0.8, 0.9), STRAW, 0.0)
    HB((0, 2.0, 0), (3.0, 3.1, 2.8), SACK, 0.1)
    for sd in (-1, 1):
        HB((sd * 0.7, 2.5, 1.41), (0.75, 0.55, 0.05), INK, 0.5)                   # 墨で塗った丸い目
        HB((sd * 0.7, 2.5, 1.44), (0.18, 0.18, 0.03), (250, 246, 230), 0.55)      # 目の中の小さな白い点
    HB((0, 1.95, 1.43), (0.3, 0.3, 0.04), (180, 150, 120), 0.5)                   # 鼻（縫い目）
    for k in range(9):                                                            # 耳まで裂けた、縫い付けの笑い口
        x = -1.25 + 0.3125 * k; y = 1.25 + 0.35 * (abs(x) / 1.25) ** 2
        HB((x, y, 1.43), (0.3, 0.09, 0.04), (90, 20, 24), 0.5)
        HB((x, y, 1.45), (0.05, 0.32, 0.03), INK, 0.55)
    HB((0, 3.75, 0), (7.0, 0.35, 7.0), HAT, 0.2)                                  # 菅笠
    HB((0, 4.1, 0), (3.6, 0.5, 3.6), HAT, 0.21)
    HB((0, 4.45, 0), (1.4, 0.4, 1.4), HAT, 0.22)
    return out
def rot_z(v, a):
    x, y, z = v; return np.array([x * math.cos(a) - y * math.sin(a), x * math.sin(a) + y * math.cos(a), z])
def head_point(base, yaw, sink, bend, head_yaw, head_pitch, v=(0, 2.0, 1.4)):
    neck = np.asarray(base, float) + rot((0, (HIP - sink) + (NECK - HIP) * math.cos(bend), (NECK - HIP) * math.sin(bend)), yaw)
    return neck + rot(v, yaw + head_yaw, head_pitch)

def small_scarecrow(pos, yaw):
    """普通の大きさ（約2m）の案山子：最後に一本だけ立っている"""
    return scare_faces(pos, yaw, 0.0, sink=0.0, bend=0.0, scale=0.13)

def giant_succ(t):
    """左の道：後ろから追ってきて、線路に踏み込み、向こう側の主人公へ手をのばす"""
    rp = RIGHT.at(s_right(t)); lx = _yrot(rp - P0, -ROT_R)[0]
    e = ease((t - T_ARRC) / 1.4)
    gx = min(lx - 14.0 + 8.0 * e, XR - 1.0)
    base = XFR(np.array([gx, 0, ZF - 2.5]))
    hand = XFR(np.array([XR + 2.5 * e, 9.0 - 4.5 * e, ZF - 0.5])) if e > 0 else None
    return base, math.pi / 2 + ROT_R, dict(walk=gx / 6.4, bend=0.3 + 0.55 * e, hand_r=hand)
SAND = None
def sand_particles():
    """激突した瞬間の案山子の形を細かい粒に分ける（位置・速さ・消えるまでの時間）"""
    global SAND
    if SAND is not None: return SAND
    rng = np.random.default_rng(7)
    b, y, kw = giant_succ(T_HIT)
    faces = scare_faces(b, y, T_HIT, **kw)
    P, C = [], []
    for q, c, _ in faces:
        q = np.array(q, float); a = np.linalg.norm(np.cross(q[1] - q[0], q[3] - q[0]))
        n = int(min(90, max(1, a / 0.2)))
        u = rng.random((n, 1)); v = rng.random((n, 1))
        P.append((1 - u) * (1 - v) * q[0] + u * (1 - v) * q[1] + u * v * q[2] + (1 - u) * v * q[3]); C.append(np.repeat(np.array(c, float)[None], n, 0))
    P = np.concatenate(P); C = np.concatenate(C)
    L = np.array([_yrot(p - P0, -ROT_R) for p in P])            # 左の道に沿った座標（x：道、z：線路の向き）
    dx = np.maximum(0, np.abs(L[:, 0] - XR) - 1.6); dy = np.maximum(0, L[:, 1] - 4.0)
    hit = (dx == 0) & (dy == 0)
    dist = np.hypot(dx, dy)
    delay = np.where(hit, 0.0, 0.05 + dist / 14.0) + rng.random(len(P)) * 0.12          # 当たった所から砂になって崩れていく
    vl = np.where(hit[:, None], np.stack([rng.normal(0, 2.0, len(P)), 1.5 + rng.random(len(P)) * 3, -20 - rng.random(len(P)) * 10], 1),
                  np.stack([rng.normal(0, 0.9, len(P)), 0.6 + rng.random(len(P)) * 1.8, -4.0 - rng.random(len(P)) * 5.0], 1))   # 電車の流れと風で、さーっと流れる
    V = np.array([LR(v) for v in vl])
    life = 1.3 + rng.random(len(P)) * 1.0
    C = C * 0.65 + np.array([228, 192, 132]) * 0.35
    SAND = (P, V, delay, life, C, rng.random(len(P)) * 6.28)
    return SAND
def sand_faces(t, viewer):
    if t < T_HIT: return []
    P, V, D, Lf, C, ph = sand_particles()
    tau = np.maximum(0.0, t - T_HIT - D)
    k = 1.3
    pos = P + V * ((1 - np.exp(-k * tau)) / k)[:, None] + np.stack([0.25 * np.sin(ph + tau * 3), -0.35 * tau ** 2, 0.25 * np.cos(ph + tau * 2.5)], 1) * (tau > 0)[:, None]
    size = 0.6 * (1 - np.clip(tau / Lf, 0, 1)) ** 0.8
    keep = size > 0.02
    pos, size, col = pos[keep], size[keep], C[keep] * (1 + 0.25 * np.clip(tau[keep] / Lf[keep], 0, 1))[:, None]
    d = viewer - pos; d /= np.linalg.norm(d, axis=1)[:, None] + 1e-9
    r = np.cross(np.array([0, 1.0, 0]), d); r /= np.linalg.norm(r, axis=1)[:, None] + 1e-9
    u = np.cross(d, r)
    hs = (size / 2)[:, None]
    out = []
    for i in range(len(pos)):
        c = pos[i]; a, b_ = r[i] * hs[i], u[i] * hs[i]
        out.append(([c - a - b_, c + a - b_, c + a + b_, c - a + b_], np.minimum(255, col[i]), 0.3))
    return out

# ---------------- 動く物 ----------------
def _xf_faces(faces, X):
    return [([X(p) for p in q], c, b) for q, c, b in faces]
def train_faces(t): return _xf_faces(_train_faces(t), XFR)
def _train_faces(t):
    out = []
    if not (T_TRAIN[0] - 0.3 <= t < T_TRAIN[1] + 0.3): return out
    u = (t - T_TRAIN[0]) / (T_TRAIN[1] - T_TRAIN[0])
    zh = ZF + 45 - 110 * u                     # 先頭（奥から手前へ）
    for k in range(4):
        zc = zh + 8.2 + 16.6 * k
        out += [(q, np.array((228, 226, 216), float), 0.0) for q in box_faces(np.array([XR, 2.0, zc]), (2.9, 3.4, 16.0))]
        out += [(q, np.array((40, 110, 90), float), 0.02) for q in box_faces(np.array([XR, 0.95, zc]), (2.95, 0.35, 16.0))]
        for w in range(6):
            out += [(q, np.array((255, 214, 150), float), 0.04) for q in box_faces(np.array([XR, 2.5, zc - 6.2 + 2.5 * w]), (2.96, 0.9, 1.6))]
    return out
def barrier_faces(t): return _xf_faces(_barrier_faces(t), XFR)
def _barrier_faces(t):
    """遮断機：右の道（正解）に入るときに下りてくる"""
    out = []
    a = math.radians(80) * (1 - ease((t - (T_CORRECT + 0.2)) / 0.9)) if t >= T_CORRECT - 0.1 else math.radians(80)
    for x in (XB, XR + (XR - XB)):
        piv = np.array([x, 1.0, ZF - 1.6 if x == XB else ZF + 1.6]); sgn = 1 if x == XB else -1
        aa = a if x == XB else math.radians(80)            # 向こう側の遮断機は上がったまま
        d = np.array([0, math.sin(aa), sgn * math.cos(aa)])
        for k in range(6):
            p0, p1 = piv + d * 0.5 * k, piv + d * 0.5 * (k + 1)
            out += [(q, np.array((230, 40, 40) if k % 2 else (240, 238, 230), float), 0.05) for q, _, _ in seg_faces(p0, p1, 0.09, 0.09, (0, 0, 0))]
    blink = (int(t * 4) % 2) if t >= T_CORRECT else -1
    for x in (XB, XR + (XR - XB)):
        for sd in (-1, 1):
            for e in (-1, 1):
                on = blink == (0 if e < 0 else 1)
                out += [(q, np.array((255, 60, 40) if on else (60, 20, 20), float), 0.1) for q in box_faces(np.array([x + e * 0.28, 3.1, ZF + sd * 1.72]), (0.22, 0.22, 0.05))]
    return out
def crows(t, center, n=14, spread=12.0):
    """飛び立つカラスの群れ"""
    out = []
    for k in range(n):
        r = hsh(k, 3); q = hsh(k, 9)
        p = np.asarray(center, float) + np.array([(r - 0.5) * spread + 3 * math.sin(t * 0.7 + k), 4 + 6 * q + 1.5 * math.sin(t * 2 + k), (q - 0.5) * spread])
        flap = 0.4 * math.sin(t * 18 + k)
        for sd in (-1, 1): out += [(q2, np.array((14, 12, 14), float), 0.0) for q2 in box_faces(p + np.array([sd * 0.35, flap * sd * 0.2, 0]), (0.6, 0.05, 0.3), 0, 0)]
    return out

# ---------------- カメラ ----------------
def look(pos, tgt):
    d = np.asarray(tgt, float) - pos
    return math.atan2(d[0], d[2]), math.atan2(d[1], math.hypot(d[0], d[2]))
def chase_cam(rp, ryaw, back=1.35, height=1.0, ahead=9.0, tgt_h=0.75):
    fw = np.array([math.sin(ryaw), 0, math.cos(ryaw)])
    pos = rp - fw * back + np.array([0, height, 0])
    yaw, pitch = look(pos, rp + fw * ahead + np.array([0, tgt_h, 0]))
    return pos, yaw, pitch
def orbit_cam(rp, ryaw, ang, radius=3.6, height=1.7, tgt_h=1.3):
    """ang=0 で背中側、π で正面側（右回り）"""
    a = ryaw + math.pi + ang
    pos = rp + np.array([math.sin(a), 0, math.cos(a)]) * radius + np.array([0, height, 0])
    yaw, pitch = look(pos, rp + np.array([0, tgt_h, 0]))
    return pos, yaw, pitch

# 追ってくる案山子の位置（主人公からの遅れ m と横のずれ）
G_LAG = ([RUN1, 3.0, LOOK1[0], LOOK1[1], RUSH[0], HOLD_R[0], T_SLAM - 0.5, T_SLAM, GRAB[0], GRAB[1], HOLD_R[1], T_FORK],
         [9.0, 16.0, 14.0, 13.0, 15.0, 18.0, 11.0, 10.0, 8.0, 9.0, 14.0, 16.0])
G_X = -6.5
def giant_main(t):
    """主道を追ってくる案山子（base, yaw, kw）"""
    zr = z_run(t); lag = float(np.interp(t, *G_LAG))
    base = np.array([G_X * (1 - 0.7 * win_env(t, LOOK1, 0.5)) + 1.0 * math.sin(t * 0.6), 0, zr - lag])
    walk = (zr - lag) / 6.4
    kw = dict(walk=walk, bend=0.22 + 0.1 * win_env(t, HOLD_R, 0.4), head_yaw=0.25)
    return base, 0.15, kw

def intro(t):
    """冒頭（v5）：最初のコマから、カメラは主人公の後ろで後ろ向き。大股で迫る巨大な案山子が体を折り曲げ、顔がカメラの目の前へ
    → カメラが前へ振り戻ると、主人公はもう全力で走り出している（顔は映さない）"""
    rp = np.array([0, 0, z_run(t)])
    b1 = np.array([-2.0, 0, -14.0]); b2 = np.array([0.0, 0, -10.8])
    SINK, BEND = 5.6, math.radians(100)
    u = ease(t / T_FACE)
    base = b1 + (b2 - b1) * u; sink = SINK * u; bend = 0.25 + (BEND - 0.25) * u; walk = 0.5 + 0.5 * u
    if t > T_WHIP[0]:                                         # 主人公が逃げると、体を起こしながら追う
        v = ease((t - T_WHIP[0]) / 0.8); sink = SINK * (1 - v); bend = BEND * (1 - v) + 0.25 * v
        base = b2 + np.array([0, 0, 4.0 * v])
    gyaw = yaw_to(base, np.array([0, 0, 0.0]))
    hp = bend - math.radians(95) * u
    cpos = np.array([0.3, 1.25, -1.35])
    hand = cpos + np.array([1.6 - 0.8 * u, 7.0 - 5.6 * u, -6.0 + 3.6 * u]) if t < T_WHIP[1] else None
    gf = scare_faces(base, gyaw, t, walk=walk, sink=sink, bend=bend, head_yaw=0.0, head_pitch=hp, hand_r=hand)
    hc = head_point(base, gyaw, sink, bend, 0.0, hp, v=(0, 2.0, 0))
    rf = runner_faces(rp, 0.0, t, phase=rp[2] / STRIDE, run=t >= RUN1, crouch=0.0, lean=0.3)
    if t < T_WHIP[0]:
        pos = cpos.copy()
        if T_FACE - 0.15 < t: sh = 0.05; pos = pos + np.array([math.sin(t * 61) * sh, math.sin(t * 53) * sh, 0])
        yaw, pitch = look(pos, hc); yaw = yaw if yaw < 0 else yaw - 2 * math.pi
    else:
        k = ease((t - T_WHIP[0]) / (T_WHIP[1] - T_WHIP[0]))
        p2, y2, pt2 = chase_cam(rp, 0.0)
        pos = cpos + (p2 - cpos) * k
        y1, p1 = look(cpos, hc); y1 = y1 if y1 < 0 else y1 - 2 * math.pi
        yaw = y1 + (y2 - y1) * k; pitch = p1 + (pt2 - p1) * k
    figs = gf + rf + crows(t, base + np.array([0, 12.0, 0]), n=16, spread=14)
    return pos, yaw, pitch, 0.0, figs

def camera(t):
    if t < T_WHIP[1]: return intro(t)
    if t < T_FORK:
        z = z_run(t); hr = win_env(t, HOLD_R, 0.35)
        events = EV1 + EV_SLAM
        dy, _ = hop(t, EV1); lat, droll, _ = carve(t, events)
        crouch = 0.0
        for et, kind in EV1:
            if kind == "duck": crouch = max(crouch, math.sin(math.pi * min(1, max(0, (t - (et - 0.3)) / 0.6))))
        leap = 0.0
        for et, kind in EV1:
            if kind == "jump":
                u = (t - (et - 0.4)) / 0.8
                if 0 <= u <= 1: leap = max(leap, math.sin(math.pi * u))
        rp = np.array([lat * 1.3, 1.05 * leap, z])
        ryaw = 0.0
        phase = z / STRIDE
        head_yaw = 0.0
        if LOOK1[0] <= t < LOOK1[1]: head_yaw = math.radians(35) * win_env(t, (LOOK1[0] + 0.25, LOOK1[1] - 0.3), 0.25)
        yR = LEFT.yaw(1.0); yL = RIGHT.yaw(20.0)
        if SLOW[0] - 0.1 <= t: head_yaw = 0.75 * yR * win_env(t, (SLOW[0] + 0.02, SLOW[0] + 0.2), 0.08) + 0.75 * yL * win_env(t, (SLOW[0] + 0.33, SLOW[1] + 0.2), 0.08)
        rf = runner_faces(rp, ryaw, t, phase=phase, crouch=max(crouch, 0.55 * leap), head_yaw=head_yaw, lean=0.36 + 0.08 * hr + 0.25 * crouch)
        # カメラ（v7）：プロのトラッキングショット。細かい揺れは入れず、大きくなめらかな動きだけ（最後に全体をなめらかにする）
        calm = 1 - max(win_env(t, (et - 0.9, et + 0.5), 0.3) for et, _ in EV1)
        fk = ease((t - (T_FORK - 1.1)) / 0.6)                # 分かれ道へ：カメラが少し引いて上がり、Y字を見せる
        drift = 0.45 * math.sin(t * 2 * math.pi / 7.0) * calm * (1 - fk)
        cam_rp = np.array([lat * 1.3 * (1 - fk) + drift, 0.0, z])
        pos, yaw, pitch = chase_cam(cam_rp, 0.0, back=1.7 + 0.4 * hr + 0.3 * leap + (3.4 - 1.7) * fk, height=0.95 - 0.3 * crouch + 0.1 * hr + (2.1 - 0.95) * fk, ahead=9.0 + 3.0 * fk, tgt_h=0.75 + 0.8 * leap - 0.1 * fk)
        yaw += 0.55 * head_yaw * fk                          # 見ている方へカメラも振る
        roll = droll * 0.45 * (1 - fk)
        if LOOK1[0] <= t < LOOK1[1]:                           # カメラだけが後ろへ振り向く：迫る巨大な案山子（主人公はフレームの外）
            k = win_env(t, (LOOK1[0] + 0.3, LOOK1[1] - 0.3), 0.3)
            gb0, _, _ = giant_main(t)
            yb, pb = look(pos, gb0 + np.array([0, 13.0, 0]))
            yb = yb if yb < 0 else yb - 2 * math.pi
            yaw = yaw + (yb - yaw) * k; pitch = pitch + (pb - pitch) * k
            pos = pos + np.array([0, 0.25 * k, -0.4 * k])
        if CRANE[0] <= t < CRANE[1]:                           # 高い引き：横の高い位置から
            k = win_env(t, (CRANE[0] + 0.4, CRANE[1] - 0.4), 0.4)
            hi = rp + np.array([13.0, 9.0, -3.0])
            pos = pos + (hi - pos) * k
            yaw2, pitch2 = look(pos, rp + np.array([-3.0 * k, 1.0 + 3.0 * k, 9.0 * (1 - k) - 7.0 * k]))
            yaw, pitch = yaw2, pitch2
        if RUSH[0] <= t < RUSH[1]:                             # 一本道を駆け抜ける（v10）：高さは変えず、地面すれすれの低い位置のまま横へ回り込んで流れる
            k1 = win_env(t, (RUSH[0] + 0.3, RUSH[1] - 0.3), 0.6)
            sw = math.sin(math.pi * (t - RUSH[0]) / (RUSH[1] - RUSH[0]))
            pos = pos + np.array([-0.5 * sw * k1 - drift * k1, -0.45 * k1, -0.3 * k1])   # 道の上から出ない（稲株にぶつからない）
            y3, p3 = look(pos, rp + np.array([0.0, 0.95, 10.0]))
            yaw = yaw + (y3 - yaw) * k1; pitch = pitch + (p3 - pitch) * k1
            roll += math.radians(3) * sw * k1
        # 案山子
        gbase, gyaw, gkw = giant_main(t)
        hand_r = None
        if abs(t - T_SLAM) < 0.9:                              # 横に手が叩きつけられる
            hz = z_run(T_SLAM) + 3.0
            if t < T_SLAM: u = ease((t - (T_SLAM - 0.45)) / 0.45); hand_r = np.array([6.0 - 3.2 * u, 16.0 - 15.4 * u, hz - 3.0 + 3.0 * u])
            else: u = ease((t - (T_SLAM + 0.35)) / 0.5); hand_r = np.array([2.8 + 2.0 * u, 0.6 + 12.0 * u, hz - 2.0 * u])
            if T_SLAM <= t < T_SLAM + 0.35: sh = 0.12 * (1 - (t - T_SLAM) / 0.35); pos = pos + np.array([math.sin(t * 70) * sh, math.sin(t * 57) * sh, 0])
        hand_l = None
        if LOOK1[0] + 0.2 <= t < LOOK1[1] - 0.2:
            u = win_env(t, (LOOK1[0] + 0.5, LOOK1[1] - 0.5), 0.3)
            hand_l = rp + np.array([-0.5, 3.5 + 5.0 * (1 - u), -6.0 - 5.0 * (1 - u)])
        if GRAB[0] - 0.4 <= t < GRAB[1] + 0.3:                 # 後ろから手がのびてくる → 振り切る
            u = win_env(t, GRAB, 0.35)
            hand_l = rp + np.array([-0.6, 2.6 + 4.5 * (1 - u), -1.2 - 7.0 * (1 - u) + 0.8 * math.sin(t * 9) * u])
        gf = scare_faces(gbase, gyaw, t, hand_r=hand_r, hand_l=hand_l, **gkw)
        figs = rf + gf + crows(t, gbase + np.array([0, 18, 0]), n=10, spread=16)
        if RUSH[0] - 0.5 <= t < RUSH[1]:
            figs += crows(t, rp + np.array([2.0, -1.5, -6.0 + 9.0 * (t - RUSH[0])]), n=12, spread=8)
        if hr > 0: pass
        return pos, yaw, pitch, roll, figs
    if WRONG_BRANCH and t < T_REW:                            # ハズレ：鎮守の森（v5では使わない）
        s = s_left(t); rp = LEFT.at(s); ryaw = LEFT.yaw(s); moving = t < T_ARRW
        crouch = ease((t - T_HIDE[0]) / (T_HIDE[1] - T_HIDE[0]))
        hy = 0.0
        rf = runner_faces(rp, ryaw if not crouch else ryaw, t, phase=s / STRIDE, run=moving, crouch=crouch * 0.9, head_yaw=hy)
        if t < T_ARRW:
            pos, yaw, pitch = chase_cam(rp, ryaw)
            by, broll = step_bob(s / STRIDE); pos = pos + np.array([0, by, 0]); roll = broll
        else:
            k = ease((t - T_HIDE[0]) / 0.6)
            p1, y1, pt1 = chase_cam(rp, ryaw)
            p2 = rp + LL(np.array([1.6, 1.0, -1.4])); y2, pt2 = look(p2, rp + LL(np.array([-0.6, 0.9, 0.8])))
            pos = p1 + (p2 - p1) * k; yaw = y1 + (y2 - y1) * k; pitch = pt1 + (pt2 - pt1) * k; roll = 0.0
            lu = ease((t - T_LOOKUP[0]) / (T_LOOKUP[1] - T_LOOKUP[0]))
            pitch = pitch + (math.radians(78) - pitch) * lu
            pos = pos + np.array([0, -0.4 * lu, 0])
            if FREEZE[0] < t < FREEZE[1]: pos = pos + np.array([0, 0.004 * math.sin(t * 3), 0])
        figs = rf
        # 森の上からのぞき込む案山子
        if t > FREEZE[0] - 0.5:                               # 見上げると、真上から逆さにのぞき込む顔（カメラの後ろから覆いかぶさる）
            u = ease((t - T_LOOKUP[0] + 0.3) / 1.1)
            gy = yaw                                          # カメラの向き（水平）
            fw = np.array([math.sin(gy), 0, math.cos(gy)])
            bend = math.radians(60); hp = math.radians(65 + 25 * u)
            reach = (NECK - HIP) * math.sin(bend) + 2.0 * math.sin(hp)
            gb = rp + fw * (0.8 - reach) + np.array([0, -1.0 - 2.0 * u - rp[1], 0])
            hand = None
            if t > T_DROP - 0.4:
                v = ease((t - (T_DROP - 0.4)) / 0.4); hand = rp + fw * 0.6 + np.array([0.0, 10.0 - 8.5 * v, 0.0])
            figs = figs + scare_faces(gb, gy, t, sink=0.0, bend=bend, head_pitch=hp, hand_r=hand, walk=0.25)
        if t > T_DEAD: pos = pos + np.array([math.sin(t * 80) * 0.05, 0, 0])
        return pos, yaw, pitch, roll if t < T_ARRW else 0.0, figs
    if WRONG_BRANCH and t < T_CORRECT:                         # 巻き戻し（編集で効果を入れる）：分かれ道に戻る
        rf = runner_faces(P0, 0.0, t, run=False, lean=0.05)
        pos, yaw, pitch = chase_cam(P0, 0.0, back=2.2, height=1.15, ahead=9.0, tgt_h=0.8)
        return pos, yaw, pitch, 0.0, rf
    # 右（正解）：踏切
    s = s_right(t); rp = RIGHT.at(s); ryaw = RIGHT.yaw(s); moving = t < T_ARRC
    crouch = 0.0
    for et, kind in EVC:
        crouch = max(crouch, math.sin(math.pi * min(1, max(0, (t - (et - 0.42)) / 0.8))))   # 遮断機のバーの下を深くくぐる
    kt = ease((t - T_TURNC[0]) / (T_TURNC[1] - T_TURNC[0]))
    go = 1.0
    stopk = 1 - ease((t - (T_ARRC - 0.5)) / 0.5)
    rf = runner_faces(rp, ryaw + math.pi * kt, t, phase=s / STRIDE, run=min(go, stopk) if moving or stopk > 0 else 0.0, crouch=crouch * 1.0, lean=(0.3 * (1 - kt)) * min(go, stopk) + 0.05)
    if t < T_TURNC[0]:
        bk = ease((t - T_GO) / 1.0)
        pos, yaw, pitch = chase_cam(rp, ryaw, back=3.4 + (1.9 - 3.4) * bk, height=2.1 + (1.0 - 2.1) * bk, ahead=12.0 - 3.0 * bk, tgt_h=0.65 + 0.1 * bk)
        roll = 0.0
    else:
        k = kt                                                   # カメラは主人公の向きと一緒に回り、いつも背中の真後ろ（顔は映さない）
        yr = ryaw + math.pi * kt
        fwr = np.array([math.sin(yr), 0, math.cos(yr)])
        pos = rp - fwr * (1.7 + 0.6 * math.sin(math.pi * kt)) + np.array([0, 1.15 + 1.6 * math.sin(math.pi * kt), 0])
        yaw, pitch = look(pos, rp + fwr * 7.0 + np.array([0, 0.9 + 0.6 * k, 0]))
        wd = ease((t - (T_TURNC[1] - 0.4)) / 1.2)               # 引いて上がり、線路の向こうの巨大な案山子と電車を大きく見せる
        if wd > 0:
            p2 = rp - fwr * 7.5 + np.array([0, 3.2, 0]) + perp(fwr) * 1.5
            pos = pos + (p2 - pos) * wd
            y2, pt2 = look(pos, rp + fwr * 12.0 + np.array([0, 7.6, 0]))
            yaw, pitch = yaw + (y2 - yaw) * wd, pitch + (pt2 - pitch) * wd
        cr = ease((t - (T_SUCCESS - 0.3)) / 3.0) * 0.8                # 最後：ゆっくり舞い上がって夕日の景色
        if cr > 0:
            pos = pos + LR(np.array([1.0 * cr, 7.0 * cr, -2.0 * cr]))
            yaw2, pitch2 = look(pos, rp + LR(np.array([-6.0, 0.5, 6.0 * cr])))
            yaw, pitch = yaw + (yaw2 - yaw) * cr, pitch + (pitch2 - pitch) * cr
        roll = 0.0
    figs = list(rf)
    if t < T_HIT:                                             # 後ろから追ってきて線路に踏み込み、手をのばす
        gb, gy, kw = giant_succ(t)
        figs += scare_faces(gb, gy, t, **kw)
    else:                                                     # 電車に激突 → 砂の粒になって、さーっと消えていく
        figs += sand_faces(t, rp + np.array([0, 1.5, 0]))
    return pos, yaw, pitch, roll, figs

# ---------------- レンダラー ----------------
def sky(pos, yaw, pitch, roll, f, dim=1.0):
    ys, xs = np.mgrid[0:RH, 0:RW].astype(np.float32)
    # 画面の各点の方向（ロールも考える）
    sx = (xs - RW / 2) / f; sy = -(ys - RH / 2) / f
    cr, sr = math.cos(-roll), math.sin(-roll)
    vx = sx * cr - sy * sr; vy = sx * sr + sy * cr; vz = np.ones_like(vx)
    cp, sp = math.cos(pitch), math.sin(pitch)
    wy = vy * cp + vz * sp; wz = -vy * sp + vz * cp
    ca, sa = math.cos(yaw), math.sin(yaw)
    wx = vx * ca + wz * sa; wz2 = -vx * sa + wz * ca
    n = np.sqrt(wx * wx + wy * wy + wz2 * wz2); wx, wy, wz2 = wx / n, wy / n, wz2 / n
    el = np.clip(wy, -0.2, 1.0)
    k = np.clip(el / 0.55, 0, 1)[..., None] ** 0.6
    lo = np.array([255, 176, 96], np.float32); mid = np.array([236, 120, 96], np.float32); hi = np.array([58, 62, 120], np.float32)
    col = np.where(k < 0.35, lo + (mid - lo) * (k / 0.35), mid + (hi - mid) * ((k - 0.35) / 0.65))
    sd = wx * SUN_DIR[0] + wy * SUN_DIR[1] + wz2 * SUN_DIR[2]
    glow = np.clip(sd, 0, 1) ** 24 * 0.9 + np.clip(sd, 0, 1) ** 4 * 0.25
    col = col + glow[..., None] * np.array([255, 210, 150], np.float32)
    col = np.where((sd > 0.9994)[..., None], np.array([255, 250, 225], np.float32), col)
    # 雲（帯状）
    cl = 0.5 + 0.5 * np.sin(wx * 9 + wz2 * 3) * np.sin(wz2 * 7 - wx * 2 + wy * 30)
    cmask = (np.clip(cl - 0.55, 0, 1) * 3 * (wy > 0.06) * (wy < 0.5))[..., None]
    col = col * (1 - cmask * 0.5) + cmask * 0.5 * (np.array([255, 150, 110], np.float32) + glow[..., None] * 120)
    return Image.fromarray(np.clip(col * dim, 0, 255).astype(np.uint8))

MOUNT = [(a, 18 + 14 * hsh(a, 1) + 8 * math.sin(a * 3)) for a in np.linspace(-math.pi, math.pi, 73)]
def mountains(d, cam, f):
    pos, yaw, pitch, roll = cam
    pts = []
    for a, h in MOUNT:
        P = pos * np.array([1, 0, 1]) + np.array([math.sin(a) * 420, h * (1.3 if math.cos(a) > 0.6 else 2.6), math.cos(a) * 420])
        pts.append(P)
    pts = np.array(pts)
    V = B.to_view(pts, pos, yaw, pitch, roll)
    base = B.to_view(pts * np.array([1, 0, 1]) - np.array([0, 30, 0]), pos, yaw, pitch, roll)
    for i in range(len(pts) - 1):
        quadv = [V[i], V[i + 1], base[i + 1], base[i]]
        if min(q[2] for q in quadv) < 1: continue
        poly = [(RW / 2 + f * q[0] / q[2], RH / 2 - f * q[1] / q[2]) for q in quadv]
        if max(p[0] for p in poly) < 0 or min(p[0] for p in poly) > RW: continue
        d.polygon(poly, fill=(150, 92, 110))

_YY, _XX = np.mgrid[0:RH, 0:RW].astype(np.float32)
_VIG = (1 - 0.45 * (((_XX - RW / 2) / (RW * 0.75)) ** 2 + ((_YY - RH / 2) / (RH * 0.7)) ** 2))[..., None].clip(0.35, 1)
def lens(img, pos, yaw, pitch, roll, f, k=1.0):
    """逆光の太陽のにじみ・光の筋・ゴースト、周辺を暗く"""
    a = np.asarray(img).astype(np.float32)
    V = B.to_view((pos + SUN_DIR * 1000)[None], pos, yaw, pitch, roll)[0]
    if V[2] > 0:
        sx = RW / 2 + f * V[0] / V[2]; sy = RH / 2 - f * V[1] / V[2]
        r2 = (_XX - sx) ** 2 + (_YY - sy) ** 2
        bloom = np.exp(-r2 / (2 * 45.0 ** 2)) * 0.55 + np.exp(-r2 / (2 * 220.0 ** 2)) * 0.16
        streak = np.exp(-((_YY - sy) ** 2) / (2 * 3.0 ** 2)) * np.exp(-np.abs(_XX - sx) / 200.0) * 0.45
        add = (bloom + streak)[..., None] * np.array([255, 196, 120], np.float32) * k
        for g, rad, c in ((0.55, 18, (120, 200, 255)), (1.35, 34, (255, 150, 90)), (1.8, 12, (180, 255, 180))):
            gx = sx + (RW / 2 - sx) * g; gy = sy + (RH / 2 - sy) * g
            add += (np.exp(-((_XX - gx) ** 2 + (_YY - gy) ** 2) / (2 * rad ** 2)) * 0.25)[..., None] * np.array(c, np.float32) * k
        a = a + add
    a = a * _VIG * np.array([1.04, 0.98, 0.9], np.float32)
    return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))

CAM_TAB = None
def _sig(t):                                                  # なめらかさ（秒）：冒頭の振り戻しだけはキレよく
    return 0.03 + (0.3 - 0.03) * ease((t - 1.3) / 0.8)
def camera_smooth(t):
    """カメラの動きを全体でなめらかにする（プロのジンバル／ドローンのように）。人物や物は元の時刻のまま"""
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
    figs = figs + train_faces(t) + barrier_faces(t)
    f = F0 * (1 - 0.12 * win_env(t, HOLD_R, 0.35))
    forest = WRONG_BRANCH and T_GO + 1.2 < t < T_REW and _yrot(pos - P0, -ROT_L)[0] < -9
    dim = 0.6 if forest else 1.0
    img = sky(pos, yaw, pitch, roll, f, 1.0 if not forest else 0.75)
    d = ImageDraw.Draw(img); cam = (pos, yaw, pitch, roll)
    mountains(d, cam, f)
    fc = HAZE * (0.8 if forest else 1.0)
    for L in (1, 2):
        V, C, N = STATIC[L]; draw_layer(d, V, C * dim, N, cam, f, fc)
    V3, C3, N3 = STATIC[3]; C3 = C3 * dim
    B3 = np.zeros(len(V3))
    if figs:
        MV = np.array([np.array(e[0], float) for e in figs]); MC = np.array([e[1] for e in figs], float) * (0.72 if not forest else 0.6)
        MB = np.array([e[2] if len(e) > 2 else 0.0 for e in figs])
        n = np.cross(MV[:, 1] - MV[:, 0], MV[:, 2] - MV[:, 0]); nn = np.linalg.norm(n, axis=1); nn[nn == 0] = 1
        V3, C3, N3, B3 = np.concatenate([V3, MV]), np.concatenate([C3, MC]), np.concatenate([N3, n / nn[:, None]]), np.concatenate([B3, MB])
    draw_layer(d, V3, C3, N3, cam, f, fc, B3)
    img = lens(img, pos, yaw, pitch, roll, f, 0.5 if forest else 1.0)
    if WRONG_BRANCH and T_DEAD <= t < T_REW:                   # DEAD（下書きでは暗転）
        a = np.asarray(img).astype(np.float32) * max(0.15, 1 - (t - T_DEAD) * 3)
        img = Image.fromarray(a.astype(np.uint8))
    return img

# ---------------- 確認用の説明テロップ ----------------
CAPS = [(0.0, T_FACE + 0.1, "いきなり巨大な案山子：顔が目の前へ（スロー）"),
        (T_WHIP[0], RUN1 + 1.2, "カメラが前へ → もう全力で走っている"),
        (EV1[0][0] - 0.8, EV1[0][0] + 0.4, "軽トラ：右へよけろ"), (EV1[1][0] - 0.8, EV1[1][0] + 0.4, "用水路：跳べ"),
        (LOOK1[0], LOOK1[1], "カメラだけ振り向く：迫る巨大な案山子"), (EV1[2][0] - 0.8, EV1[2][0] + 0.4, "はざかけ：しゃがめ"),
        (RUSH[0], EV1[3][0] - 0.8, "一本道を全力で駆け抜ける"), (EV1[3][0] - 0.8, EV1[3][0] + 0.4, "わらロール：跳べ"), (EV1[4][0] - 0.8, EV1[4][0] + 0.4, "竹竿：しゃがめ"), (HOLD_R[0], T_SLAM - 0.3, "右画面を長押し！全力で走れ"),
        (T_SLAM - 0.3, T_SLAM + 0.6, "横に手が叩きつけられる"), (GRAB[0] - 0.3, GRAB[1] + 0.2, "つかまれる！→ 振り切る"),
        (SLOW[0], SLOW[1] + 0.1, "走ったままスロー：右の森→左の踏切を見る"),
        (T_CORRECT + 0.1, T_DUCKB + 0.3, "左へ曲がって走る → 遮断機をくぐれ"),
        (T_TURNC[0], T_TRAIN[1], "振り返る → 線路に踏み込んだ案山子に電車が激突"), (T_TRAIN[1], DUR, "砂の粒になって消えていく →「逃走成功。」")]
FONT = "/usr/share/fonts/opentype/ipafont-gothic/ipag.ttf"
def caption(img, t, t_out=None):
    d = ImageDraw.Draw(img); fnt = ImageFont.truetype(FONT, 30); sm = ImageFont.truetype(FONT, 22)
    for a, b, s in CAPS:
        if a <= t < b:
            w = d.textlength(s, font=fnt)
            d.rectangle([RW / 2 - w / 2 - 10, RH - 130, RW / 2 + w / 2 + 10, RH - 86], fill=(0, 0, 0))
            d.text((RW / 2 - w / 2, RH - 124), s, font=fnt, fill=(255, 255, 255))
    d.text((12, 12), f"{(t if t_out is None else t_out):5.2f}s", font=sm, fill=(255, 255, 0), stroke_width=2, stroke_fill=(0, 0, 0))
    return img

def summary():
    return (f"尺 {DUR_OUT:.2f}s（物語 {DUR:.2f}s、スロー {out_time(SLOW[0]):.2f}-{out_time(SLOW[1]):.2f}） / 顔 {T_FACE:.2f} / 障害物 {[e[0] for e in EV1]} / 振り向き {LOOK1} / 引き {CRANE} / 長押し {HOLD_R} 叩きつけ {T_SLAM} つかまれる {GRAB}"
            f" / 【出力の秒】左へ曲がる {out_time(T_FORK):.2f} 遮断機 {out_time(T_DUCKB):.2f} 着く {out_time(T_ARRC):.2f} 電車 {out_time(T_TRAIN[0]):.2f}-{out_time(T_TRAIN[1]):.2f} 成功 {out_time(T_SUCCESS):.2f}")

if __name__ == "__main__" and len(sys.argv) > 1:
    if sys.argv[1] in ("--clean", "--preview"):
        out, t0, t1 = sys.argv[2], float(sys.argv[3]), float(sys.argv[4])
        p = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", "720x1280", "-r", "30", "-i", "-",
                              "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-pix_fmt", "yuv420p", out], stdin=subprocess.PIPE)
        for i in range(int(round((t1 - t0) * 30))):
            t = t0 + i / 30
            im = Image.fromarray(np.mean([np.asarray(render3d(t + k / 30 * 0.5 / 3), np.float32) for k in range(3)], axis=0).astype(np.uint8))   # 動きのブレ（シャッター180°）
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
