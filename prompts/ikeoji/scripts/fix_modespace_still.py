import numpy as np, cv2
from scipy import ndimage as nd
a=cv2.imread('v2/still.png'); k=2752/1400; H,W=a.shape[:2]; f=a.astype(np.float32)
hsv=cv2.cvtColor(a,cv2.COLOR_BGR2HSV).astype(int); h,s,v=hsv[...,0],hsv[...,1],hsv[...,2]
yy,xx=np.mgrid[0:H,0:W]; Y=yy/k; X=xx/k
# trousers mask (brown), below the jacket and between the hands
tr=(((h<16)|(h>172))&(s>70)&(v>25)&(v<175)); tr&=(Y>590)&(Y<1275)&(X>244)&(X<556)
sk=nd.binary_dilation(((h<16)&(s>50)&(v>175)),iterations=4)&(Y<840)&((X<255)|(X>524)); 
tr=nd.binary_opening(tr,iterations=2); lab,n=nd.label(nd.binary_closing(tr,iterations=6)); sz=nd.sum(np.ones_like(lab),lab,range(1,n+1)); tr=np.isin(lab,[i+1 for i in range(n) if sz[i]>20000])
tr=nd.binary_dilation(nd.binary_fill_holes(tr),iterations=6)&~(sk&(Y<840))&(Y<1275)
# 1) take the turn-up line out: blend the cloth above and below it, column by column
b=f.copy()
for x0,x1,yl,yr in ((286,392,1228,1226),(444,549,1230,1240)):
    for x in range(int(x0*k),int(x1*k)):
        t=(x/k-x0)/(x1-x0); c=int((yl+(yr-yl)*t+6*np.sin(np.pi*t))*k); r=int(10*k)
        if not tr[c-r-4,x]: continue
        up=f[c-r-14:c-r,x].mean(0); dn=f[c+r:c+r+14,x].mean(0); w=np.linspace(0,1,2*r)[:,None]
        tex=f[c-3*r:c-r,x]-cv2.GaussianBlur(f[c-3*r:c-r,x][:,None],(1,31),0)[:,0]
        b[c-r:c+r,x]=up*(1-w)+dn*w+tex*.6
# 2) move both side outlines of each leg onto a straight line down to a wider hem (background moves along smoothly)
Y0=int(900*k); Y1=int(1272*k); mx=xx.astype(np.float32).copy()
for lo,hi,tl,trr in ((240,417,281,394),(417,575,440,556)):
    m=tr[:,int(lo*k):int(hi*k)]; L=np.zeros(H); R=np.zeros(H)
    for y in range(Y0,Y1):
        q=np.where(m[y])[0]
        if len(q)>100: L[y],R[y]=q[0]+int(lo*k),q[-1]+int(lo*k)
        else: L[y],R[y]=L[y-1],R[y-1]
    ys=np.arange(H)/k; g=1/(1+np.exp(-np.clip((ys-(1229 if lo<300 else 1234))/2.2,-60,60)))
    def fit(E):
        A=(ys>900)&(ys<1215); B=(ys>1238)&(ys<1256); z=lambda v:(v-1060)/160
        for _ in range(3):
            p=np.polyfit(z(ys[A]),E[A],3); r=np.abs(np.polyval(p,z(ys))-E); A&=r<14
        return np.polyval(p,z(np.minimum(ys,1240)))*(1-g)+np.median(E[B])*g
    L=fit(L); R=fit(R); print(lo,(L[[Y0,int(1100*k),int(1210*k),int(1250*k)]]/k).round(),(R[[Y0,int(1100*k),int(1210*k),int(1250*k)]]/k).round())
    for y in range(Y0,Y1):
        t=min(1,(y/k-900)/335); e=t*t*(3-2*t); g=min(1,t*2.2)
        nl=L[y]*(1-g)+(L[Y0]*(1-t)+tl*k*t)*g; nr=R[y]*(1-g)+(R[Y0]*(1-t)+trr*k*t)*g
        a0,a1=int(lo*k),int(hi*k)
        mx[y,a0:a1]=np.interp(np.arange(a0,a1),[a0,nl,nr,a1],[a0,L[y],R[y],a1])
wb=cv2.remap(b,mx,yy.astype(np.float32),cv2.INTER_CUBIC)
boot=(f.mean(2)<110)&(s<70)&(Y>1240); lim=1238
own=cv2.remap(nd.binary_erosion(tr,iterations=2).astype(np.float32),mx,yy.astype(np.float32),cv2.INTER_LINEAR)
wm=np.where(Y<lim,1.0,own); wm[Y<900]=0; wm=cv2.GaussianBlur(wm.astype(np.float32),(0,0),1)[...,None]
out=b*(1-wm)+wb*wm
# 3) colours closer to the product photos
o=np.clip(out,0,255).astype(np.uint8); H2=cv2.cvtColor(o,cv2.COLOR_BGR2HSV).astype(int)
jm=((H2[...,0]>95)&(H2[...,0]<125)&(H2[...,1]>45)&(Y>225)&(Y<750)); jm=cv2.GaussianBlur(nd.binary_closing(jm,iterations=2).astype(np.float32),(0,0),1.2)[...,None]
l=o.astype(np.float32); dk=l*np.array([.80,.76,.74]); lum=l.mean(2,keepdims=True); keep=np.clip((lum-140)/50,0,1); dk=dk*(1-keep)+l*keep
l=l*(1-jm)+dk*jm
bm=(((H2[...,0]<16)|(H2[...,0]>172))&(H2[...,1]>70)&(H2[...,2]<175)&(Y>590)&(Y<1285)&~sk&((Y>835)|((X>250)&(X<530)))); bm=cv2.GaussianBlur(bm.astype(np.float32),(0,0),1.2)[...,None]
l=l*(1-bm)+l*np.array([.80,.86,.95])*bm
cv2.imwrite('v2/still_fix.png',np.clip(l,0,255).astype(np.uint8))
r=cv2.imread('v2/still_fix.png'); A=np.hstack([a,r]); cv2.imwrite('v2/fc.png',cv2.resize(A[:, int(150*k):int(-150*k)],None,fx=.5,fy=.5,interpolation=cv2.INTER_AREA)); 
c=np.hstack([z[int(1050*k):int(1390*k),int(230*k):int(610*k)] for z in (a,r)]); cv2.imwrite('v2/fd.png',c)
