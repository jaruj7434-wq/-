# 初詣の正解画像(job 436298b8, 1536x2752)のコート丈を実物(着丈105〜110cm)に合わせて伸ばす: python3 lengthen_coat.py 入力 出力 [伸ばすpx]
# 手の下(y=1670)〜裾の手前(1830)だけ縦に伸ばし、裾の形はそのまま下へ移す。前身頃の左右と、脚の間に見える後ろ身頃を別々に処理
import cv2,sys,numpy as np
im=cv2.imread(sys.argv[1]).astype(np.float32);H,W=im.shape[:2];A=int(sys.argv[3]) if len(sys.argv)>3 else 130
def poly(p):
    m=np.zeros((H*4//4,W),np.uint8);cv2.fillPoly(m,[np.int32(np.array(p)*16)],255,cv2.LINE_AA,4);return m.astype(np.float32)/255
L=[(487,1660),(485,1680),(483,1720),(481,1760),(478,1800),(477,1840),(477,1853),(496,1872),(530,1886),(560,1893),(620,1905),(680,1912),(726,1915),(729,1880),(731,1850),(733,1720),(736,1660)]
R=[(847,1660),(852,1720),(857,1800),(860,1840),(864,1915),(900,1909),(960,1899),(1000,1890),(1021,1885),(1050,1878),(1085,1865),(1103,1854),(1113,1843),(1113,1838),(1106,1770),(1100,1700),(1097,1660)]
yy,xx=np.mgrid[0:H,0:W].astype(np.float32);S0,S1=1670.,1830.
sy=np.where(yy<S0,yy,np.where(yy<S1+A,S0+(yy-S0)*(S1-S0)/(S1-S0+A),yy-A)).astype(np.float32)
# 元の裾が脇からはみ出さないよう、脇の線を元の広がりに合わせる(前端側は動かさない)
yv=np.arange(H,dtype=np.float32);sv=sy[:,0]
el=lambda v:np.interp(v,[1660,1680,1720,1760,1800,1840],[487,485,483,481,478,475]);er=lambda v:np.interp(v,[1660,1700,1770,1838],[1097,1100,1106,1115])
dl=(el(sv)-el(yv)+1)[:,None];dr=(er(sv)-er(yv)-1)[:,None]
k=(np.clip((yv-S0)/30,0,1)*(yv<S1+A+90))[:,None]
sx=(xx+k*(dl*np.clip((720-xx)/240,0,1)+dr*np.clip((xx-870)/240,0,1))).astype(np.float32)
up=lambda a:cv2.remap(a,sx,sy,cv2.INTER_CUBIC)
out=im.copy()
# 後ろ身頃(脚の間): 裾 1803 → 1803+A
ys=np.arange(H);E=lambda p:np.interp(ys,[q[1] for q in p],[q[0] for q in p]).astype(np.float32)[:,None]
l=E([(752,1720),(748,1760),(744,1803),(741,1820),(732,1848),(730,1880),(726,1915),(711,1960)]);r=E([(807,1720),(815,1760),(821,1803),(830,1840),(838,1880),(845,1925),(853,1960)])
hem=1803+A;ly=np.where(yy>hem-42,yy-A,1738+(yy-1738)*(1761-1738)/(hem-42-1738)).astype(np.float32)
u=np.clip((xx-l)/(r-l),0.04,.96);iy=np.clip(ly.astype(int),0,H-1)
lin=cv2.remap(im,(l[iy,0]+u*(r[iy,0]-l[iy,0])).astype(np.float32),ly,cv2.INTER_CUBIC)
g=((xx>l-2)&(xx<r+2)&(yy>1738)&(yy<hem-1)).astype(np.float32);g=cv2.GaussianBlur(g,(0,0),.9)[...,None]
out=out*(1-g)+lin*g
# 前身頃
m=np.maximum(up(poly(L)),up(poly(R)));m[:1662]=0;m=np.clip(cv2.GaussianBlur(m,(0,0),.7),0,1)
# 裾の下、ズボンにだけ落ちる影
sh=cv2.GaussianBlur(np.roll(m,16,0),(0,0),9)*(1-m);dark=cv2.GaussianBlur((im.mean(2)<115).astype(np.float32),(0,0),1.2)
out*=(1-.45*sh*dark*(yy>S1+A))[...,None]
coat=up(im);n=np.random.default_rng(0).normal(0,1,(H,W)).astype(np.float32);n=cv2.GaussianBlur(n,(0,0),.8)*3
coat+=(n*((yy>S0)&(yy<S1+A)))[...,None]
out=out*(1-m[...,None])+coat*m[...,None]
cv2.imwrite(sys.argv[2],np.clip(out,0,255).round().astype(np.uint8))
