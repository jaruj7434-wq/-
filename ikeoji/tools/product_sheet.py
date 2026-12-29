# 正解コーデの商品一覧画像を作る(正解の画像を生成する前にユーザーへ送る。基本ルール)
# 使い方: python3 product_sheet.py 設定.json 出力.jpg   フォントは FONT_DIR(NotoSansJP)
# 設定: {title,brand,shop,date,items:[{img,name,color,price,url,note}],extra:[商品外の説明],worn:着用画像(任意)}
import sys,json,os
from PIL import Image,ImageDraw,ImageFont
c=json.load(open(sys.argv[1]));D=os.environ.get('FONT_DIR','.')
B=lambda s:ImageFont.truetype(f'{D}/NotoSansJP-Bold.otf',s);M=lambda s:ImageFont.truetype(f'{D}/NotoSansJP-Medium.otf',s)
RH,PW=400,320;n=len(c['items']);worn=c.get('worn');X=0;h=190+n*RH+60+44*len(c.get('extra',[]))+70
if worn:
    w=Image.open(worn).convert('RGB');wh=n*RH-20;ww=min(round(w.width*wh/w.height),620);w=w.resize((round(w.width*wh/w.height),wh));X=w.width+50
W=X+PW+860;o=Image.new('RGB',(W,h),'white');d=ImageDraw.Draw(o)
d.text((40,34),c['title'],font=B(46),fill='#111');d.text((40,108),f"ブランド：{c['brand']}　{c['shop']}",font=M(30),fill='#8a6a1f')
if worn:o.paste(w,(40,190))
tot=0
for i,p in enumerate(c['items']):
    y=190+i*RH;x=X+40;im=Image.open(p['img']).convert('RGB')
    if p.get('crop'):im=im.crop([round(v*s) for v,s in zip(p['crop'],(im.width,im.height)*2)])
    im.thumbnail((PW,RH-20));o.paste(im,(x+(PW-im.width)//2,y+(RH-20-im.height)//2));d.rectangle((x,y,x+PW,y+RH-20),outline='#ccc')
    t=x+PW+34;tot+=p['price']
    d.text((t,y+20),p['name'],font=B(33),fill='#111');d.text((t,y+80),f"色：{p['color']}",font=M(28),fill='#333')
    d.text((t,y+126),f"{p['price']:,}円（税込）",font=B(44),fill='#8a6a1f');d.text((t,y+200),p['url'],font=M(22),fill='#555')
    for j,s in enumerate(p.get('note',[])):d.text((t,y+246+j*40),s,font=M(26),fill='#333')
y=190+n*RH+10;d.text((40,y),f"合計 {tot:,}円（税込・{c['date']}時点）",font=B(38),fill='#111')
for j,s in enumerate(c.get('extra',[])):d.text((40,y+64+j*44),s,font=M(26),fill='#a33')
o.save(sys.argv[2],quality=92)
