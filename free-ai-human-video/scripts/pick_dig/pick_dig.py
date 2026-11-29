"""「ツルハシで掘って、当たりの宝箱を開けられる?(爆弾ブロックあり)」
縦に深い容器に、ドット絵のブロックが何段も積まれている(上から 土 → 木 → 石 → 銅 → 鉄 → 金 → ダイヤ → 最強合金・下ほど硬い)。
上からツルハシ(15本目と同じオリジナルのドット絵)が1本ずつ落ちてきて、当たったブロックを1個ずつ掘る。
ツルハシの本数は種類ごとに最初から決まっている(木・石・鉄・金・ダイヤ)。落ちてくる順番だけがシードで変わる。
強いツルハシほど本数が少ない。ツルハシは当たるたびに耐久が減り、0になると「パキッ」と折れる。
ところどころに爆弾ブロック(オリジナルの絵)があり、割ると少しして爆発、まわりのブロックをまとめて壊す(となりの爆弾にも誘爆)。
いちばん下には宝箱が各列に1個(10個)。ダイヤが入った当たりは1個だけ(どれかはシードで決まり、開けるまでわからない)。
ツルハシが宝箱に当たると開く。9個はハズレ(骨・長ぐつ・石ころなどのハズレの物が出てくる)で、
最後に残った1個に当たりのダイヤが入っている(当たりの場所は「最後に開いた箱」。開く順番は物理どおりで、結果はいじらない)。
10個全部開けられれば成功(大当たり演出)、その前にツルハシを全部使い切ったら失敗(幽霊 → 暗くなって「Failed...」)。

- 物理エンジン pymunk(重力・反発・摩擦)。ねらい・補正なし。
- ツルハシは勢いよく(V_MIN 以上で)当たったときだけ打つ。1回打つとブロックの「あと何回」がツルハシの強さだけ減る。
  割れたらそのまま通りぬけ、割れなければはね返る。
- 爆発は、まわりのブロックに EXP_DMG ぶんのダメージ、近くのツルハシをふき飛ばす(物理どおりの力積)。

使い方:
    python pick_dig.py search [-n 80]
    python pick_dig.py render --seed N
"""

import argparse
import math
import os
import subprocess
import sys
import wave
from multiprocessing import Pool

import cairo
import numpy as np
import pymunk

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "ball_escape"))
from ball_escape import midi_hz  # noqa: E402
sys.path.insert(0, os.path.join(HERE, "..", "block_rescue"))
from block_rescue import MATS, mat_sound  # noqa: E402
sys.path.insert(0, os.path.join(HERE, "..", "pickaxe_spiral"))
from pickaxe_spiral import PICK_GRID, block_tex, item_break  # noqa: E402
sys.path.insert(0, os.path.join(HERE, "..", "common"))
from jumpscare import DURATION as SCARE_DUR, GhostScare, scream  # noqa: E402
from fail_bgm import fail_music  # noqa: E402
from pachinko import RainbowFever, hsv, kyuin_music  # noqa: E402
from flashy import PALETTE, chic, draw_ball as shiny_ball, giragira, horror, kyuin_one  # noqa: E402
sys.path.insert(0, os.path.join(HERE, "..", "glass_spiral"))
import jackpot_end as JP  # noqa: E402

W, H = 1080, 1920
FPS = 60
SUBSTEPS = 8
SR = 48000
OUT_DIR = os.path.join(HERE, "..", "..", "assets", "output")

GRAVITY = 1500.0
CX0, CX1, CY0, CY1 = 230.0, 850.0, 520.0, 1580.0
TS = 62.0                                      # ブロック1個(正方形)
NC = 10
TOP = 640.0
ROW_MAT = [0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 7]      # 段ごとの素材(MATS の番号)
NR = len(ROW_MAT)
MAT_HP = [int(x) for x in os.environ.get("MAT_HP", "1,1,2,2,3,3,4,4").split(",")]
BOMBS = [(1, 6), (3, 2), (5, 7), (7, 3), (9, 6), (11, 1), (11, 8)]   # 爆弾ブロックの(段, 列)
EXP_R = float(os.environ.get("EXP_R", 1.6)) * TS           # 爆発の半径
EXP_DMG = int(os.environ.get("EXP_DMG", 8))                 # 爆発のダメージ
FUSE = 0.45                                                 # 割れてから爆発まで
CHEST_Y0 = TOP + NR * TS + 6          # 宝箱(各列に1個)の上
CHEST_H = 52.0
# ツルハシ:名前, 本数, 強さ, 耐久, 刃の色, ふちの色
PICKS = [("木", 14, 1, 6, (0.72, 0.53, 0.30), (0.45, 0.30, 0.15)),
         ("石", 11, 2, 6, (0.62, 0.62, 0.62), (0.35, 0.35, 0.38)),
         ("鉄", 8, 3, 7, (0.92, 0.92, 0.95), (0.55, 0.55, 0.60)),
         ("金", 7, 4, 5, (1.00, 0.85, 0.25), (0.75, 0.52, 0.08)),
         ("ダイヤ", 6, 6, 8, (0.45, 0.95, 0.95), (0.15, 0.55, 0.60))]
if os.environ.get("PICK_N"):
    PICKS = [(p[0], int(n), *p[2:]) for p, n in zip(PICKS, os.environ["PICK_N"].split(","))]
PR = 24.0                                      # ツルハシの当たり判定(円)の半径
PSIZE = 66.0                                   # ツルハシの絵の大きさ
DROP_DT = float(os.environ.get("DROP_DT", 0.75))
V0 = 800.0
V_MIN = float(os.environ.get("V_MIN", 150.0))
LOSS = 0.8
MAX_T = 90.0
OUTRO = 4.2
PRE = 0.7
WIN_DUR = JP.DURATION - JP.T_BIG


def tile_rect(r, c):
    x0 = CX0 + (CX1 - CX0 - NC * TS) / 2 + c * TS
    y0 = TOP + r * TS
    return x0, y0, x0 + TS, y0 + TS


def tile_center(r, c):
    x0, y0, x1, y1 = tile_rect(r, c)
    return (x0 + x1) / 2, (y0 + y1) / 2


class Game:
    def __init__(self, seed):
        self.rng = np.random.default_rng(seed)
        sp = pymunk.Space()
        sp.gravity = (0, GRAVITY)
        sp.iterations = 20
        self.space = sp
        st = sp.static_body
        for a, b in (((CX0, CY0 - 80), (CX0, CY1)), ((CX1, CY0 - 80), (CX1, CY1)), ((CX0, CY1), (CX1, CY1))):
            s = pymunk.Segment(st, a, b, 6)
            s.elasticity, s.friction = 0.5, 0.5
            sp.add(s)
        self.tiles, self.shape_of, self.hp = {}, {}, {}
        for r in range(NR):
            for c in range(NC):
                x0, y0, x1, y1 = tile_rect(r, c)
                s = pymunk.Poly(st, [(x0, y0), (x1, y0), (x1, y1), (x0, y1)], radius=0.5)
                s.elasticity, s.friction = 0.45, 0.5
                s.collision_type = 2
                sp.add(s)
                self.tiles[s] = (r, c)
                self.shape_of[(r, c)] = s
                self.hp[(r, c)] = 1 if (r, c) in BOMBS else MAT_HP[ROW_MAT[r]]
        # 宝箱:各列に1個。ダイヤが入った当たりは1個だけ(どれかはシードで決まり、開けるまで見えない)
        self.win_col = None      # 当たりは「最後に残った宝箱」(10個全部開けたときの最後の1個)
        self.opened = [False] * NC
        self.chest_of = {}
        self.junk = {}
        for c in range(NC):
            x0, _, x1, _ = tile_rect(NR - 1, c)
            s = pymunk.Poly(st, [(x0 + 4, CHEST_Y0), (x1 - 4, CHEST_Y0), (x1 - 4, CHEST_Y0 + CHEST_H), (x0 + 4, CHEST_Y0 + CHEST_H)],
                            radius=0.5)
            s.elasticity, s.friction = 0.4, 0.5
            s.collision_type = 3
            sp.add(s)
            self.chest_of[s] = c
        sp.on_collision(1, 2, begin=self._hit)
        sp.on_collision(1, 3, begin=self._chest)
        # ツルハシの順番(本数は種類ごとに決まっている。順番だけランダム)
        self.order = [int(k) for k in self.rng.permutation([k for k, p in enumerate(PICKS) for _ in range(p[1])])]
        self.left = [p[1] for p in PICKS]
        self.picks = []
        self.remove = []
        self.fuses = []          # (爆発する時間, (r, c))
        self.t = 0.0
        self.next_drop = 0.3
        self.events = []
        self.result, self.result_t = None, None
        self.nid = 0
        self.by_body = {}

    def _break(self, key, why):
        s = self.shape_of.get(key)
        if s is None or self.hp[key] > 0 and why != "force":
            return
        self.hp[key] = 0
        if s in self.tiles:
            del self.tiles[s]
            self.remove.append(s)
        del self.shape_of[key]
        if key in BOMBS:
            self.fuses.append((self.t + FUSE, key))
            self.events.append(("fuse", self.t, key))
        self.events.append(("break", self.t, (key[0], key[1], why)))

    def _hit(self, arb, space, data):
        ball, tile = arb.shapes
        key = self.tiles.get(tile)
        o = self.by_body.get(ball.body)
        if key is None or o is None or self.result is not None:
            return True
        vn = abs(ball.body.velocity.dot(arb.contact_point_set.normal))
        if vn < V_MIN or self.t < o["cool"]:
            return True
        o["cool"] = self.t + 0.08
        kind = o["kind"]
        self.hp[key] -= PICKS[kind][2]
        o["dur"] -= 1
        if o["dur"] <= 0:
            o["dead"] = True
        if self.hp[key] <= 0:
            self._break(key, "pick")
            ball.body.velocity = ball.body.velocity * LOSS
            return False
        self.events.append(("hit", self.t, (key[0], key[1], min(1.0, vn / 1000))))
        return True

    def _chest(self, arb, space, data):
        c = self.chest_of.get(arb.shapes[1])
        if c is None or self.opened[c] or self.result is not None:
            return True
        self.opened[c] = True
        n = sum(self.opened)
        if n == NC:              # 最後の1個 = 当たり(ダイヤ)
            self.win_col = c
            self.events.append(("win", self.t, c))
            self.result, self.result_t = "success", self.t
            self.events.append(("success", self.t, None))
        else:                    # ハズレ(ハズレの物が出てくる)
            self.events.append(("empty", self.t, c))
            self.junk[c] = (n - 1) % len(JUNK)
        return True

    def explode(self, key):
        cx, cy = tile_center(*key)
        self.events.append(("boom", self.t, (cx, cy)))
        for (r, c), h in list(self.hp.items()):
            if h <= 0:
                continue
            x, y = tile_center(r, c)
            if math.hypot(x - cx, y - cy) <= EXP_R:
                self.hp[(r, c)] = h - EXP_DMG
                if self.hp[(r, c)] <= 0:
                    self._break((r, c), "boom")
                else:
                    self.events.append(("hit", self.t, (r, c, 1.0)))
        for o in self.picks:            # 近くのツルハシをふき飛ばす
            b = o["body"]
            dx, dy = b.position.x - cx, b.position.y - cy
            d = math.hypot(dx, dy)
            if d < EXP_R * 2.2:
                k = 900 * (1 - d / (EXP_R * 2.2))
                b.velocity += (dx / (d + 1e-6) * k, dy / (d + 1e-6) * k)
                b.angular_velocity += self.rng.uniform(-20, 20)

    def step(self, dt):
        self.t += dt
        if self.result is None and self.order and self.t >= self.next_drop:
            self.next_drop += DROP_DT
            kind = self.order.pop(0)
            self.left[kind] -= 1
            b = pymunk.Body(1, pymunk.moment_for_circle(1, 0, PR))
            b.position = (540 + self.rng.uniform(-150, 150), CY0 - 40)
            b.velocity = (self.rng.normal(0, 60), V0 * (1 + self.rng.uniform(-0.05, 0.05)))
            b.angular_velocity = self.rng.uniform(-8, 8)
            s = pymunk.Circle(b, PR)
            s.elasticity, s.friction = 0.5, 0.4
            s.collision_type = 1
            self.space.add(b, s)
            self.nid += 1
            o = {"id": self.nid, "kind": kind, "body": b, "shape": s, "dur": PICKS[kind][3], "dead": False,
                 "still": 0.0, "cool": 0.0}
            self.picks.append(o)
            self.by_body[b] = o
            self.events.append(("drop", self.t, kind))
        self.space.step(dt)
        for s in self.remove:
            if s.space is not None:
                self.space.remove(s)
        self.remove = []
        while self.fuses and self.result is None:
            self.fuses.sort()
            if self.fuses[0][0] > self.t:
                break
            _, key = self.fuses.pop(0)
            self.explode(key)
        keep = []
        for o in self.picks:
            b = o["body"]
            o["still"] = o["still"] + dt if b.velocity.length < 30 else 0.0
            if o["dead"] or o["still"] > 0.9 or b.position.y > H + 50:
                self.space.remove(b, o["shape"])
                del self.by_body[b]
                self.events.append(("snap" if o["dead"] else "vanish", self.t, (b.position.x, b.position.y, o["kind"])))
                continue
            keep.append(o)
        self.picks = keep
        if self.result is None and ((not self.order and not self.picks and not self.fuses) or self.t >= MAX_T):
            self.result, self.result_t = "fail", self.t
            self.events.append(("fail", self.t, None))

    def depth(self):
        return sum(self.opened) / NC


def simulate(seed, record=False):
    g = Game(seed)
    frames = []
    dt = 1 / FPS / SUBSTEPS
    while True:
        for _ in range(SUBSTEPS):
            g.step(dt)
        if record:
            frames.append({"t": g.t, "hp": dict(g.hp), "depth": g.depth(), "left": list(g.left), "opened": list(g.opened),
                           "fuses": [(ft, k) for ft, k in g.fuses],
                           "picks": [(o["id"], o["kind"], *o["body"].position, o["body"].angle, o["dur"]) for o in g.picks]})
        if g.result is not None:
            extra = (OUTRO + SCARE_DUR) if g.result == "fail" else (PRE + WIN_DUR)
            if not record or g.t > g.result_t + extra:
                break
    return {"events": g.events, "frames": frames, "result": g.result, "result_t": g.result_t,
            "depth": g.depth(), "left": g.left, "win_col": g.win_col, "opened": g.opened, "junk": g.junk}


def score(seed):
    r = simulate(seed)
    used = sum(p[1] for p in PICKS) - sum(r["left"])
    return seed, r["result"], round(r["result_t"], 2), sum(r["opened"]), used


def search(n):
    with Pool(os.cpu_count()) as p:
        rs = p.map(score, range(n))
    print(f"{n} シード中 成功 {sum(r[1] == 'success' for r in rs)} 件")
    for r in rs:
        print(r)


# ---------------------------------------------------------------- 描画
def reel_ball(ctx, kind, x, y, ang, r, t, alpha=1.0, rng=None):
    shiny_ball(ctx, x, y, r * 0.8, PALETTE[(kind * 12 // 7) % 12])


def failed_text(ctx, s, x, y, size, alpha):
    if alpha <= 0:
        return
    ctx.select_font_face("Playfair Display", cairo.FONT_SLANT_ITALIC, cairo.FONT_WEIGHT_NORMAL)
    ctx.set_font_size(size)
    e = ctx.text_extents(s)
    tx = x - e.width / 2 - e.x_bearing
    for wd, al in ((30, 0.10), (16, 0.18)):
        ctx.move_to(tx, y)
        ctx.text_path(s)
        ctx.set_source_rgba(0.45, 0.02, 0.05, al * alpha)
        ctx.set_line_width(wd)
        ctx.set_line_join(cairo.LINE_JOIN_ROUND)
        ctx.stroke()
    g = cairo.LinearGradient(0, y - size * 0.8, 0, y + size * 0.1)
    g.add_color_stop_rgba(0, 0.85, 0.25, 0.28, alpha)
    g.add_color_stop_rgba(1, 0.45, 0.05, 0.08, alpha)
    ctx.move_to(tx, y)
    ctx.text_path(s)
    ctx.set_source(g)
    ctx.fill()




def background():
    s = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H)
    c = cairo.Context(s)
    c.set_source_rgb(0.025, 0.03, 0.06)
    c.paint()
    g = cairo.RadialGradient(W / 2, 1100, 50, W / 2, 1100, 900)
    g.add_color_stop_rgba(0, 0.1, 0.08, 0.22, 0.8)
    g.add_color_stop_rgba(1, 0, 0, 0, 0)
    c.set_source(g)
    c.paint()
    c.rectangle(CX0, CY0 - 80, CX1 - CX0, CY1 - CY0 + 80)
    c.set_source_rgba(0.7, 0.85, 1.0, 0.04)
    c.fill()
    c.move_to(CX0, CY0 - 80)
    c.line_to(CX0, CY1)
    c.line_to(CX1, CY1)
    c.line_to(CX1, CY0 - 80)
    for wd, al in ((18, 0.1), (6, 0.9)):
        c.set_source_rgba(0.85, 0.93, 1.0, al)
        c.set_line_width(wd)
        c.set_line_join(cairo.LINE_JOIN_ROUND)
        c.stroke_preserve()
    c.new_path()
    return s


JUNK = [   # ハズレの物(オリジナルの8×8ドット絵):名前, 絵, 色
    ("骨", ["........", ".OO..OO.", ".OWWWWO.", "..OWWO..", "..OWWO..", ".OWWWWO.", ".OO..OO.", "........"],
     {"W": (0.95, 0.93, 0.85), "O": (0.35, 0.3, 0.25)}),
    ("長ぐつ", ["..OOO...", "..OBO...", "..OBO...", "..OBO...", "..OBBOO.", ".OBBBBBO", ".OOOOOOO", "........"],
     {"B": (0.35, 0.25, 0.15), "O": (0.15, 0.1, 0.06)}),
    ("石ころ", ["........", "...OOO..", "..OGGGO.", ".OGgGGGO", ".OGGGgGO", "..OGGGO.", "...OOO..", "........"],
     {"G": (0.55, 0.55, 0.55), "g": (0.4, 0.4, 0.42), "O": (0.2, 0.2, 0.22)}),
    ("空きかん", ["..OOOO..", ".OSSSSO.", ".ORRRRO.", ".ORWWRO.", ".ORRRRO.", ".ORRRRO.", ".OSSSSO.", "..OOOO.."],
     {"S": (0.75, 0.75, 0.78), "R": (0.8, 0.2, 0.2), "W": (1, 1, 1), "O": (0.25, 0.25, 0.28)}),
    ("魚の骨", ["........", "O.......", "OO.W.W.W", "OWWWWWWO", "OO.W.W.W", "O.......", "........", "........"],
     {"W": (0.92, 0.92, 0.88), "O": (0.6, 0.6, 0.58)}),
    ("クモの巣", ["W..W..W.", ".W.W.W..", "..WWW...", "WWWOWWWW", "..WWW...", ".W.W.W..", "W..W..W.", "........"],
     {"W": (0.85, 0.85, 0.9), "O": (0.1, 0.1, 0.1)}),
]


def draw_junk(ctx, k, x, y, size, alpha):
    _, grid, cols = JUNK[k]
    px = size / 8
    for j, row in enumerate(grid):
        for i, ch in enumerate(row):
            if ch != ".":
                ctx.rectangle(x - size / 2 + i * px, y - size / 2 + j * px, px + 0.3, px + 0.3)
                ctx.set_source_rgba(*cols[ch], alpha)
                ctx.fill()


def draw_chest(ctx, c, opened, win, t, reveal, junk=None):
    """オリジナルのドット絵の宝箱。opened で、ふたが開いて中身(当たりはダイヤ・ハズレは空っぽ)が見える。"""
    x0, _, x1, _ = tile_rect(NR - 1, c)
    x0, x1 = x0 + 4, x1 - 4
    y0, y1 = CHEST_Y0, CHEST_Y0 + CHEST_H
    w = x1 - x0
    wood, dark, gold = (0.6, 0.36, 0.16), (0.32, 0.18, 0.08), (1.0, 0.8, 0.25)
    if win and opened:   # 当たり:光の柱
        k = 0.6 + 0.4 * math.sin(t * 8)
        g = cairo.LinearGradient(0, y0 - 260, 0, y0)
        g.add_color_stop_rgba(0, 1, 0.95, 0.6, 0)
        g.add_color_stop_rgba(1, 1, 0.95, 0.6, 0.7 * k)
        ctx.rectangle(x0 - 6, y0 - 260, w + 12, 260)
        ctx.set_source(g)
        ctx.fill()
    ctx.rectangle(x0, y0 + 18, w, y1 - y0 - 18)        # 箱
    ctx.set_source_rgb(*wood)
    ctx.fill()
    for yy in (y0 + 30, y0 + 42):
        ctx.rectangle(x0, yy, w, 2)
        ctx.set_source_rgb(*dark)
        ctx.fill()
    ctx.rectangle(x0, y0 + 18, 4, y1 - y0 - 18)
    ctx.rectangle(x1 - 4, y0 + 18, 4, y1 - y0 - 18)
    ctx.set_source_rgb(*gold)
    ctx.fill()
    if not opened:
        ctx.rectangle(x0, y0, w, 18)                     # ふた
        ctx.set_source_rgb(*wood)
        ctx.fill()
        ctx.rectangle(x0, y0, w, 3)
        ctx.rectangle(x0, y0 + 15, w, 3)
        ctx.set_source_rgb(*gold)
        ctx.fill()
        ctx.rectangle(x0 + w / 2 - 5, y0 + 12, 10, 12)  # かぎ
        ctx.set_source_rgb(*gold)
        ctx.fill()
        ctx.rectangle(x0 + w / 2 - 1.5, y0 + 16, 3, 5)
        ctx.set_source_rgb(0.1, 0.07, 0.05)
        ctx.fill()
    else:
        ctx.rectangle(x0, y0 + 14, w, 6)                 # 中(暗い)
        ctx.set_source_rgb(0.08, 0.05, 0.03)
        ctx.fill()
        ctx.save()                                       # 開いたふた(うしろにたおれる)
        ctx.translate(x0, y0 + 16)
        ctx.scale(1, -0.55)
        ctx.rectangle(0, 0, w, 18)
        ctx.set_source_rgb(*dark)
        ctx.fill()
        ctx.rectangle(0, 15, w, 3)
        ctx.set_source_rgb(*gold)
        ctx.fill()
        ctx.restore()
        if win:   # ダイヤ(ドット)
            cx, cy = x0 + w / 2, y0 + 8 - 10 * min(1.0, reveal / 0.4)
            pts = [(0, -9), (8, -2), (0, 11), (-8, -2)]
            ctx.move_to(cx + pts[0][0] * 1.5, cy + pts[0][1] * 1.5)
            for px, py in pts[1:]:
                ctx.line_to(cx + px * 1.5, cy + py * 1.5)
            ctx.close_path()
            ctx.set_source_rgb(0.55, 0.97, 1.0)
            ctx.fill_preserve()
            ctx.set_source_rgb(0.15, 0.55, 0.65)
            ctx.set_line_width(2)
            ctx.stroke()
        elif junk is not None:   # ハズレ:ハズレの物がぴょんと飛び出して、箱の上に残る
            k = min(1.0, reveal / 0.5)
            hop = 4 * k * (1 - k)
            jy = y0 + 6 - 30 * k - 60 * hop
            draw_junk(ctx, junk, x0 + w / 2, jy, 40, 1.0)
            if reveal < 1.0:
                ctx.select_font_face("Zen Kaku Gothic New", cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_BOLD)
                ctx.set_font_size(26)
                e = ctx.text_extents("ハズレ")
                ctx.move_to(x0 + w / 2 - e.width / 2 - e.x_bearing, jy - 34 - 20 * k)
                ctx.set_source_rgba(1, 0.45, 0.45, 1 - reveal)
                ctx.show_text("ハズレ")




def draw_pick(ctx, x, y, ang, kind, size, alpha=1.0):
    """オリジナルのドット絵のツルハシ(15本目と同じ絵)。"""
    _, _, _, _, blade, edge = PICKS[kind]
    cols = {"B": blade, "S": edge, "H": (0.55, 0.38, 0.22), "O": (0.13, 0.10, 0.09)}
    n = len(PICK_GRID)
    px = size / n
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(ang)
    ctx.translate(-size / 2, -size / 2)
    for j, row in enumerate(PICK_GRID):
        for i, ch in enumerate(row):
            if ch != ".":
                ctx.rectangle(i * px, j * px, px + 0.3, px + 0.3)
                ctx.set_source_rgba(*cols[ch], alpha)
                ctx.fill()
    ctx.restore()


def bomb_tex():
    """オリジナルの爆弾ブロック(16×16 ドット):赤と黒のしましまの箱に、黒い丸い爆弾と導火線。"""
    s = cairo.ImageSurface(cairo.FORMAT_ARGB32, 16, 16)
    c = cairo.Context(s)
    for i in range(16):
        for j in range(16):
            col = (0.85, 0.12, 0.1) if ((i + j) // 3) % 2 == 0 else (0.6, 0.06, 0.05)
            if i in (0, 15) or j in (0, 15):
                col = (0.2, 0.05, 0.04)
            c.rectangle(i, j, 1, 1)
            c.set_source_rgb(*col)
            c.fill()
    c.arc(8, 9.5, 4.2, 0, 2 * math.pi)            # 爆弾
    c.set_source_rgb(0.08, 0.08, 0.1)
    c.fill()
    c.rectangle(6.5, 3.5, 3, 2.2)
    c.fill()
    c.rectangle(6, 8, 1.5, 1.5)                   # つや
    c.set_source_rgb(0.5, 0.5, 0.6)
    c.fill()
    c.move_to(8, 4)
    c.curve_to(9, 2, 11, 2.5, 11.5, 1.5)          # 導火線
    c.set_source_rgb(0.95, 0.85, 0.6)
    c.set_line_width(0.8)
    c.stroke()
    return s


def render(seed):
    res = simulate(seed, record=True)
    events, frames, result, end_t = res["events"], res["frames"], res["result"], res["result_t"]
    fail = result == "fail"
    os.makedirs(OUT_DIR, exist_ok=True)
    silent = os.path.join(OUT_DIR, f"pick_dig_{seed}_video.mp4")
    wav = os.path.join(OUT_DIR, f"pick_dig_{seed}.wav")
    final = os.path.join(OUT_DIR, f"pick_dig_{seed}.mp4")
    surf = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H)
    ctx = cairo.Context(surf)
    preview = [float(x) for x in os.environ.get("PREVIEW", "").split(",") if x]
    if preview:
        class _P:
            def __init__(self):
                self.stdin = self
                self.fi = 0

            def write(self, _):
                t_ = (self.fi + 1) / FPS
                for pt in preview:
                    if abs(t_ - pt) < 0.5 / FPS:
                        surf.write_to_png(os.path.join(OUT_DIR, f"pd_preview_{pt:.1f}.png"))
                self.fi += 1
        ff = _P()
        frames = [f for f in frames if f["t"] <= max(preview) + 0.05]
    else:
        ff = subprocess.Popen(
            ["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "bgra",
             "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-", "-c:v", "libx264",
             "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p", silent],
            stdin=subprocess.PIPE)
    ghost = GhostScare(W, H, seed) if fail else None
    ending = None if fail else JP.Jackpot(W, H, seed, W / 2, 1100, reel_ball, n_kinds=7, win=6, shake=22,
                                          texts=("Congratulations!!", "TREASURE", ""), font="Playfair Display", slim=True)
    fever = RainbowFever(W, H, seed)
    grng = np.random.default_rng(seed + 5)
    glints = [(grng.uniform(0, W), grng.uniform(0, H), grng.uniform(0, 1), grng.uniform(1.5, 3.5), grng.uniform(30, 90))
              for _ in range(40)]
    bg = background()
    trng = np.random.default_rng(1)
    texs = {(r, c): block_tex(ROW_MAT[r], trng) for r in range(NR) for c in range(NC)}
    btex = bomb_tex()
    prng = np.random.default_rng(seed + 9)
    bits, booms, snaps = [], [], []
    open_t = {}
    ev_i = 0
    frozen = None
    shake = 0.0
    for fi, fr in enumerate(frames):
        t = fr["t"]
        while ev_i < len(events) and events[ev_i][1] <= t:
            kind, et, d = events[ev_i]
            if kind == "break":
                r, c, why = d
                x0, y0, x1, y1 = tile_rect(r, c)
                col = (0.85, 0.15, 0.1) if (r, c) in BOMBS else MATS[ROW_MAT[r]][2]
                for _ in range(6):
                    a = prng.uniform(0, 2 * math.pi)
                    v = prng.uniform(120, 380)
                    bits.append([prng.uniform(x0, x1), prng.uniform(y0, y1), v * math.cos(a), v * math.sin(a) - 200,
                                 prng.uniform(5, 10), col, 0.0])
                shake = max(shake, 2.5)
            elif kind == "boom":
                booms.append([et, d[0], d[1]])
                shake = max(shake, 14)
            elif kind in ("empty", "win"):
                open_t[d] = et
            elif kind == "snap":
                snaps.append([et, d[0], d[1], d[2]])
            ev_i += 1
        over = end_t is not None and t >= end_t
        win_b = (t - end_t) if (ending is not None and over) else -1.0
        if win_b >= PRE:
            ending.draw(surf, ctx, win_b - PRE + JP.T_BIG)
            giragira(ctx, win_b - PRE, fever, glints, W, H, WIN_DUR)
            ff.stdin.write(surf.get_data())
            continue
        if fail and over:
            if frozen is None:
                frozen = fr
            fr = frozen
        if ghost is not None and over and t - end_t < SCARE_DUR:
            ghost.draw(surf, t - end_t)
            ff.stdin.write(surf.get_data())
            continue
        after = (t - end_t - SCARE_DUR) if (fail and over) else 0
        shake *= 0.86
        dx, dy = (math.sin(t * 61) * shake, math.cos(t * 53) * shake) if shake > 0.4 and not over else (0, 0)
        ctx.set_source_surface(bg, 0, 0)
        ctx.paint()
        ctx.save()
        ctx.translate(dx, dy)
        for c in range(NC):
            ot = open_t.get(c)
            draw_chest(ctx, c, fr["opened"][c], c == res["win_col"], t, (t - ot) if ot is not None else 9.0,
                       res["junk"].get(c) if fr["opened"][c] else None)
        fuse_on = {k: ft for ft, k in fr["fuses"]}
        for (r, c), h in fr["hp"].items():
            x0, y0, x1, y1 = tile_rect(r, c)
            if h <= 0:
                if (r, c) in fuse_on:      # 導火線に火がついた爆弾(点めつしてふくらむ)
                    k = 1 - (fuse_on[(r, c)] - t) / FUSE
                    sz = TS * (1 + 0.25 * k)
                    ctx.save()
                    ctx.translate((x0 + x1) / 2 - sz / 2, (y0 + y1) / 2 - sz / 2)
                    ctx.scale(sz / 16, sz / 16)
                    ctx.set_source_surface(btex, 0, 0)
                    ctx.get_source().set_filter(cairo.FILTER_NEAREST)
                    ctx.paint()
                    ctx.restore()
                    if int(t * 16) % 2 == 0:
                        ctx.rectangle((x0 + x1) / 2 - sz / 2, (y0 + y1) / 2 - sz / 2, sz, sz)
                        ctx.set_source_rgba(1, 1, 1, 0.6)
                        ctx.fill()
                continue
            tex = btex if (r, c) in BOMBS else texs[(r, c)]
            n = 16 if (r, c) in BOMBS else 8
            ctx.save()
            ctx.translate(x0, y0)
            ctx.scale(TS / n, TS / n)
            ctx.set_source_surface(tex, 0, 0)
            ctx.get_source().set_filter(cairo.FILTER_NEAREST)
            ctx.paint()
            ctx.restore()
            full = 1 if (r, c) in BOMBS else MAT_HP[ROW_MAT[r]]
            dmg = 1 - h / full
            if dmg > 0:                    # ひび(ドット)
                rr = np.random.default_rng(r * 31 + c)
                for _ in range(int(dmg * 10) + 1):
                    ctx.rectangle(x0 + rr.integers(1, 7) * TS / 8, y0 + rr.integers(1, 7) * TS / 8, TS / 8, TS / 8)
                ctx.set_source_rgba(0.05, 0.05, 0.05, 0.75)
                ctx.fill()
            ctx.rectangle(x0, y0, TS, TS)
            ctx.set_source_rgba(0, 0, 0, 0.35)
            ctx.set_line_width(1.5)
            ctx.stroke()
        for _, k, x, y, a, dur in fr["picks"]:
            draw_pick(ctx, x, y, a, k, PSIZE)
        keep = []
        for b in booms:                    # 爆発
            age = t - b[0]
            if age > 0.7:
                continue
            k = age / 0.7
            rr = EXP_R * (0.4 + 1.3 * k)
            g = cairo.RadialGradient(b[1], b[2], 1, b[1], b[2], rr)
            g.add_color_stop_rgba(0, 1, 1, 0.85, 1 - k)
            g.add_color_stop_rgba(0.4, 1, 0.6, 0.1, 0.8 * (1 - k))
            g.add_color_stop_rgba(1, 0.6, 0.1, 0.05, 0)
            ctx.arc(b[1], b[2], rr, 0, 2 * math.pi)
            ctx.set_source(g)
            ctx.fill()
            for j in range(10):
                a_ = j * 0.63 + b[0]
                d_ = EXP_R * (0.3 + 1.5 * k)
                ctx.rectangle(b[1] + d_ * math.cos(a_) - 7, b[2] + d_ * math.sin(a_) - 7, 14, 14)
                ctx.set_source_rgba(0.35, 0.33, 0.33, 0.8 * (1 - k))
                ctx.fill()
            keep.append(b)
        booms = keep
        keep = []
        for p in bits:
            p[6] += 1 / FPS
            if p[6] > 0.8:
                continue
            p[0] += p[2] / FPS
            p[1] += p[3] / FPS
            p[3] += GRAVITY * 0.7 / FPS
            ctx.rectangle(p[0], p[1], p[4], p[4])
            ctx.set_source_rgba(*p[5], 1 - p[6] / 0.8)
            ctx.fill()
            keep.append(p)
        bits = keep[-500:]
        keep = []
        for s_ in snaps:                   # 折れたツルハシ(2つに割れて落ちる)
            age = t - s_[0]
            if age > 0.6:
                continue
            for sgn in (-1, 1):
                draw_pick(ctx, s_[1] + sgn * 40 * age, s_[2] + 300 * age * age, sgn * 3 * age, s_[3], PSIZE * 0.7, 1 - age / 0.6)
            keep.append(s_)
        snaps = keep
        ctx.restore()
        # 文字とツルハシの残り
        chic(ctx, "最後の宝箱まで開けられる？", W / 2, 190, 58, rgb=(1, 0.88, 0.6))
        for k, p in enumerate(PICKS):
            x = 160 + k * 190
            draw_pick(ctx, x, 290, 0, k, 70, 1.0 if fr["left"][k] > 0 else 0.3)
            chic(ctx, f"×{fr['left'][k]}", x + 62, 312, 38, rgb=(1, 1, 1) if fr["left"][k] > 0 else (0.5, 0.5, 0.55),
                 weight="Medium")
        chic(ctx, f"宝箱 {sum(fr['opened'])} / {NC}", W / 2, 410, 44, rgb=(0.75, 0.82, 0.95), weight="Medium")
        if not over:
            horror(ctx, "失敗したら…", W / 2, 1700, 74, t)
        if over and fail:
            ctx.set_operator(cairo.OPERATOR_HSL_SATURATION)
            ctx.set_source_rgba(0.5, 0.5, 0.5, min(1.0, after / 0.8))
            ctx.paint()
            ctx.set_operator(cairo.OPERATOR_OVER)
            ctx.set_source_rgba(0, 0, 0, 0.6 * min(1.0, after / 1.2))
            ctx.paint()
            vg = cairo.RadialGradient(W / 2, H / 2, 300, W / 2, H / 2, 1150)
            vg.add_color_stop_rgba(0, 0, 0, 0, 0)
            vg.add_color_stop_rgba(1, 0, 0, 0, 0.85 * min(1.0, after / 1.2))
            ctx.set_source(vg)
            ctx.paint()
            k = min(1.0, max(0.0, (after - 0.2) / 1.4))
            k = k * k * (3 - 2 * k)
            failed_text(ctx, "Failed...", W / 2, 960 + 40 * (1 - k), 160, k)
        if win_b >= 0:
            k = win_b / PRE
            ph_ = (win_b * (8 + 14 * k)) % 1.0
            ctx.set_operator(cairo.OPERATOR_ADD)
            ctx.set_source_rgba(*hsv(win_b * 4), (0.25 + 0.4 * k) * (1 - ph_) ** 2)
            ctx.paint()
            ctx.set_operator(cairo.OPERATOR_OVER)
            if k > 0.75:
                ctx.set_source_rgba(1, 1, 1, ((k - 0.75) / 0.25) ** 2)
                ctx.paint()
        ff.stdin.write(surf.get_data())
        if fi % 300 == 0:
            print(f"  描画 {fi}/{len(frames)}", file=sys.stderr)
    if preview:
        return
    ff.stdin.close()
    ff.wait()
    duration = len(frames) / FPS
    synth_audio(res, duration, wav)
    subprocess.run(
        ["ffmpeg", "-y", "-loglevel", "error", "-i", silent, "-i", wav,
         "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-ar", "48000",
         "-shortest", "-movflags", "+faststart", final], check=True)
    os.remove(silent)
    os.remove(wav)
    print(f"完成: {os.path.abspath(final)}  ({'失敗' if fail else '成功'} 開けた箱 {sum(res['opened'])} / {end_t:.2f}秒 / 長さ {duration:.1f}秒)")


# ---------------------------------------------------------------- 音
def _t(d):
    return np.arange(int(d * SR)) / SR


def boom_sound(seed):
    """爆発の「ドカーン」:低い音+くだけるノイズ。"""
    rng = np.random.default_rng(seed)
    t = _t(1.4)
    low = np.sin(2 * np.pi * np.cumsum(90 * np.exp(-t * 4) + 35) / SR) * np.exp(-t * 3)
    nz = rng.normal(0, 1, len(t))
    nz = np.convolve(nz, np.ones(8) / 8, mode="same") * np.exp(-t * 5)
    return (1.0 * low + 0.9 * nz) / 1.4


def fuse_sound(seed):
    rng = np.random.default_rng(seed)
    t = _t(FUSE)
    nz = rng.normal(0, 1, len(t))
    return 0.25 * (nz - np.convolve(nz, np.ones(3) / 3, mode="same")) * np.minimum(1, t / 0.05)


def synth_audio(res, duration, path):
    events, end_t, fail = res["events"], res["result_t"], res["result"] == "fail"
    n_out = int((duration + 5) * SR)
    out = np.zeros(n_out)
    extra = np.zeros(n_out)
    rng = np.random.default_rng(4)
    last = {"hit": -1.0, "break": -1.0}
    k = 0

    def add(sig, t0, g=1.0, buf=None):
        b_ = out if buf is None else buf
        i = int(t0 * SR)
        j = min(n_out, i + len(sig))
        if i < n_out:
            b_[i:j] += g * sig[: j - i]
    for kind, t, d in events:
        if t > end_t + 0.01:
            continue
        k += 1
        if kind == "hit":
            if t - last["hit"] < 0.04:
                continue
            last["hit"] = t
            add(mat_sound(ROW_MAT[d[0]], False, k), t, 0.5 + 0.4 * d[2])
        elif kind == "break":
            if t - last["break"] < 0.03:
                continue
            last["break"] = t
            if (d[0], d[1]) not in BOMBS:
                add(mat_sound(ROW_MAT[d[0]], True, k), t, 0.8)
        elif kind == "fuse":
            add(fuse_sound(k), t, 1.0)
        elif kind == "boom":
            add(boom_sound(k), t, 1.6)
        elif kind == "snap":
            add(item_break(k), t, 0.7)
        elif kind == "empty":   # ハズレの「ポコッ」(低くしょんぼり)
            tt = _t(0.4)
            add(0.7 * np.sin(2 * np.pi * np.cumsum(260 - 120 * tt / 0.4) / SR) * np.exp(-tt / 0.12), t)
    if not fail:
        t2 = _t(1.6)
        ch = sum(np.sin(2 * np.pi * midi_hz(m) * t2) * np.exp(-t2 / 0.6) for m in (84, 88, 91, 96))
        add(0.5 * ch, end_t, buf=extra)
    wet = out.copy()
    for dd, g_ in ((0.061, 0.18), (0.097, 0.1)):
        kk = int(dd * SR)
        wet[kk:] += out[:-kk] * g_
    wet = wet[: int(duration * SR)]
    loud = np.abs(wet[np.abs(wet) > 1e-4])
    ref = np.percentile(loud, 99.5) if len(loud) else 1.0
    wet = np.tanh(1.5 * wet / max(1e-9, ref)) / np.tanh(1.5) * 0.7
    body = wet[: int(end_t * SR)]
    rms = np.sqrt(np.mean(body ** 2))
    if rms > 0:
        wet *= min(6.0, 10 ** (-15.0 / 20) / rms)
    if fail:
        sig = scream(SR)
        i0 = int(end_t * SR)
        m = min(len(sig), n_out - i0)
        extra[i0:i0 + m] += sig[:m]
        sig = fail_music(SR, OUTRO)
        i0 = int((end_t + SCARE_DUR) * SR)
        m = min(len(sig), n_out - i0)
        extra[i0:i0 + m] += 0.6 * sig[:m]
    else:
        b_ = JP.music(SR, 3)
        b_ = b_.mean(axis=1) if b_.ndim == 2 else b_
        b_ = b_[int(JP.T_BIG * SR) - int(0.05 * SR):]
        n = int(WIN_DUR * SR)
        mus = np.zeros(n)
        mus[:min(n, len(b_))] += b_[:n] / (np.abs(b_).max() + 1e-9)
        a_ = kyuin_music(SR, WIN_DUR)
        mus[:min(n, len(a_))] += 0.8 * a_[:n]
        t2 = 0.0
        while t2 < WIN_DUR - 0.5:
            ky = kyuin_one(1.0 + 0.15 * ((int(t2 / 0.3)) % 3))
            i = int(t2 * SR)
            m = min(len(ky), n - i)
            mus[i:i + m] += 0.4 * ky[:m]
            t2 += 0.3
        tb = np.arange(int(1.5 * SR)) / SR
        boom = np.sin(2 * np.pi * np.cumsum(70 * np.exp(-tb * 6) + 35) / SR) * np.exp(-tb * 2.5)
        mus[:len(boom)] += 0.9 * boom
        mus *= np.minimum(1, (WIN_DUR - np.arange(n) / SR) / 0.6)
        mus = np.tanh(1.6 * mus / (np.abs(mus).max() + 1e-9)) / np.tanh(1.6)
        i0 = int((end_t + PRE) * SR)
        m = min(len(mus), n_out - i0)
        extra[i0:i0 + m] += 1.1 * mus[:m]
        t2 = 0.0
        while t2 < PRE - 0.05:
            k = t2 / PRE
            ky = kyuin_one(1.0 + 0.6 * k)
            i = int((end_t + t2) * SR)
            m = min(len(ky), n_out - i)
            extra[i:i + m] += (0.35 + 0.35 * k) * ky[:m]
            t2 += 0.11 - 0.05 * k
    wet = wet + 0.95 * extra[: len(wet)]
    mag = np.abs(wet)
    wet = np.where(mag < 0.7, wet, np.sign(wet) * (0.7 + 0.2 * np.tanh((mag - 0.7) / 0.2)))
    with wave.open(path, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes((wet * 32767).astype(np.int16).tobytes())


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("mode", choices=["search", "render"])
    ap.add_argument("--seed", type=int, default=0)
    ap.add_argument("-n", type=int, default=80)
    a = ap.parse_args()
    if a.mode == "search":
        search(a.n)
    else:
        render(a.seed)
