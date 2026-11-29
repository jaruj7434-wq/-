"""「虹のガラスを掘って、いちばん下の宝石に届く?」
縦に深い容器に、虹色のガラスのブロックが何層もぎっしり積まれている。上から鉄球が1個ずつ落ちてきて、
当たったガラスを割りながら掘り進む。深い層ほど硬く(何回か当てないと割れない)、ひびが入っただけではね返されることもある。
いちばん下の金の宝石に、TIME_LIMIT 秒以内にどれかの鉄球が届けば成功(大当たり演出)、届かなければ失敗(幽霊 → 暗くなって「Failed...」)。

- 物理エンジン pymunk(重力・反発・摩擦)。ねらい・補正なし。
- ガラスは「勢いよく(V_MIN 以上で)当たった」ときに1回ぶん傷つく。割れたら鉄球はそのまま通りぬける(割った分だけ少し遅くなる)。
  割れなかったら、ひびが入ってはね返る。
- 止まった鉄球は消える。シードで変わるのは、鉄球が落ちてくる位置と勢いのほんの少しのばらつきだけ。

使い方:
    python glass_dig.py search [-n 80]
    python glass_dig.py render --seed N
"""

import argparse
import colorsys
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
CX0, CX1, CY0, CY1 = 230.0, 850.0, 470.0, 1560.0      # 容器(内がわ)
TW, TH = 62.0, 30.0                                  # ガラスのブロック1個の大きさ
NC = int((CX1 - CX0) / TW)                           # 10列
TOP = 600.0                                          # ガラスのいちばん上
NR = int(os.environ.get("NR", 28))                   # 段の数
HP_STEP = int(os.environ.get("HP_STEP", 6))          # この段数ごとに硬くなる(割るのに必要な回数が1ふえる)
GEM = (540.0, CY1 - 30.0)                            # 宝石
GEM_R = 26.0
RB = float(os.environ.get("RB", 18.0))               # 鉄球の半径
DROP_DT = float(os.environ.get("DROP_DT", 0.7))      # 鉄球を落とす間かく
V0 = float(os.environ.get("V0", 900.0))              # 落とす勢い(下向き)
V_MIN = float(os.environ.get("V_MIN", 160.0))        # これ以上の勢いで当たるとガラスが傷つく
LOSS = float(os.environ.get("LOSS", 0.82))           # ガラスを割ったあとに残る速さ
E_GLASS = float(os.environ.get("E_GLASS", 0.75))
TIME_LIMIT = float(os.environ.get("TIME_LIMIT", 32.63))
OUTRO = 4.2
PRE = 0.7
WIN_DUR = JP.DURATION - JP.T_BIG


def tile_rect(r, c):
    x0 = CX0 + (CX1 - CX0 - NC * TW) / 2 + c * TW
    y0 = TOP + r * TH
    return x0, y0, x0 + TW, y0 + TH


def tile_hp(r):
    return 1 + r // HP_STEP


ROW_COL = [colorsys.hsv_to_rgb(0.83 * r / (NR - 1), 0.75, 1.0) for r in range(NR)]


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
            s.elasticity, s.friction = 0.7, 0.3
            sp.add(s)
        self.tiles = {}
        self.hp = {}
        for r in range(NR):
            for c in range(NC):
                x0, y0, x1, y1 = tile_rect(r, c)
                s = pymunk.Poly(st, [(x0, y0), (x1, y0), (x1, y1), (x0, y1)], radius=0.5)
                s.elasticity, s.friction = E_GLASS, 0.3
                s.collision_type = 2
                sp.add(s)
                self.tiles[s] = (r, c)
                self.hp[(r, c)] = tile_hp(r)
        gem = pymunk.Circle(st, GEM_R, GEM)
        gem.collision_type = 3
        gem.elasticity = 0.5
        sp.add(gem)
        sp.on_collision(1, 2, begin=self._hit)
        sp.on_collision(1, 3, begin=self._gem)
        self.balls = []
        self.remove = []
        self.t = 0.0
        self.next_drop = 0.3
        self.events = []
        self.result, self.result_t = None, None
        self.nid = 0
        self.broken = 0

    def _hit(self, arb, space, data):
        ball, tile = arb.shapes
        key = self.tiles.get(tile)
        if key is None or self.result is not None:
            return True
        n = arb.contact_point_set.normal
        vn = abs(ball.body.velocity.dot(n))
        if vn < V_MIN:
            return True
        self.hp[key] -= 1
        if self.hp[key] <= 0:                      # 割れた → そのまま通りぬける
            self.remove.append(tile)
            del self.tiles[tile]
            ball.body.velocity = ball.body.velocity * LOSS
            self.broken += 1
            self.events.append(("break", self.t, (key[0], key[1], min(1.0, vn / 1200))))
            return False
        self.events.append(("crack", self.t, (key[0], key[1], min(1.0, vn / 1200))))   # ひびが入ってはね返る
        return True

    def _gem(self, arb, space, data):
        if self.result is None:
            self.result, self.result_t = "success", self.t
            self.events.append(("success", self.t, None))
        return True

    def step(self, dt):
        self.t += dt
        if self.result is None and self.t >= self.next_drop:
            self.next_drop += DROP_DT
            b = pymunk.Body(1, pymunk.moment_for_circle(1, 0, RB))
            b.position = (540 + self.rng.uniform(-150, 150), CY0 - 40)
            b.velocity = (self.rng.normal(0, 60), V0 * (1 + self.rng.uniform(-0.05, 0.05)))
            s = pymunk.Circle(b, RB)
            s.elasticity, s.friction = 0.8, 0.3
            s.collision_type = 1
            self.space.add(b, s)
            self.nid += 1
            self.balls.append({"id": self.nid, "b": b, "s": s, "still": 0.0})
            self.events.append(("drop", self.t, None))
        self.space.step(dt)
        for s in self.remove:
            if s.space is not None:
                self.space.remove(s)
        self.remove = []
        keep = []
        for o in self.balls:
            b = o["b"]
            o["still"] = o["still"] + dt if b.velocity.length < 25 else 0.0
            if o["still"] > 0.8 or b.position.y > H + 50:
                self.space.remove(b, o["s"])
                self.events.append(("vanish", self.t, (b.position.x, b.position.y)))
                continue
            keep.append(o)
        self.balls = keep
        if self.result is None and self.t >= TIME_LIMIT:
            self.result, self.result_t = "fail", self.t
            self.events.append(("fail", self.t, None))

    def depth(self):
        """いちばん深くまで割れている段(宝石のある列のまわり)の割合。"""
        deepest = 0
        for c in range(NC):
            r = 0
            while r < NR and self.hp[(r, c)] <= 0:
                r += 1
            deepest = max(deepest, r)
        return deepest / NR


def simulate(seed, record=False):
    g = Game(seed)
    frames = []
    dt = 1 / FPS / SUBSTEPS
    while True:
        for _ in range(SUBSTEPS):
            g.step(dt)
        if record:
            frames.append({"t": g.t, "hp": dict(g.hp), "depth": g.depth(),
                           "balls": [(o["id"], *o["b"].position, o["b"].angle) for o in g.balls]})
        if g.result is not None:
            extra = (OUTRO + SCARE_DUR) if g.result == "fail" else (PRE + WIN_DUR)
            if not record or g.t > g.result_t + extra:
                break
    return {"events": g.events, "frames": frames, "result": g.result, "result_t": g.result_t,
            "depth": g.depth(), "broken": g.broken}


def score(seed):
    r = simulate(seed)
    return seed, r["result"], round(r["result_t"], 2), round(r["depth"], 2), r["broken"]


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




def draw_iron(ctx, x, y, r):
    g = cairo.RadialGradient(x - r * 0.35, y - r * 0.4, r * 0.05, x, y, r)
    g.add_color_stop_rgb(0, 0.97, 0.98, 1.0)
    g.add_color_stop_rgb(0.25, 0.7, 0.73, 0.78)
    g.add_color_stop_rgb(0.7, 0.32, 0.34, 0.38)
    g.add_color_stop_rgb(1, 0.12, 0.13, 0.15)
    ctx.arc(x, y, r, 0, 2 * math.pi)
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


def _cracks(r, c):
    rng = np.random.default_rng(r * 97 + c * 13 + 1)
    out = []
    for _ in range(3):
        x0, y0 = rng.uniform(0.3, 0.7), rng.uniform(0.3, 0.7)
        pts = [(x0, y0)]
        a = rng.uniform(0, 2 * math.pi)
        for _ in range(3):
            a += rng.uniform(-0.8, 0.8)
            x0 = min(1, max(0, x0 + 0.25 * math.cos(a)))
            y0 = min(1, max(0, y0 + 0.25 * math.sin(a)))
            pts.append((x0, y0))
        out.append(pts)
    return out


CRACKS = {(r, c): _cracks(r, c) for r in range(NR) for c in range(NC)}


def draw_tiles(ctx, hp):
    for (r, c), h in hp.items():
        if h <= 0:
            continue
        x0, y0, x1, y1 = tile_rect(r, c)
        col = ROW_COL[r]
        full = tile_hp(r)
        dmg = 1 - h / full
        g = cairo.LinearGradient(0, y0, 0, y1)
        g.add_color_stop_rgba(0, *(min(1, v + 0.35) for v in col), 0.95)
        g.add_color_stop_rgba(0.45, *col, 0.85)
        g.add_color_stop_rgba(1, *(v * 0.6 for v in col), 0.9)
        ctx.rectangle(x0 + 1.5, y0 + 1.5, TW - 3, TH - 3)
        ctx.set_source(g)
        ctx.fill()
        ctx.rectangle(x0 + 4, y0 + 3, TW - 8, 4)                 # つやの光
        ctx.set_source_rgba(1, 1, 1, 0.35)
        ctx.fill()
        if full > 1:                                           # 硬いガラスは、ふちが太く白い
            ctx.rectangle(x0 + 2, y0 + 2, TW - 4, TH - 4)
            ctx.set_source_rgba(1, 1, 1, 0.12 + 0.08 * full)
            ctx.set_line_width(1 + full * 0.6)
            ctx.stroke()
        if dmg > 0:                                            # ひび
            n = max(1, int(math.ceil(dmg * 3)))
            for pts in CRACKS[(r, c)][:n]:
                ctx.move_to(x0 + pts[0][0] * TW, y0 + pts[0][1] * TH)
                for px, py in pts[1:]:
                    ctx.line_to(x0 + px * TW, y0 + py * TH)
            ctx.set_source_rgba(1, 1, 1, 0.85)
            ctx.set_line_width(1.4)
            ctx.stroke()


def draw_gem(ctx, t, glow):
    x, y = GEM
    for k in range(3):
        rr = GEM_R * (1.8 + 0.9 * k) * (1 + 0.6 * glow)
        g = cairo.RadialGradient(x, y, 2, x, y, rr)
        g.add_color_stop_rgba(0, 1, 0.9, 0.4, (0.3 + 0.5 * glow) / (k + 1))
        g.add_color_stop_rgba(1, 1, 0.7, 0.2, 0)
        ctx.arc(x, y, rr, 0, 2 * math.pi)
        ctx.set_source(g)
        ctx.fill()
    r = GEM_R * 1.25
    top = [(x - r, y - r * 0.2), (x - r * 0.5, y - r * 0.75), (x + r * 0.5, y - r * 0.75), (x + r, y - r * 0.2)]
    ctx.move_to(*top[0])
    for p in top[1:]:
        ctx.line_to(*p)
    ctx.line_to(x, y + r)
    ctx.close_path()
    g = cairo.LinearGradient(x - r, y - r, x + r, y + r)
    g.add_color_stop_rgb(0, 1.0, 0.98, 0.75)
    g.add_color_stop_rgb(0.5, 1.0, 0.78, 0.2)
    g.add_color_stop_rgb(1, 0.75, 0.45, 0.05)
    ctx.set_source(g)
    ctx.fill_preserve()
    ctx.set_source_rgba(1, 1, 0.9, 0.9)
    ctx.set_line_width(2)
    ctx.stroke()
    for a, b in ((top[0], top[3]), (top[1], (x - r * 0.25, y - r * 0.2)), (top[2], (x + r * 0.25, y - r * 0.2)),
                 ((x - r * 0.25, y - r * 0.2), (x, y + r)), ((x + r * 0.25, y - r * 0.2), (x, y + r))):
        ctx.move_to(*a)
        ctx.line_to(*b)
    ctx.set_source_rgba(1, 1, 1, 0.55)
    ctx.set_line_width(1.2)
    ctx.stroke()
    s = 0.5 + 0.5 * math.sin(t * 5)
    for dx, dy, k in ((-0.45, -0.5, 1.0), (0.35, -0.1, 0.7)):
        cx, cy = x + dx * r, y + dy * r
        L = 10 * k * (0.6 + 0.6 * s)
        ctx.move_to(cx - L, cy)
        ctx.line_to(cx + L, cy)
        ctx.move_to(cx, cy - L)
        ctx.line_to(cx, cy + L)
        ctx.set_source_rgba(1, 1, 1, 0.9)
        ctx.set_line_width(2)
        ctx.stroke()


def render(seed):
    res = simulate(seed, record=True)
    events, frames, result, end_t = res["events"], res["frames"], res["result"], res["result_t"]
    fail = result == "fail"
    os.makedirs(OUT_DIR, exist_ok=True)
    silent = os.path.join(OUT_DIR, f"glass_dig_{seed}_video.mp4")
    wav = os.path.join(OUT_DIR, f"glass_dig_{seed}.wav")
    final = os.path.join(OUT_DIR, f"glass_dig_{seed}.mp4")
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
                        surf.write_to_png(os.path.join(OUT_DIR, f"gd_preview_{pt:.1f}.png"))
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
    prng = np.random.default_rng(seed + 9)
    shards = []
    flashes = []
    ev_i = 0
    frozen = None
    shake = 0.0
    for fi, fr in enumerate(frames):
        t = fr["t"]
        while ev_i < len(events) and events[ev_i][1] <= t:
            kind, et, d = events[ev_i]
            if kind == "break":
                r, c, s_ = d
                x0, y0, x1, y1 = tile_rect(r, c)
                for _ in range(7):
                    a = prng.uniform(0, 2 * math.pi)
                    v = prng.uniform(120, 420) * (0.6 + s_)
                    shards.append([prng.uniform(x0, x1), prng.uniform(y0, y1), v * math.cos(a), v * math.sin(a) - 150,
                                   prng.uniform(0, 6.28), prng.uniform(-12, 12), prng.uniform(4, 9), ROW_COL[r], 0.0])
                flashes.append([et, (x0 + x1) / 2, (y0 + y1) / 2, ROW_COL[r]])
                shake = max(shake, 2 + 4 * s_ * (1 + r / NR))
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
        shake *= 0.85
        dx, dy = (math.sin(t * 61) * shake, math.cos(t * 53) * shake) if shake > 0.4 and not over else (0, 0)
        ctx.set_source_surface(bg, 0, 0)
        ctx.paint()
        ctx.save()
        ctx.translate(dx, dy)
        draw_gem(ctx, t, fr["depth"] if not (fail and over) else 0.0)
        draw_tiles(ctx, fr["hp"])
        for _, x, y, _a in fr["balls"]:
            draw_iron(ctx, x, y, RB)
        keep = []
        for f_ in flashes:
            age = t - f_[0]
            if age > 0.25:
                continue
            g = cairo.RadialGradient(f_[1], f_[2], 1, f_[1], f_[2], 60)
            g.add_color_stop_rgba(0, 1, 1, 1, 0.8 * (1 - age / 0.25))
            g.add_color_stop_rgba(1, *f_[3], 0)
            ctx.arc(f_[1], f_[2], 60, 0, 2 * math.pi)
            ctx.set_source(g)
            ctx.fill()
            keep.append(f_)
        flashes = keep
        keep = []
        for p in shards:
            p[8] += 1 / FPS
            if p[8] > 0.9:
                continue
            p[0] += p[2] / FPS
            p[1] += p[3] / FPS
            p[3] += GRAVITY * 0.6 / FPS
            p[4] += p[5] / FPS
            ctx.save()
            ctx.translate(p[0], p[1])
            ctx.rotate(p[4])
            ctx.move_to(-p[6], -p[6] * 0.4)
            ctx.line_to(p[6], -p[6] * 0.2)
            ctx.line_to(0, p[6] * 0.7)
            ctx.close_path()
            ctx.set_source_rgba(*(min(1, v + 0.3) for v in p[7]), 1 - p[8] / 0.9)
            ctx.fill()
            ctx.restore()
            keep.append(p)
        shards = keep[-600:]
        ctx.restore()
        # 文字
        chic(ctx, "宝石まで掘れる？", W / 2, 200, 64, rgb=(1, 0.88, 0.6))
        pct = min(100, int(fr["depth"] * 100))
        chic(ctx, f"深さ {pct}%", W / 2 - 120, 305, 60, rgb=(1, 1, 1), weight="Medium")
        tt = min(t, end_t) if end_t is not None else t
        lft = max(0.0, TIME_LIMIT - tt)
        chic(ctx, f"{lft:4.1f}", W / 2 + 160, 300, 44, rgb=(1, 0.45, 0.45) if lft < 5 else (0.7, 0.75, 0.85), weight="Medium")
        if not over:
            horror(ctx, "失敗したら…", W / 2, 1680, 74, t)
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
    print(f"完成: {os.path.abspath(final)}  ({'失敗' if fail else '成功'} 深さ {res['depth']:.2f} / {end_t:.2f}秒 / 長さ {duration:.1f}秒)")


# ---------------------------------------------------------------- 音
def _t(d):
    return np.arange(int(d * SR)) / SR


def glass_break(seed, amp, pitch):
    """ガラスが割れる「パリン」:高い音のきらめき+くだけるノイズ。深い段ほど少し低く重く。"""
    rng = np.random.default_rng(seed)
    t = _t(0.6)
    out = rng.normal(0, 1, len(t)) * np.exp(-t * 11)
    out = out - np.convolve(out, np.ones(5) / 5, mode="same")
    for _ in range(9):
        f = rng.uniform(2200, 6500) * pitch
        t0 = rng.uniform(0, 0.12)
        i0 = int(t0 * SR)
        tt = t[: len(t) - i0]
        out[i0:] += 0.4 * np.sin(2 * np.pi * f * tt) * np.exp(-tt * rng.uniform(18, 45))
    return amp * out / (np.max(np.abs(out)) + 1e-9)


def crack_tick(amp, rng):
    tt = _t(0.08)
    f = rng.uniform(3000, 4200)
    return amp * (np.sin(2 * np.pi * f * tt) * np.exp(-tt / 0.012) + 0.3 * rng.normal(0, 1, len(tt)) * np.exp(-tt / 0.003))


def synth_audio(res, duration, path):
    events, end_t, fail = res["events"], res["result_t"], res["result"] == "fail"
    n_out = int((duration + 5) * SR)
    out = np.zeros(n_out)
    extra = np.zeros(n_out)
    rng = np.random.default_rng(4)
    last = {"break": -1.0, "crack": -1.0}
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
        if kind == "break":
            if t - last["break"] < 0.025:
                continue
            last["break"] = t
            r = d[0]
            add(glass_break(k, 0.5 + 0.5 * d[2], 1.15 - 0.4 * r / NR), t)
            k += 1
        elif kind == "crack":
            if t - last["crack"] < 0.03:
                continue
            last["crack"] = t
            add(crack_tick(0.35 + 0.4 * d[2], rng), t)
        elif kind == "drop":
            tt = _t(0.05)
            add(0.1 * rng.normal(0, 1, len(tt)) * np.exp(-tt / 0.01), t)
    if not fail:   # 宝石に届いた「キラーン」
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
