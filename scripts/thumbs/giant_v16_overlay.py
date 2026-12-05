# 巨大生物の動画（v16）サムネ：生成した絵に見出し文字を重ねて 1920x1080 JPG にする
import sys
from PIL import Image, ImageDraw, ImageFilter, ImageFont
D = sys.argv[1]
FONT = '/home/user/-/scripts/giant3d/assets/fonts/DelaGothicOne-Regular.ttf'
W, H = 1920, 1080
L1, L2, SUB = '巨大生物から', '逃げろ！', 'テレビの前で走る 6分半エクササイズ'
# 置き場所: (x, y, 揃え)  x,y は文字ブロックの基準点
POS = {0: (W // 2, 640, 'c'), 1: (70, 560, 'l'), 2: (70, 600, 'l'), 3: (70, 600, 'l')}

def text_layer(size, txt, font, fill, stroke, sw, anchor):
    lay = Image.new('RGBA', size, (0, 0, 0, 0)); d = ImageDraw.Draw(lay)
    d.text(anchor[0], txt, font=font, fill=fill, stroke_width=sw, stroke_fill=stroke, anchor=anchor[1])
    return lay

for i, (x, y, al) in POS.items():
    im = Image.open(f'{D}/clean_{i}.png').convert('RGB').resize((W, H), Image.LANCZOS).convert('RGBA')
    # 文字側をすこし暗くして読みやすく
    sh = Image.new('L', (W, H), 0); sd = ImageDraw.Draw(sh)
    if al == 'c': sd.rectangle([0, y - 80, W, H], fill=150)
    else: sd.rectangle([0, 0, 900, H], fill=140)
    sh = sh.filter(ImageFilter.GaussianBlur(120))
    im = Image.composite(Image.new('RGBA', (W, H), (0, 0, 0, 255)), im, sh)
    f1, f2, f3 = ImageFont.truetype(FONT, 120), ImageFont.truetype(FONT, 230), ImageFont.truetype(FONT, 52)
    a = 'm' if al == 'c' else 'l'
    rows = [(L1, f1, (255, 255, 255), y, 12), (L2, f2, (255, 214, 0), y + 190, 18)]
    for txt, f, col, yy, sw in rows:
        anc = ((x, yy), a + 's')
        shadow = text_layer((W, H), txt, f, (0, 0, 0, 200), (0, 0, 0, 200), sw + 6, ((anc[0][0] + 10, anc[0][1] + 12), anc[1])).filter(ImageFilter.GaussianBlur(10))
        im = Image.alpha_composite(im, shadow)
        im = Image.alpha_composite(im, text_layer((W, H), txt, f, col, (0, 0, 0), sw, anc))
    # 赤い帯のサブ見出し
    d = ImageDraw.Draw(im); by = y + 230
    bw = d.textlength(SUB, font=f3); bx = x - bw / 2 if al == 'c' else x
    d.rectangle([bx - 22, by, bx + bw + 22, by + 82], fill=(214, 18, 30))
    d.text((bx, by + 41), SUB, font=f3, fill=(255, 255, 255), anchor='lm')
    im.convert('RGB').save(f'{D}/thumb_{i + 1}.jpg', quality=92)
    print('saved', i + 1)
