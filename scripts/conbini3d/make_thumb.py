# サムネイル合成：画面表示なしで描き直したコマ（render.mjs shots, PAGE='index.html?dbg=nohud'）に文字を載せる
# 使い方: python3 make_thumb.py <入力.jpg> <出力.jpg>
import sys
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageEnhance
src, out = sys.argv[1], sys.argv[2]
im = Image.open(src).convert('RGB').resize((1280, 720), Image.LANCZOS)
im = ImageEnhance.Contrast(im).enhance(1.3)
im = ImageEnhance.Color(im).enhance(0.85)
im = ImageEnhance.Brightness(im).enhance(0.85)
# 顔の周りを残して、ふちを赤黒く落とす
vg = Image.new('L', (1280, 720), 0); ImageDraw.Draw(vg).ellipse((130, -260, 1070, 640), fill=255)
vg = vg.filter(ImageFilter.GaussianBlur(140))
im = Image.composite(im, Image.new('RGB', (1280, 720), (30, 0, 0)), vg)
dr = ImageDraw.Draw(im)
FB = '/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc'
f = lambda s: ImageFont.truetype(FB, s, index=0)
def text(xy, s, size, fill, stroke, sc=(0, 0, 0), anchor='la'):
    dr.text(xy, s, font=f(size), fill=fill, stroke_width=stroke, stroke_fill=sc, anchor=anchor)
text((1245, 300), '振り向いたら', 66, (255, 255, 255), 10, anchor='rs')
text((1245, 420), 'バケモノ', 104, (255, 40, 30), 13, anchor='rs')
text((640, 700), '全力で逃げろ！', 136, (255, 230, 0), 15, sc=(150, 0, 0), anchor='ms')
dr.rounded_rectangle((30, 30, 270, 150), 18, fill=(255, 255, 255))
dr.text((150, 72), '自宅で', font=f(34), fill=(200, 0, 0), anchor='mm')
dr.text((150, 118), '8分運動', font=f(44), fill=(20, 20, 20), anchor='mm')
im.save(out, quality=92)
