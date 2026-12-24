import sys; import numpy as np, cv2
from scipy import ndimage as nd
a=cv2.imread('v1/still.png'); k=1.92; H,W=a.shape[:2]
P=lambda p:(np.array(p)*k).astype(np.int32)
# 1) pockets that the real coat does not have
m=np.zeros((H,W),np.uint8)
for p in ([(509,412),(546,401),(553,403),(553,434),(500,451),(497,446)],[(249,652),(253,637),(288,646),(290,714),(246,714)],[(521,646),(556,637),(566,652),(566,714),(519,714)]): cv2.fillPoly(m,[P(p)],255)
hsv=a.astype(int); dark=(a.max(2)<38)
keep=np.zeros_like(m)
# keep the coat/sleeve boundary line and buttons
near=nd.binary_dilation(m>0,iterations=45); dk=nd.binary_dilation((a.max(2)<44)&near,iterations=5)|((a.min(2)>120)&near)
m2=((m>0)|dk).astype(np.uint8)*255; b0=cv2.inpaint(a,m2,14,cv2.INPAINT_TELEA); b0=cv2.GaussianBlur(b0,(0,0),5)
al=cv2.GaussianBlur((m>0).astype(np.float32),(0,0),1.5)[...,None]; b=(a*(1-al)+b0*al).astype(np.uint8)
g=np.random.default_rng(1).normal(0,2.2,(H,W,1)); g=cv2.GaussianBlur(g,(0,0),1.2)[...,None]*2
b=np.where(m[...,None]>0,np.clip(b+g,0,255),b).astype(np.uint8)
# slanted welt pocket line like the real coat
for q in ([(276,640),(266,712)],[(531,640),(541,712)]): cv2.polylines(b,[P(q)],False,(18,20,28),4,cv2.LINE_AA)
for q,w in (([(260,634),(256,668),(253,730)],9),([(556,634),(557,668),(556,730)],9),([(514,409),(505,430),(496,449)],7)): cv2.polylines(b,[P(q)],False,(6,7,10),w,cv2.LINE_AA)
# 2) longer hem
y0,y1=int(905*k),int(1078*k); add=150
s=b[y0:y1].astype(int); br=((s[...,2]-s[...,0])>9)&(s.max(2)>30)
xs=np.arange(W); br[:,:int(222*k)]=0; br[:,int(594*k):]=0
br=nd.binary_closing(nd.binary_opening(br,iterations=2),iterations=6)
lab,n=nd.label(br); sz=nd.sum(br,lab,range(1,n+1)); print(n,sorted(sz)[-4:])
pan=np.zeros_like(br); lin=np.zeros_like(br)
for i in range(1,n+1):
    if sz[i-1]<3000: continue
    cx=nd.center_of_mass(lab==i)[1]/k; print('part',cx,sz[i-1])
    (lin if 375<cx<440 else pan)[lab==i]=1
pan=nd.binary_fill_holes(nd.binary_dilation(pan,iterations=7)); 
lr=np.zeros_like(br); l0=((s[...,2]-s[...,0])>5)&(s.max(2)>18)&(s.max(2)<75); lr[:,int(376*k):int(444*k)]=1; lin=np.zeros_like(br); print('lin',lin.sum())
o=b.copy(); nh=y1-y0+add
S=cv2.resize(b[y0:y1],(W,nh),interpolation=cv2.INTER_CUBIC); f=lambda q:cv2.GaussianBlur(cv2.resize(q.astype(np.float32),(W,nh)),(0,0),1.0)[...,None]
er=nd.binary_dilation(pan,iterations=9); er[:,int(281*k):int(534*k)]=0; er[:12]=0
bgc=np.median(b[y0:y1,int(60*k):int(160*k)].reshape(-1,3),0); o[y0:y1][er]=bgc
reg=o[y0:y0+nh].astype(np.float32)
light=(b[y0:y0+nh].min(2)>150)|(cv2.resize(lin.astype(np.uint8),(W,nh),interpolation=0)>0)&(b[y0:y0+nh].max(2)>30)
L=f(lin)*cv2.GaussianBlur(light.astype(np.float32),(0,0),1)[...,None]
reg=reg*(1-L)+S*L; Q=f(pan); 
gx0,gx1,gy0,gy1=700,860,1900-y0,2110-y0; sub=reg[gy0:gy1,gx0:gx1]; mx=o[y0+gy0:y0+gy1,gx0:gx1].max(2)
g2=nd.binary_dilation(mx>60,iterations=5); g2=g2|((mx>18)); g2[:20]&=(mx[:20]>60)
sg=(o[1700:1900,gx0:gx1].reshape(-1,3)); sg=sg[(sg.max(1)>25)&(sg.max(1)<70)&(sg[:,2]>sg[:,0]+5)]; col=np.median(sg,0); print(col)
A=cv2.GaussianBlur(g2.astype(np.float32),(0,0),1)[...,None]; sub[:]=sub*(1-A)+col*A
sub[-7:][g2[-7:]]=(8,8,12)
reg=reg*(1-Q)+S*Q
o[y0:y0+nh]=np.clip(reg,0,255)
cv2.imwrite('v1/still_fix.png',o); cv2.imwrite('v1/fixchk.png',cv2.resize(np.hstack([a,o])[int(330*k):int(1430*k)],None,fx=.6,fy=.6,interpolation=cv2.INTER_AREA))
