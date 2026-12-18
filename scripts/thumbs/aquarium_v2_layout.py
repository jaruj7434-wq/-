# 水族館 v2 サムネ（前回と違う構成）：背景を左右反転 → 怪物は左、走る人は右、タイトルは右上（毛筆ロゴ）
# 全体に集中線、下いっぱいの水色の帯の真ん中に大きく「自宅でできるエクササイズ！」、その上に種目、
# タイマーは左下に小さく、青い枠。文字は読みやすい Noto Sans CJK JP Bold。
# usage: aquarium_v2_layout.py bg.png runner.png title.png timer.png out.jpg
import sys, math, random, os
from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageChops
bg, runner, title, timer, out = sys.argv[1:6]
W, H = 1920, 1080
FONT, FI = '/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc', 0   # 日本語（JP）
L = lambda: Image.new('RGBA', (W, H), (0, 0, 0, 0))
ZOOM = float(os.environ.get('BG_ZOOM', 1.10))   # 背景を少し拡大し、右端を切り出して人魚を左へ寄せる
_bg = Image.open(bg).convert('RGB')
if os.environ.get('BG_FLIP', '1') == '1': _bg = _bg.transpose(Image.FLIP_LEFT_RIGHT)   # 新しい背景（人魚が最初から左）は BG_FLIP=0
_bg = _bg.resize((round(W * ZOOM), round(H * ZOOM)), Image.LANCZOS)
_ox, _oy = _bg.width - W, (_bg.height - H) // 3
im = _bg.crop((_ox, _oy, _ox + W, _oy + H)).convert('RGBA')
# 右上（タイトルの下地）を深い紺に沈める
sh = Image.new('L', (W, H), 0); ImageDraw.Draw(sh).ellipse((900, -100, 2700, 1000), fill=int(os.environ.get('TITLE_DARK', 200)))   # 右の真ん中（タイトルの下地）
im = Image.composite(Image.new('RGBA', (W, H), (2, 10, 28, 255)), im, sh.filter(ImageFilter.GaussianBlur(110)))
# 泡
b = L(); d = ImageDraw.Draw(b); random.seed(11)
for i in range(70):
    x, y, r = random.uniform(700, 1900), random.uniform(80, 900), random.uniform(3, 14)
    d.ellipse((x - r, y - r, x + r, y + r), outline=(210, 245, 255, 150), width=2)
im = Image.alpha_composite(im, b)
# 集中線（全体）：怪物の顔と走る人のあいだから外へ。中心付近は空ける
def speed_lines(im, cx, cy, n=340, inner=360, seed=5):
    random.seed(seed); SS = 2
    m = Image.new('L', (W * SS, H * SS), 0); d = ImageDraw.Draw(m); R = 2600 * SS
    for i in range(n):
        a = (i + random.random() * 0.8) / n * 2 * math.pi
        w = random.uniform(0.004, 0.016); r0 = (inner + random.uniform(-60, 280)) * SS
        p = lambda ang, r: (cx * SS + math.cos(ang) * r, cy * SS + math.sin(ang) * r)
        d.polygon([p(a, r0), p(a - w, R), p(a + w, R)], fill=random.randint(150, 255))
    m = m.resize((W, H), Image.LANCZOS).filter(ImageFilter.GaussianBlur(1.2))
    rad = Image.radial_gradient('L').resize((W * 2, H * 2)).crop((W - cx, H - cy, 2 * W - cx, 2 * H - cy))
    m = ImageChops.multiply(m, rad.point(lambda v: min(255, max(0, int((v - 40) * 3.0)))))
    return Image.alpha_composite(im, Image.merge('RGBA', (Image.new('L', (W, H), 245), Image.new('L', (W, H), 252), Image.new('L', (W, H), 255), m.point(lambda v: min(255, int(v * 1.25))))))
im = speed_lines(im, int(os.environ.get('SPEED_CX', 640)), int(os.environ.get('SPEED_CY', 380)))   # 中心は人魚の顔の近く（顔は線で隠さない）
# タイトル（右上）：2行に分け、「脱出せよ」を人魚の髪・腕（x≈980 まで）にかからない範囲でいっぱいに
T0 = Image.open(title).convert('RGBA')
def cut(im, y0, y1):
    c = im.crop((0, y0, im.width, y1)); return c.crop(c.getchannel('A').point(lambda v: 255 if v > 24 else 0).getbbox())
SPLIT = int(os.environ.get('TITLE_SPLIT', 482)); TOP, BOT = cut(T0, 0, SPLIT), cut(T0, SPLIT, T0.height)
BW = int(os.environ.get('TITLE_W', 950)); BOT = BOT.resize((BW, round(BOT.height * BW / BOT.width * 1.32)), Image.LANCZOS)   # 少し縦に伸ばして大きく見せる
TPW = 600; TOP = TOP.resize((TPW, round(TOP.height * TPW / TOP.width)), Image.LANCZOS)
STROKE = int(os.environ.get('TITLE_STROKE', 0))   # 文字のまわりに濃い紺の縁取り（px）。背景が明るくても読みやすく
def put(im, T, x, y):
    if STROKE:
        _a = core(T).filter(ImageFilter.MaxFilter(STROKE * 2 + 1)).filter(ImageFilter.GaussianBlur(3))   # しずくには付けず、文字の本体だけ
        o = L(); o.paste((0, 12, 40, 255), (x, y), _a); im = Image.alpha_composite(im, o)
    s = L(); s.paste((0, 6, 20, 255), (x + 8, y + 12), T.getchannel('A')); im = Image.alpha_composite(im, s.filter(ImageFilter.GaussianBlur(18)))
    g = L(); g.paste((40, 200, 255, 255), (x, y), T.getchannel('A')); im = Image.alpha_composite(im, g.filter(ImageFilter.GaussianBlur(30)))
    t = L(); t.paste(T, (x, y), T); return Image.alpha_composite(im, t)
# 「脱出せよ」をできるだけ上に。「真夜中の水族館」は「せよ」の上（右寄り）に小さく、文字の本体に重ならないところまで下げる
def core(T):   # 文字の本体（白〜水色）
    a = T.getchannel('A').point(lambda v: 255 if v > 150 else 0); b = T.getchannel('B').point(lambda v: 255 if v > 150 else 0)
    return ImageChops.multiply(a, b).filter(ImageFilter.MinFilter(5))
TPW = int(os.environ.get('TOP_W', 470)); TOP = TOP.resize((TPW, round(TOP.height * TPW / TOP.width)), Image.LANCZOS)
BX = W - 30 - BW; TX = W - 40 - TPW; TY = 26; TC = core(TOP).filter(ImageFilter.MaxFilter(9))
BCORE = core(BOT)
TB = 20
for tb in range(20, 400, 2):   # 「真夜中の水族館」を上端に置き、「せよ」の本体に重ならない一番上まで「脱出せよ」を上げる
    BC = L().getchannel('A'); BC.paste(BCORE, (BX, tb))
    if ImageChops.multiply(BC.crop((TX, TY, TX + TPW, TY + TOP.height)), TC).getbbox() is None: TB = tb; break
# TITLE_DIAG=<1文字ずつのレイヤーの接頭辞>（split_glyphs.py の出力）：「逃げろ！」を右へ行くほど下がる斜めに並べる。
# 走る人（RUN_FRONT の位置）と「真夜中の水族館から」に文字の本体が重ならない範囲で、一番大きく・一番上に置く。
if os.environ.get('TITLE_DIAG'):
    _G = []; _i = 0
    while os.path.exists(f"{os.environ['TITLE_DIAG']}_{_i}.png"): _G.append(Image.open(f"{os.environ['TITLE_DIAG']}_{_i}.png").convert('RGBA')); _i += 1
    _R = Image.open(runner).convert('RGBA'); _R = _R.crop(_R.getchannel('A').getbbox())
    _RH = int(os.environ.get('RUN_H', 820)); _R = _R.resize((round(_R.width * _RH / _R.height), _RH), Image.LANCZOS)
    RUNM = L().getchannel('A'); RUNM.paste(_R.getchannel('A').point(lambda v: 255 if v > 60 else 0).filter(ImageFilter.MaxFilter(int(os.environ.get('RUN_PAD', 21)))),
        (int(os.environ.get('RUN_CX', 1300)) - _R.width // 2, H - 190 + int(os.environ.get('RUN_SINK', 60)) - _RH))
    TOPM = L().getchannel('A'); TOPM.paste(TC, (TX, TY))
    AVOID = ImageChops.lighter(RUNM, TOPM)
    _steps = [int(v) for v in os.environ.get('DIAG_STEP', '70').split(',')]
    _best = None
    for bw in range(int(os.environ.get('DIAG_WMAX', 1300)), 600, -20):
        _sx = bw / _G[0].width; _sy = _sx * 1.32
        for st in _steps:
            _h = round(_G[0].height * _sy) + st * (len(_G) - 1)
            _B = Image.new('RGBA', (bw, _h), (0, 0, 0, 0))
            for k, g in enumerate(_G):
                g2 = g.resize((bw, round(g.height * _sy)), Image.LANCZOS); _B.alpha_composite(g2, (0, k * st))
            _bc = core(_B); _bx = W - 30 - bw
            if _bx < 380: continue   # 人魚の顔（左）にはかけない
            for tb in range(14, H - 190 - _h + 160, 4):
                _m = L().getchannel('A'); _m.paste(_bc, (_bx, tb))
                if ImageChops.multiply(_m, AVOID).getbbox() is None:
                    if tb + _h - 60 <= H - 190: _best = (_B, _bx, tb, bw, st)
                    break
            if _best: break
        if _best: break
    BOT, BX, TB = _best[0], _best[1], _best[2]
    print('diag title', 'width', _best[3], 'step', _best[4], 'x', BX, 'y', TB)
# 2行のまとまりを、帯より上の右側で上下の真ん中に
_gb = TB + round(BOT.height * 0.84); _shift = (H - 190) // 2 - (TY + _gb) // 2
if os.environ.get('TITLE_POS', 'mid') == 'mid': TY += _shift; TB += _shift   # TITLE_POS=top なら右上のまま
RUN_DY = None   # 走る人の足元の y（ABOVE_TEXT=1 のとき、帯の文字にぎりぎりかからない高さに自動で決める）
BEHIND = os.environ.get('RUN_BEHIND') == '1'   # 走る人をタイトルの後ろに大きく入れる（重なってよい）
FRONT = os.environ.get('RUN_FRONT') == '1'     # 走る人をタイトルの手前に大きく入れる（重なってよい）
def runner_big(im):
    _R = Image.open(runner).convert('RGBA'); _R = _R.crop(_R.getchannel('A').getbbox())
    _RH = int(os.environ.get('RUN_H', 820)); _R = _R.resize((round(_R.width * _RH / _R.height), _RH), Image.LANCZOS)
    _rx = int(os.environ.get('RUN_CX', 1300)) - _R.width // 2; _ry = H - 190 + int(os.environ.get('RUN_SINK', 60)) - _RH
    if RUN_DY is not None: _ry = RUN_DY - _RH
    _g = L(); _g.paste((80, 220, 255, 255), (_rx, _ry), _R.getchannel('A')); im = Image.alpha_composite(im, _g.filter(ImageFilter.GaussianBlur(22)))
    _t = L(); _t.paste(_R, (_rx, _ry), _R); return Image.alpha_composite(im, _t)
if BEHIND: im = runner_big(im)
if False:
    _R = Image.open(runner).convert('RGBA'); _R = _R.crop(_R.getchannel('A').getbbox())
    _RH = int(os.environ.get('RUN_H', 820)); _R = _R.resize((round(_R.width * _RH / _R.height), _RH), Image.LANCZOS)
    _rx = int(os.environ.get('RUN_CX', 1300)) - _R.width // 2; _ry = H - 190 + 60 - _RH
    _g = L(); _g.paste((80, 220, 255, 255), (_rx, _ry), _R.getchannel('A')); im = Image.alpha_composite(im, _g.filter(ImageFilter.GaussianBlur(22)))
    _t = L(); _t.paste(_R, (_rx, _ry), _R); im = Image.alpha_composite(im, _t)
im = put(im, BOT, BX, TB)
im = put(im, TOP, TX, TY)
OVER = os.environ.get('OVER_BAND') == '1'   # 怪物と走る人を、下の帯と「自宅でできるエクササイズ！」より手前に出す
if FRONT and not OVER: im = runner_big(im)
# 下いっぱいの水色の帯（真ん中に大きく）
BH = 190; band = L(); d = ImageDraw.Draw(band)
d.rectangle((0, H - BH, W, H), fill=(0, 150, 215, 238)); d.rectangle((0, H - BH, W, H - BH + 8), fill=(190, 245, 255, 255))
im = Image.alpha_composite(im, band); d = ImageDraw.Draw(im)
big, hl = '自宅でできるエクササイズ！', 'エクササイズ'
FB = ImageFont.truetype('/home/user/-/scripts/giant3d/assets/fonts/DelaGothicOne-Regular.ttf', 118); SW = 10   # 大きい行は前のフォント（Dela Gothic One）
bb = d.textbbox((0, 0), big, font=FB, stroke_width=SW)
x0 = (W - (bb[2] - bb[0])) // 2 - bb[0]
y0 = H - BH // 2 + 4 - (bb[1] + bb[3]) // 2
hs = set(range(big.find(hl), big.find(hl) + len(hl)))
x = x0
for i, ch in enumerate(big):
    d.text((x, y0), ch, font=FB, fill=(255, 235, 60, 255) if i in hs else (255, 255, 255, 255), stroke_width=SW, stroke_fill=(0, 30, 70, 255))
    x += d.textlength(ch, font=FB)
# MON_CUT=<背景から切り抜いた怪物の透過PNG（背景と同じ大きさ）>：帯より手前に重ねる。X 方向は MON_XMAX まで（トンネルの線などを除く）
if OVER and os.environ.get('MON_CUT'):
    _m = Image.open(os.environ['MON_CUT']).convert('RGBA')
    if os.environ.get('BG_FLIP', '1') == '1': _m = _m.transpose(Image.FLIP_LEFT_RIGHT)
    _m = _m.resize((round(W * ZOOM), round(H * ZOOM)), Image.LANCZOS).crop((_ox, _oy, _ox + W, _oy + H))
    _a = _m.getchannel('A').point(lambda v: 0 if v < 40 else v); _k = Image.new('L', (W, H), 0); ImageDraw.Draw(_k).rectangle((0, 0, int(os.environ.get('MON_XMAX', 1060)), H), fill=255)
    _m.putalpha(ImageChops.multiply(_a, _k.filter(ImageFilter.GaussianBlur(20))))
    _s = L(); _s.paste((0, 8, 25, 255), (10, 14), _m.getchannel('A')); im = Image.alpha_composite(im, _s.filter(ImageFilter.GaussianBlur(14)))   # 帯に落ちる影
    im = Image.alpha_composite(im, _m)
if FRONT and OVER and os.environ.get('ABOVE_TEXT') == '1':   # 帯の文字（縁取り込み）にぎりぎりかからない一番下へ
    _tm = Image.new('L', (W, H), 0); _td = ImageDraw.Draw(_tm); _x = x0
    for ch in big: _td.text((_x, y0), ch, font=FB, fill=255, stroke_width=SW, stroke_fill=255); _x += _td.textlength(ch, font=FB)
    _R = Image.open(runner).convert('RGBA'); _R = _R.crop(_R.getchannel('A').getbbox()); _RH = int(os.environ.get('RUN_H', 820))
    _R = _R.resize((round(_R.width * _RH / _R.height), _RH), Image.LANCZOS); _ra = _R.getchannel('A').point(lambda v: 255 if v > 60 else 0).filter(ImageFilter.MaxFilter(int(os.environ.get('TEXT_GAP', 5))))
    _rx = int(os.environ.get('RUN_CX', 1300)) - _R.width // 2
    for _b in range(H - 190 + int(os.environ.get('RUN_SINK', 60)), 0, -2):
        _m = Image.new('L', (W, H), 0); _m.paste(_ra, (_rx, _b - _RH))
        if ImageChops.multiply(_m, _tm).getbbox() is None: RUN_DY = _b; break
    print('runner foot y', RUN_DY)
if FRONT and OVER: im = runner_big(im)
# 走る人：「脱出せよ」の下あたりに、文字（タイトル・帯の文字）にかからない最大の大きさで置く
# 文字の本体（白〜水色の部分）だけを見る：赤いしずくや水しぶきの粒には少しかかってもよい
_a = BOT.getchannel('A').point(lambda v: 255 if v > 150 else 0); _b = BOT.getchannel('B').point(lambda v: 255 if v > 150 else 0)
LET = L().getchannel('A'); LET.paste(ImageChops.multiply(_a, _b).filter(ImageFilter.MinFilter(5)), (BX, TB)); LET.paste(255, (TX, TY), core(TOP))
LET = LET.filter(ImageFilter.MaxFilter(11))                      # 文字のまわりに少し余白
FLOOR = y0 + bb[1] - 6                                            # 帯の文字の上端（足元はここまで）
if not (BEHIND or FRONT):
  R0 = Image.open(runner).convert('RGBA'); R0 = R0.crop(R0.getchannel('A').getbbox())
  best = None
  for RH in range(int(os.environ.get('RUN_MAX', 660)), 200, -10):
      Rs = R0.resize((round(R0.width * RH / R0.height), RH), Image.LANCZOS); ra = Rs.getchannel('A').point(lambda v: 255 if v > 60 else 0)
      ry = FLOOR - RH
      for cx in ([int(os.environ['RUN_CX'])] if os.environ.get('RUN_CX') else range(860, 400, -20)):   # RUN_CX で中心 x を固定。なければタイトルの左側で右から順に試す
          rx = cx - Rs.width // 2
          if rx < 30 or rx + Rs.width > W - 30: continue
          if ImageChops.multiply(LET.crop((rx, ry, rx + Rs.width, ry + RH)), ra).getbbox() is None: best = (Rs, rx, ry); break
      if best: break
  Rs, rx, ry = best
  gl = L(); gl.paste((80, 220, 255, 255), (rx, ry), Rs.getchannel('A')); im = Image.alpha_composite(im, gl.filter(ImageFilter.GaussianBlur(22)))
  t = L(); t.paste(Rs, (rx, ry), Rs); im = Image.alpha_composite(im, t)
  print('runner', Rs.size, rx, ry)
# タイマー（左下、帯の左端に乗せる）
Tm = Image.open(timer).convert('RGBA'); TWm = 270; Tm = Tm.resize((TWm, round(Tm.height * TWm / Tm.width)), Image.LANCZOS).rotate(6, resample=Image.BICUBIC, expand=True)
mx, my = 34, H - BH - Tm.height + 70
s = L(); s.paste((0, 0, 0, 200), (mx + 10, my + 14), Tm.getchannel('A')); im = Image.alpha_composite(im, s.filter(ImageFilter.GaussianBlur(12)))
t = L(); t.paste(Tm, (mx, my), Tm); im = Image.alpha_composite(im, t)
# 青い枠（内側に光）
fr = L(); d = ImageDraw.Draw(fr); B = 22
d.rectangle((0, 0, W - 1, H - 1), outline=(10, 60, 140, 255), width=B)
im = Image.alpha_composite(im, fr.filter(ImageFilter.GaussianBlur(16))); im = Image.alpha_composite(im, fr)
d = ImageDraw.Draw(im); d.rectangle((B, B, W - B - 1, H - B - 1), outline=(120, 230, 255, 255), width=4)
im.convert('RGB').save(out, quality=94)
