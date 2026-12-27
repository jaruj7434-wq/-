from PIL import Image,ImageDraw
import numpy as np
IT=[('カシミヤ100%タートル','13,000円',(20,290,352,400),(520,395)),('ダブルのニットジャケット','22,000円',(728,290,1062,400),(690,560)),
('1タックスラックス','13,000円',(20,1290,330,1400),(470,1345)),('タッセルローファー','25,000円',(752,1580,1062,1690),(690,1790))]
OV={}
def scene(t,G):
    W,H=G['W'],G['H'];n=min(int(round((t-16)*24)),96);im=Image.open(f'w/{n+1:04d}.jpg').convert('RGB')
    if t<21:
        u=t-16
        if u<1.5:
            if 'x' not in OV:
                L=G['new']();G['band'](L,760,985,180);G['text'](L,'さらに、上と靴も替えると',806,64);G['text'](L,'ここまで決まる。',916,104,style=G['GOL']);OV['x']=L
            a=min(u/.15,1,(1.5-u)/.15);im=im.convert('RGBA');im.alpha_composite(G['fade'](OV['x'],a))
        else:
            im=im.convert('RGBA')
            for i,(s,p,b,_) in enumerate(IT):
                v=u-1.5-i*.12
                if v<0:continue
                if i not in OV:
                    L=G['new']();G['card'](L,*b,215);d=ImageDraw.Draw(L);cx=(b[0]+b[2])//2
                    d.text((cx,b[1]+32),s,font=G['F'](G['GB'],26),anchor='mm',fill=(255,255,255,255))
                    d.text((cx,b[1]+78),p,font=G['F'](G['SB'],38),anchor='mm',fill=(250,232,180,255));OV[i]=L
                im.alpha_composite(G['fade'](OV[i],v/.15))
            if 'k' not in OV:
                L=G['new']()
                for j,s in enumerate(['SOMMESSO／税込','2026年12月27日時点','AI生成の着用イメージ']):G['note'](L,s,1590+j*38,175)
                OV['k']=L
            im.alpha_composite(OV['k'])
        return im.convert('RGB')
    u=t-21
    if 'e' not in OV:
        L=G['new']();G['band'](L,725,985,190);G['text'](L,'あなたは、何番だった？',796,78);G['text'](L,'保存して、次の休日に',908,66,style=G['GOL'])
        for i in range(4):
            x=60+i*245;y=1070;th=G['IM'][i+1].resize((225,400),Image.LANCZOS)
            ImageDraw.Draw(L).rectangle((x-3,y-3,x+227,y+402),fill=(214,178,98,255));L.paste(th,(x,y));G['num'](L,i+1,x+112,y+400,30)
        OV['e']=L
    im=G['zoom'](im,1+.03*u/3,.5,.2);k=1-.35*min(u/.3,1);im=Image.fromarray((np.asarray(im)*k).astype(np.uint8)).convert('RGBA')
    im.alpha_composite(G['fade'](OV['e'],u/.25));return im.convert('RGB')
